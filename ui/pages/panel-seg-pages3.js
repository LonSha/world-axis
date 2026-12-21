'use strict';
/**
 * ui/pages/panel-seg-pages3.js — 面板页面渲染段体（v2.670.0 · A 方案第二阶段）
 *
 * 拆的是什么：ui/panel.js 里 renderHealth / renderConnect / renderFindCenter / renderOffline / renderParallelWorld 的函数体搬到本文件，**逐字未改**，
 *   面板侧只留一段转发（`// <<<OPV2670-PAGES3 ...>>>` 标记包住）。重组机制见 tests/panel-source.js：
 *   把标记块整段换回段体，于是引用面门禁 / 死子面读数 / 文本锚点在重组面上逐字可见 ——
 *   拆文件不该让任何判据的可见面变窄。
 *
 * 为什么拆：A 方案第二阶段（不引框架的组件化）。拆的是文件边界，不是行为：
 *   渲染结果逐字节相同，控件 id 一个没改，按钮行为仍由面板的 bindBody 统一处理。
 *
 * 依赖注入（为什么不是复制）：段体引用的 __v38XD / esc 是面板闭包里的东西。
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
  let __v38XD = null;
  let esc = null;
  let worldCheckupCard = null;
  function __apply() {
    __v38XD = __d.__v38XD;
    esc = __d.esc;
    worldCheckupCard = __d.worldCheckupCard;
  }
  // ══ 段体开始（原 ui/panel.js 3562–2405 行，逐字搬迁，一个字符未改）══
  function renderHealth() {
    // 用模块级 esc（走 WA.sanitize.html 的唯一出口）——不另立一份局部转义：
    //   两份转义实现正是「证据与判据不同宽」的老毛病，且死子面门禁只看 `WA.<ns>.<mem>` 字面形态。
    const whcfg = (WA.worldHealth && WA.worldHealth.getSettings) ? WA.worldHealth.getSettings() : null;
    const agcfg = (WA.agenda && WA.agenda.getSettings) ? WA.agenda.getSettings() : null;
    const cvcfg = (WA.chronicleView && WA.chronicleView.getSettings) ? WA.chronicleView.getSettings() : null;
    const pccfg = (WA.pendingCenter && WA.pendingCenter.getSettings) ? WA.pendingCenter.getSettings() : null;
    const whOn = !!(whcfg && whcfg.enabled);
    const agOn = !!(agcfg && agcfg.enabled);
    const cvOn = !!(cvcfg && cvcfg.enabled);
    const pcOn = !!(pccfg && pccfg.enabled);
    const cpc = (WA.campaign && WA.campaign.getSettings) ? WA.campaign.getSettings() : null;
    const cpOn = !!(cpc && cpc.enabled);
    return `
      ${worldCheckupCard()}
      <div class="wa-sec">世界期刊</div>
      <label class="wa-row">刊物标识 <input id="wa-periodical-id" value="world-paper" maxlength="40"/></label>
      <label class="wa-row">刊名 <input id="wa-periodical-name" value="世界日报" maxlength="80"/></label>
      <label class="wa-row">每月出刊日 <input id="wa-periodical-days" value="1,8,15,22" placeholder="1,8,15,22"/></label>
      <label class="wa-row">刊物设定 <textarea id="wa-periodical-profile" maxlength="2000" placeholder="刊物风格、栏目与公开报道范围"></textarea></label>
      <label class="wa-row"><input id="wa-periodical-enabled" type="checkbox"/>启用世界期刊（自动出刊）</label>
      <div class="wa-dim">相同标识保存会更新已有刊物；取消自动出刊后保存可停刊。日期跳跃只补最近一期。</div>
      <button class="wa-btn" id="wa-periodical-config">保存刊物</button><button class="wa-btn" id="wa-periodical-publish">检查出刊</button><button class="wa-btn" id="wa-periodical-read">阅读往期</button><div id="wa-periodical-out" role="status" aria-live="polite"></div>
      <div class="wa-sec">世界健康中心</div><div class="wa-dim">（一屏答三问：还有什么没做完 / 卡在哪 / 快满了没）</div>
      <div class="wa-dim">三栏<b>只做聚合与下钻</b>，不新增第二套状态：待办来自各模块自己的 <code>pending()</code>（「什么算未完成」由它们自己判），
        阻塞来自它们的 <code>stat().faults</code>，水位来自 <code>store.sizeCaps()</code>。
        本页<b>不做</b>任何确认 / 结算动作，只告诉你<b>去哪看、看哪条</b>。
        此刻：<b>${whOn ? '开' : '关'}</b>（关闭时摘要与下钻一并拒收，读数一直空 —— 这与「无事可办」不是一回事）。</div>
      <label class="wa-row"><input id="wa-wh-enabled" type="checkbox" ${whOn ? 'checked' : ''}/> 启用世界健康中心</label>
      <div class="wa-row">
        <button class="wa-btn" id="wa-wh-view" title="读三栏摘要：每栏带 empty（没数据）与 allClear（有数据但无事）两个旗标分别报，不合成一个绿点">读摘要</button>
        <button class="wa-btn" id="wa-wh-sources" title="各源可用性：缺席的源如实报 unavailable，不静默当作“没有条目”">源可用性</button>
        <button class="wa-btn" id="wa-wh-diag" title="自证面：store / sizeCaps / settingsBus.registry / storageForecast 四源是否齐备">诊断</button>
      </div>
      <div class="wa-row">
        <input id="wa-wh-drill" class="wa-input" placeholder="下钻，格式 kind:id（如 todo:commission、water:chronicle）"/>
        <button class="wa-btn" id="wa-wh-drill-go" title="下钻：答「去哪看、看哪条、哪个设置键」——只给路由，不执行动作">下钻</button>
      </div>
      <div id="wa-wh-out" class="wa-out"></div>

      <div class="wa-sec">世界日程</div><div class="wa-dim">（按剧情时间排序的未来事件表）</div>
      <div class="wa-dim">只认<b>剧情时间</b>：拿不到剧情钟时<b>整表拒算</b>（no-story-clock），不拿真实时间冒充剧情日 ——
        真实时间与剧情时间混算过一次，代价是离线间隔被抹平。来源：承诺逾期 / 委托阶段期限 / 条约到期 /
        运输到达 / 地点效果到期五处，读的都是它们已经登记的到期项。<b>未知时间保持未知</b>，不用「现在」冒充；
        表里没有<b>不等于</b>不会发生。此刻：<b>${agOn ? '开' : '关'}</b>。</div>
      <label class="wa-row"><input id="wa-wh-ag-enabled" type="checkbox" ${agOn ? 'checked' : ''}/> 启用世界日程</label>
      <div class="wa-row">
        <button class="wa-btn" id="wa-wh-ag-view" title="未来事件表：有时间者按时间升序在前，未知时间者按来源稳定序在后（不猜日期）">看日程</button>
        <button class="wa-btn" id="wa-wh-ag-overdue" title="已到期未收敛：已经到期但尚未收敛的条目（与阻塞栏同源）">看欠账</button>
        <button class="wa-btn" id="wa-wh-ag-sources" title="五源可用性：缺席的源如实报，不静默当作「这类条目没有」">源可用性</button>
      </div>
      <div class="wa-sec">事件日历</div>
      <div class="wa-dim">（事件钟上的未来轴 + 人物承诺台账。与上面「世界日程」<b>不是同一把尺子</b>：
        那栏走<b>剧情日</b>，本栏走<b>事件钟</b>（<code>events.scheduledAt</code> 的墙钟口径）——
        两种时刻之间<b>没有换算率</b>，故本栏不折算成剧情日，逐行只报它自己的时刻。
        四种排期语义分开表达：<b>once / delayed</b> 是「到点跑一次」；<b>repeat</b> 报剩余轮次；
        <b>conditional</b> <b>没有确定时刻</b>（条件是外部事实）—— 单列在「条件待触发」，<b>不猜日期</b>。
        两条读数<b>不共用一枚按钮</b>：事件是「要跑的事」，承诺是「许下的话」，合成一枚就再也分不开。
        本页全是<b>只读</b>：不认领、不结算、不改任何状态。</div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-cal-events" title="事件钟未来轴（只读）：按时刻升序列出未来会发生什么。逐行标出是否已到点未认领（due）、周期还剩几轮（remainRuns）、条件触发的为什么没有时刻（未知）。conditional 不排进时间序——条件是外部事实，本模块拒不猜它哪天成立">事件未来轴</button>
        <button class="wa-btn" id="wa-cal-commit" title="承诺台账（只读）：谁许下/欠下/瞒着/约定/划下了什么，各自到期窗口与是否已过期。五种 kind 的词表是原始记录，缺的那类报 0（不是不存在）。secret 不因是秘密就被藏起——本栏是作者面读数。只报到期<u>事实</u>，逾期怎么处置归 tick 与调用方">承诺台账</button>
      </div>
      <div id="wa-wh-ag-out" class="wa-out"></div>

      <div class="wa-sec">世界自传</div>
      <div class="wa-dim">（把整局归档压成<b>有边界的分章</b> —— 「世界分几个阶段、每个阶段留了什么」。
        与上面「世界纪事」<b>不是同一问</b>：那栏逐条列出发生了什么（长局会滚成几百条），本栏只答阶段与每阶段留下的那几行。
        章正文<b>逐条摘自归档原文</b>，<b>未生成新情节、未替玩家叙事</b>——没有文本的条目如实留空，不补写、不润色。
        断章<b>只用轮差</b>（两个都带轮号的相邻条目之间的减法），<b>不折算时间</b>：
        事件钟 / 剧情日 / 轮号是<b>三把不同的尺子</b>，本栏不互换。
        缺轮号的条目<b>不补轮号</b>，只如实计入「轮坐标缺失」；同一时刻挂着两个不同轮号时，
        该时刻的轮坐标<b>整格判为不可信</b> —— 宁可少一个边界，也不给一个错的阶段划分。
        一条轮边界都找不到而长局又装不下时，退化成<b>按条数断章</b>并当场说破，
        免得读者把「按体积切的」当成「按阶段切的」。
        三种「没得看」<b>分开报</b>：模块关着 / 一条归档都没有 / 编年史读不出来。
        本栏全是<b>只读</b>：不生成、不润色、不写盘 —— 导出只给一段可复制的文本，存到哪由你决定。</div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-auto-view" title="世界自传（只读分章）：整局归档按轮差压成若干章，每章报边界时刻、轮区间、条数与摘录行。三种「没得看」分开报 —— 关着 / 一条都没有 / 源读不出来，不合并成一句失败">看自传</button>
        <button class="wa-btn" id="wa-auto-export" title="导出自传（只读文本）：给出可直接复制的 Markdown 全文。本按钮不写盘、不下载、不改任何状态 —— 文本只是显示出来，存到哪由你自己决定">导出自传</button>
      </div>
      <div id="wa-auto-out" class="wa-out"></div>

      <div class="wa-sec">一键播种</div>
      <div class="wa-dim">（给<b>空世界</b>种一批人 —— 选地区 + 人物数 + 关系密度 + 势力数，
        按各引擎<b>真写入操作</b>批量种出人物、地点、道路、势力、名册、关系与目标。
        这是 V7 九项里<b>唯一带写面</b>的一项，因此两件事写死：
        ① <b>先看再播</b>——「会播什么」是纯读的计划，一个写入操作都不碰；
        ② <b>满则如实拒收</b>——五个容器（人物 48 / 地点 24 / 道路 40 / 势力 16 / 关系 24）
        的上限现场复读 <code>evict.siteDecls()</code>（不写死数字），
        余量不够就<b>少播并报出差额</b>，绝不「按要的数目硬写」把你自己填的真人<b>静默挤掉</b>。
        关系型一律<b>「平行共存」</b>、职阶一律<b>「novice」</b>：此刻没有任何事件依据能支撑
        「这两人是替身」「此人是当家」，播一个更好看的型就是<b>把解读当事实写进世界</b>。
        四路「播不动」<b>分开报</b>：关着 / 写面不全 / 容器满 / 参数被夹。</div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-pop-plan" title="先看会播什么（只读）：给出这一批要种的人名、地点、道路条数、势力名、关系对数与每人目标，并把「你要几个」与「真能写几个」并列 —— 差额如实标出。本按钮一个写入操作都不碰">先看会播什么</button>
        <button class="wa-btn" id="wa-pop-seed" title="播种（会真写世界）：按计划批量调各引擎真写入操作。写完逐笔报账（写成几笔、拒了几笔、拒在哪），不合成一句「播种失败」。容器余量不够时少播并报差额，不会挤掉既有的人">播种</button>
      </div>
      <div id="wa-pop-out" class="wa-out"></div>

      <div class="wa-sec">世界纪事</div><div class="wa-dim">（已发生历史与保密事件纪事）</div>
      <div class="wa-dim">叙事化呈现但<b>每条都能下钻到来源</b>（编年史 / 时间轴 / 沉积 / 因果），事实不经改写。
        <b>空历史与读不到可分</b>：空 ⇒ 如实说「还没有记录」；读不到 ⇒ 报 no-store。
        <code>visibility=hidden</code> 的条目<b>整条不进视图</b>（只计数）——
        「你看不到」与「它不存在」是两件事。此刻：<b>${cvOn ? '开' : '关'}</b>。</div>
      <label class="wa-row"><input id="wa-wh-cv-enabled" type="checkbox" ${cvOn ? 'checked' : ''}/> 启用世界纪事</label>
      <div class="wa-row">
        <input id="wa-wh-cv-ref" class="wa-input wa-mini" placeholder="纪事 ref（从看纪事抄）"/>
        <button class="wa-btn" id="wa-wh-cv-entry" title="下钻单条：看来源记录逐字（编年史/因果/沉积原件）与引用状态">下钻</button>
        <button class="wa-btn" id="wa-wh-cv-view" title="纪事列表：按剧情时间升序，每条带来源与依据引用（可下钻）">看纪事</button>
        <button class="wa-btn" id="wa-wh-cv-hidden" title="不可见面摘要：有几条被 visibility=hidden 挡在外面（只报数，不搬运内容）">不可见面</button>
        <button class="wa-btn" id="wa-wh-cv-diag" title="自证面：store / timeline / sediment / causal 四源是否齐备">诊断</button>
      </div>
      <div id="wa-wh-cv-out" class="wa-out"></div>

      <div class="wa-sec">统一待办中心</div><div class="wa-dim">（多渠道待办归一管理）</div>
      <div class="wa-dim">把八个来源的 <code>pending()</code> 归一到<b>同一形状</b>（来源模块 / 类型 / 描述 / 可否动作 / 路由）——
        仓里同名 <code>pending</code> 至少有<b>四种</b>返回形状（items 桶 / points 桶 / 裸数组 / 单对象），
        调用方<b>无法从名字推出形状</b>，猜字段的代价已经付过两次。差异在本中心的<b>归一化层</b>消化。
        <b>只给路由、不执行动作</b>：确认语义仍由各来源模块自己的写入操作持有。
        <b>缺席 / 空 / 无事</b>三态分开报（unavailable / emptyAll / allClear）—— 「读不到」不许伪装成「全处理完」。
        此刻：<b>${pcOn ? '开' : '关'}</b>。</div>
      <label class="wa-row"><input id="wa-pc-enabled" type="checkbox" ${pcOn ? 'checked' : ''}/> 启用统一待办中心</label>
      <div class="wa-row">
        <button class="wa-btn" id="wa-pc-view" title="统一事项列表：八源归一，按来源声明序 + 记录 id 稳定排序（不用对象键序，它会随插入顺序漂移）">读事项</button>
        <button class="wa-btn" id="wa-pc-soon" title="最近的 N 条（N 取自 soonCount 设置，受 maxRows 封顶）">最近几条</button>
        <button class="wa-btn" id="wa-pc-timeline" title="待办 × 期限：把「等我处理」与 agenda 的「什么时候到期」并成一张表，按（来源, ref）相连；配不上的如实报配不上，到期时间缺读数时明说**是读不到**而不是没有">待办×期限</button>
        <button class="wa-btn" id="wa-pc-sources" title="逐源可用性：缺席的源如实报 unavailable，不静默当作「这类事项没有」；另带本会话累计读数">源可用性</button>
        <button class="wa-btn" id="wa-pc-diag" title="自证面：settingsBus / inputGuard 与八个来源模块是否齐备，以及 emptyAll 这盏灯能不能亮">诊断</button>
      </div>
      <div class="wa-row">
        <input id="wa-pc-drill" class="wa-input" placeholder="下钻，格式 kind:id（如 commission、coop:m12_s0）"/>
        <button class="wa-btn" id="wa-pc-drill-go" title="下钻：答「去哪看、看哪条、哪个设置键」——只给路由，不执行动作">下钻</button>
      </div>
      <div id="wa-pc-out" class="wa-out"></div>
      <div class="wa-sec">战役层（目标与阶段）</div><div class="wa-dim">（场景模板与阶段判定）</div>
      <div class="wa-dim">阶段判据引用<b>既有</b>世界事实（外交状态达档 / 货运抵达 / 势力关系达档 / 轮次达标）——
        不由 AI 文本裁定。<b>不可读与未达成是两件事</b>：读不到（模块没装 / 参数没填）时阶段<b>不前进</b>，
        也不会被读成「还没做到」。阶段<b>不得跳级</b>。达成结束条件只给复盘，<b>不动世界</b> ——
        开新局是玩家的动作。此刻：<b>${cpOn ? '开' : '关'}</b>。</div>
      <label class="wa-row"><input id="wa-cp-enabled" type="checkbox" ${cpOn ? 'checked' : ''}/> 启用战役层</label>
      <div class="wa-row">
        <input id="wa-cp-scene" class="wa-input" placeholder="场景 id（如 blank / cold-open / market-day）"/>
        <button class="wa-btn" id="wa-cp-start" title="开一局：场景 id 必须来自蓝图原始记录 SCENES，本模块不兜底">开局</button>
        <button class="wa-btn" id="wa-cp-advance" title="推进一阶段：判据须可读且已达成；不可读时拒收且不前进">推进阶段</button>
        <button class="wa-btn" id="wa-cp-status" title="逐阶段读数：每阶段的判据来源、现场值、可否读、是否达成">阶段读数</button>
        <button class="wa-btn" id="wa-cp-review" title="复盘：不推进、只看这一局的成绩单（阶段 / 天数 / 达成历史）">复盘</button>
        <button class="wa-btn" id="wa-cp-reset" title="开新局：清空战役进度；世界状态一个字都不动">清进度</button>
      </div>
      <div class="wa-row">
        <input id="wa-cp-planid" class="wa-input" placeholder="自定义计划 id（自存的战役结构）"/>
        <button class="wa-btn" id="wa-cp-planlist" title="计划库：列出已存的自定义战役计划（不依赖蓝图原始记录）">计划库</button>
        <button class="wa-btn" id="wa-cp-planshow" title="读一个自定义计划的阶段结构：每阶段的判据 / 可选 / 奖励 / 分支 / 失败条件">读计划</button>
        <button class="wa-btn" id="wa-cp-plandel" title="删掉一个自定义计划：只动自有计划的库，世界与其他计划都不动">删计划</button>
      </div>
      <div id="wa-cp-out" class="wa-out"></div>`;
   }
  function renderConnect() {
    const chs = WA.apiRouter.listChannels();
    // v2.326.0（缝合 卢克之光）：三个只读引擎的**产品读数点**。纯展示、零控件、零 id，
    //   因此不进 UI_BINDINGS 守卫表、不接任何事件。这里只把「开没开、什么档、渠道账本」
    //   摆给玩家看；判定与探针动作仍由调用方显式发起，渲染路径绝不发请求。
    const stitch = (function () {
      const rows = [];
      try {
        const nl = WA.narrativeLens;
        if (nl) {
          const d = nl.diagnose();
          const st = nl.stat();
          rows.push('叙述镜片：' + esc(d.status) + ' / ' + esc(d.label)
            + '（约 ' + d.tokens + ' tok，已注入 ' + (st.builds || 0) + ' 次）；'
            + '不读世界状态，知情裁决仍归 anti-omniscience / intel。');
        }
        const rg = WA.replyGuard;
        if (rg) {
          const d = rg.diagnose();
          const st = rg.stat();
          rows.push('回包守卫：' + esc(d.status) + ' / 已判 ' + (st.total || 0) + ' 轮'
            + '（空回 ' + (st.empty || 0) + '、截断 ' + (st.truncated || 0)
            + '、拒答 ' + (st.refused || 0) + '、安全 ' + (st.safety || 0) + '）；'
            + '只判定与建议，不自动发第二次请求。');
        }
        const cp = WA.channelProbe;
        if (cp) {
          const first = (chs[0] && chs[0].cfg) || {};
          const base = String(first.baseUrl || '');
          const s = cp.channelStat(base);
          const d = cp.diagnose();
          rows.push('渠道探针：' + esc(d.status) + ' / 有结论 n=' + s.n
            + '（可疑 ' + s.weak + '、旁证 ' + s.inconclusive + '）'
            + (s.interval.enough ? '' : '，样本不足不给区间') + ' ' + esc(cp.spark([s.weak, s.inconclusive, s.n]))
            + '；名字对得上一律不算证据，抄对也不能证明身份。'
            + (d.last ? (' · 上次 ' + esc(d.last.status) + (d.last.reason ? ('（' + esc(d.last.reason) + '）') : '')) : ' · 还没点过探针'));
        }
      } catch (e) { rows.push('联动读数暂不可用（不影响 API 使用）'); }
      return rows.length
        ? '<details class="wa-details" style="margin:8px 0;border:1px solid rgba(255,255,255,0.08);border-radius:4px;padding:4px 8px;">'
          + '<summary style="cursor:pointer;opacity:0.75;font-size:12px;">运行体检（读数只读 · 探针在通道卡片上手动点）</summary>'
          + '<div class="wa-dim">'
          + rows.map(function (r) { return '· ' + r; }).join('<br/>') + '</div></details>'
        : '';
    })();
    // v2.539.6（六页内容重写 · 连接页）：结论卡 —— 这一页回答「我的 AI 现在能不能用，用的是谁」。
    //   病（现场）：首屏是「API通道（未配置的通道回落default）」+ 一堆 Base URL / Key 输入框，
    //   玩家看到的是**单据**，不是状态；真正的三个问题（配好了吗 / 走哪条 / 出问题去哪看）都不在明处。
    //   取数全部来自本函数已读到的 chs 与三个只读引擎，零新增读口、零新状态、零新控件。
    const __cnVerdict = (function () {
      const ready = chs.filter(function (c) { return !!(c.cfg && (c.cfg.baseUrl || c.cfg.apiKey)); });
      const line1 = ready.length
        ? ('已填写连接信息（尚未验证）：' + ready.length + ' 个通道（' + ready.map(function (c) { return c.name; }).join(' / ') + '）')
        : '还不能用：一个通道都没配 —— 发消息会失败，先在各行的 Base URL 与 Key 上填一条真能通的';
      const pick = ready[0] || chs[0] || null;
      const pcfg = (pick && pick.cfg) || {};
      const line2 = pick
        ? ('走哪条：' + pick.name + (pcfg.model ? (' · 模型 ' + esc(pcfg.model)) : ' · 请先选择或填写模型名并保存，否则无法发送消息'))
        : '走哪条：还没有通道可选';
      const q = WA.apiRouter.queueLength();
      const line3 = '出问题去哪看：同时最多 ' + WA.apiRouter.getConcurrency() + ' 个请求'
        + (q ? ('，当前排队 ' + q + ' 个') : '，当前没有排队')
        + '；折叠里有叙述镜片 / 回包守卫 / 渠道探针三份读数；身份探针在每个通道卡片的「身份探针」按钮上，点了才发一次（不发=零支出）';
      return '<div class="wa-verdict"><b>此刻</b><ul>'
        + [line1, line2, line3].map(function (x) { return '<li>' + x + '</li>'; }).join('')
        + '</ul></div>';
    })();
    return `
      ${__cnVerdict}
      <div class="wa-sec">通道明细（一行一个通道：Base URL / Key / 模型）</div>
      ${chs.map(c => `
        <div class="wa-chan" data-chan="${c.name}">
          <div class="wa-chan-head"><b>${c.name}</b> ${c.cfg ? '<span class="wa-badge wa-on">已配置</span>' : '<span class="wa-badge">默认</span>'}</div>
          <input class="wa-input wa-ch-base" placeholder="Base URL（如 https://api.openai.com/v1）" value="${esc((c.cfg || {}).baseUrl || '')}"/>
          <input class="wa-input wa-ch-key" type="password" placeholder="API Key" value="${esc((c.cfg || {}).apiKey || '')}"/>
          <input class="wa-input wa-ch-model" placeholder="模型名（手打或从下方清单选）" value="${esc((c.cfg || {}).model || '')}"/>
          ${(() => {
            // v2.517.0（OPV26-5 UI 面）：模型清单候选下拉。UI 只读引擎（modelCatalog.list），不自算。
            //   清单未拉取/过期（no-cache）时如实展示，不拿空清单冒充事实。
            const cat = (WA.modelCatalog && WA.modelCatalog.list) ? WA.modelCatalog.list({ channel: c.name }) : null;
            if (!cat || !cat.ok) return '<div class="wa-dim wa-cat-hint">填好地址和 Key 即可拉取，选好模型后再点「保存」</div>';
            const ms = cat.models || [];
            return '<div class="wa-row"><select class="wa-input wa-ch-cands"><option value="">— 从清单选择（共 ' + ms.length + ' 个）—</option>'
              + ms.map(m => '<option value="' + esc(m) + '">' + esc(m) + '</option>').join('')
              + '</select></div><div class="wa-dim wa-cat-hint">清单来自服务端 /models（缓存窗口内复用），选中只回填输入框，仍需点「保存」</div>';
          })()}
          <div class="wa-row">
            <button class="wa-btn wa-mini wa-ch-fetch">拉取清单</button>
            <button class="wa-btn wa-mini wa-ch-save">保存</button>
            <button class="wa-btn wa-mini wa-ch-probe" title="发一次 8 项拄写探针（1 个短请求），只判「像不像高阶模型」；不进世界、不进正文">身份探针</button>
            <button class="wa-btn wa-mini wa-ch-fp" title="发一次三问数值指纹探针（1 个短请求，本会话限次），与参考指纹及服务端回执对证；不进世界、不进正文">数值指纹</button>
            <button class="wa-btn wa-mini wa-ch-fp-pin" title="把这条通道最近一次指纹设为参考（确认是你要的模型时再点）">设为参考</button>
          </div>
          <div class="wa-dim wa-ch-fp-hint">${(() => {
            // V33 EX7：数值指纹读数 —— 只读 modelFingerprint.view（措辞由引擎 textOf 出，面板不另写）。
            const F = WA.modelFingerprint;
            const v = (F && typeof F.view === 'function') ? F.view(c.name) : null;
            if (!v || !v.enabled) return '';
            return (v.text ? esc('数值指纹：' + v.text) + ' · ' : '') + esc('本会话还可探 ' + v.left + '/' + v.maxRuns + ' 次');
          })()}</div>
          <div class="wa-dim wa-ch-probe-hint">${(() => {
            const cp = WA.channelProbe;
            const last = (cp && cp.diagnose && cp.diagnose().last) || null;
            if (!last || last.channel !== c.name) return '';
            const tag = last.status === 'weak' ? '可疑' : last.status === 'inconclusive' ? '旁证' : '未得结论';
            return '上次探针：' + tag + (last.total ? ('（' + last.hit + '/' + last.total + '）') : '')
              + (last.reason ? (' · ' + esc(last.reason)) : '');
          })()}</div>
        </div>`).join('')}
      <div class="wa-sec">并发上限：<b id="wa-conc-v">${WA.apiRouter.getConcurrency()}</b>（队列 ${WA.apiRouter.queueLength()}）</div>
      <input type="range" min="1" max="10" value="${WA.apiRouter.getConcurrency()}" id="wa-conc" class="wa-range" title="同时进行的 AI 请求上限（调高会更快，但可能触发供应商限流）"/>
      ${stitch}`;
  }
  function renderFindCenter() {
    const H = WA.historySearch;
    const ok = !!(H && typeof H.search === 'function');
    let cat = [];
    // ⚠ 这里必须写**全限定**名：本仓引用面（inventory 的 REF_RE）只认 `WA.ns.mem`，
    //   写成 `H.catalog()` 会让这个**真玩家路径读数**在账本上被算成「外部零引用」。
    try { cat = ok ? WA.historySearch.catalog() : []; } catch (e) { cat = []; }
    const absent = cat.filter(function (c) { return !c.ok; });
    let rec = { count: 0, max: 0 };
    try { rec = (!ok || typeof H.recent !== 'function') ? rec : H.recent(); } catch (e) { }
    let recordState = '';
    if (!WA.recordDecay || typeof WA.recordDecay.view !== 'function') {
      recordState = '<div class="wa-item wa-dim" id="wa-v39-record-absent">记载衰减：引擎缺席</div>';
    } else {
      try {
        const rv = WA.recordDecay.view();
        recordState = rv && rv.shapeOk === true
          ? (rv.enabled === true
            ? '<div class="wa-item" id="wa-v39-record-present">记载还剩几成：碑刻 ' + Number((rv.byMedium || {}).stone || 0)
              + ' · 纸册 ' + Number((rv.byMedium || {}).paper || 0) + ' · 口传 ' + Number((rv.byMedium || {}).oral || 0)
              + '（完整 ' + Number(rv.intact || 0) + ' / 已损 ' + Number(rv.damaged || 0) + ' / 全损 ' + Number(rv.lost || 0)
              + '）</div>'
            : '<div class="wa-item wa-dim" id="wa-v39-record-refused">记载衰减：这一轴已关闭，不是「载体没有损耗」</div>')
          : '<div class="wa-item wa-log-warn" id="wa-v39-record-unreadable">记载衰减：读不出（'
            + esc((rv && rv.shapeNote) || 'shape-bad') + '）</div>';
      } catch (e) {
        recordState = '<div class="wa-item wa-log-warn" id="wa-v39-record-unreadable">记载衰减：读不出（读数时抛错）</div>';
      }
    }
    return `
      <div class="wa-sec">世界历史检索（编年史 / 人物 / 地点 / 组织 / 规则 / 世界书条目）</div>
      <div class="wa-dim">（一个入口查六处：每条结果必须标明来源，可跳到来源页。只在本机保存最近查询和筛选偏好，不引入全文索引。
        本页<b>只读</b> —— 它不改世界、不替你把结果抄进档。此刻：
        <b>${ok ? cat.filter(function (c) { return c.ok; }).length + ' / ' + cat.length + ' 面在场' : '检索面缺席'}</b>、
        最近查询 <b>${rec.count}</b> / ${rec.max} 条。</div>
      ${absent.length ? `<div class="wa-dim">此刻读不到的面：<b>${absent.map(function (c) { return c.label; }).join('、')}</b>
        —— 这些面的结果**不在**下面那份结果里，「没查着」与「查不了」是两件事。</div>` : ''}
      <div class="wa-row">
        <input id="wa-hs-q" class="wa-input" aria-label="检索词" placeholder="检索词（例如：扁担巷 / 茶楼老板）…"/>
        <button class="wa-btn" id="wa-hs-go" title="布：查六个面（走 WA.historySearch.search()，纯读）">检索</button>
        <button class="wa-btn" id="wa-hs-count" title="只取计数：共多少条命中（走 count()，不把命中行拿回来）">只数一条</button>
      </div>
      <div class="wa-row">
        <select id="wa-hs-face" class="wa-input" aria-label="单面检索">
          <option value="">六个面一起查</option>
          <option value="chronicle">只查 编年史</option>
          <option value="people">只查 人物</option>
          <option value="places">只查 地点</option>
          <option value="orgs">只查 组织</option>
          <option value="rules">只查 规则</option>
          <option value="entries">只查 世界书条目</option>
        </select>
        <input id="wa-hs-limit" class="wa-input" aria-label="显示条数上限" placeholder="显示上限（可空）"/>
        <label class="wa-row"><input id="wa-hs-remember" type="checkbox"/> 记进最近查询</label>
      </div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-hs-recent" title="最近查询清单（本机 localStorage，不进存档）">最近查询</button>
        <button class="wa-btn" id="wa-hs-clear" title="清空最近查询">清空记录</button>
        <button class="wa-btn" id="wa-hs-filters" title="上次查的面（常用过滤面）">常用过滤</button>
      </div>
      <div class="wa-row">
        <select id="wa-hs-jumpface" class="wa-input" aria-label="按面跳到来源页">
          <option value="">跳到…（按面）</option>
          <option value="chronicle">编年史 → 记忆页</option>
          <option value="people">人物 → 人物页</option>
          <option value="places">地点 → 世界页</option>
          <option value="orgs">组织 → 人物页</option>
          <option value="rules">规则 → 设置页</option>
          <option value="entries">世界书条目 → 注入页</option>
        </select>
        <span class="wa-dim">跳转走引擎的路由表（只读出口），本页不自己拼页名。</span>
      </div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-hs-diag" title="自证面：六面在场性、路由表、上限、本进程计数">诊断</button>
        <span class="wa-dim">原始记录：WA.historySearch.search() / catalog() / recent()（本页不另存一份）</span>
      </div>
      <div class="wa-sec">记载还剩几成</div>
      ${recordState}
      <div class="wa-row">
        <input id="wa-v39-record-id" class="wa-input" aria-label="记载编号" placeholder="已登记的记载编号"/>
        <select id="wa-v39-record-medium" class="wa-input" aria-label="记载载体">
          <option value="stone">碑刻</option><option value="paper">纸册</option><option value="oral">口传</option>
        </select>
        <button class="wa-btn" id="wa-v39-record-trace" title="只查已经登记的记载轨迹，不推进衰减">看记载轨迹</button>
      </div>
      <div id="wa-v39-record-out" class="wa-out"></div>
      <div class="wa-sec">传闻来路（这件事是从谁那儿传出来的）</div>
      <div class="wa-dim">（逐跳念：谁在第几轮听谁说的、哪几跳改了口。链缺环就断在那一环 ——
        原始记录 <code>WA.hearsayTrace.trace()</code>，本页**不自己走一遍链**；它也不判谁撒谎，
        那是 K3 的事。）</div>
      <div class="wa-row">
        <input id="wa-ht-ev" class="wa-input" aria-label="哪件事" placeholder="哪件事（例如：桥塌了）…"/>
        <input id="wa-ht-who" class="wa-input" aria-label="谁听说的" placeholder="谁听说的（人名）…"/>
        <button class="wa-btn" id="wa-ht-go" title="读：走 WA.hearsayTrace.trace()，纯读，不写世界">追这条</button>
        <button class="wa-btn" id="wa-ht-list" title="读：账上有几件事在传（走 list()）">账上有哪些</button>
      </div>
      <div id="wa-ht-out" class="wa-out"></div>
      <div id="wa-hs-out" class="wa-out"></div>`;
  }
  function renderOffline() {
    const cfg = (WA.offlineTick && WA.offlineTick.getSettings) ? WA.offlineTick.getSettings() : null;
    const en = !!(cfg && cfg.enabled);
    const kinds = (WA.offlineTick && WA.offlineTick.KINDS) || ['task', 'pact', 'feud'];
    const labels = (WA.offlineTick && WA.offlineTick.KIND_LABEL) || {};
    const opt = function (k) {
      return '<option value="' + k + '"' + (k === 'task' ? ' selected' : '') + '>' + esc(labels[k] || k) + '</option>';
    };
    // v2.156.0（SP1/S1）：同 rpcfg/sfcfg 的理由 ——「读数是空的」与「这一类被关掉了」在界面上本是两件事。
    const ptcfg = (WA.playtime && WA.playtime.getSettings) ? WA.playtime.getSettings() : null;
    const orcfg = (WA.offlineReturn && WA.offlineReturn.getSettings) ? WA.offlineReturn.getSettings() : null;
    const fcfg = (WA.farfield && WA.farfield.getSettings) ? WA.farfield.getSettings() : null;
    // v2.152.0（RP6）：渲染观测面的**设置读数**。为什么它必须是产品消费方：
    //   「读数一直是空的」与「观测被关掉了」在界面上本是两件事，只看输出区是不可分的。
    //   所以这里把 enabled 摆到段落说明里——控制台里手调一次不算接线，用户要能看见。
    const rpcfg = (WA.renderPerf && WA.renderPerf.getSettings) ? WA.renderPerf.getSettings() : null;
    const sfcfg = (WA.storageForecast && WA.storageForecast.getSettings) ? WA.storageForecast.getSettings() : null;
    // v2.153.0（RX5/RX6）：同 rpcfg/sfcfg 的理由 ——「读数是空的」与「这一类被关掉了」在界面上本是两件事。
    const pgcfg = (WA.plotGauge && WA.plotGauge.getSettings) ? WA.plotGauge.getSettings() : null;
    const btcfg = (WA.branchTree && WA.branchTree.getSettings) ? WA.branchTree.getSettings() : null;
    return `
      <div class="wa-sec">跨会话记忆锚（你不在的这段时间）</div>
      <div class="wa-dim">锚是「这条线是玩家推出来的」的声明，<b>不是锁</b>：它不冻结任何数值，只对离线这一批负责 ——
        离线推演不许覆盖它；遇到与锚相抵的改动一律记为跳过（不回滚：回滚会把同一轮里无关的好改动一起撤掉）。</div>
      <label class="wa-row"><input id="wa-ot-enabled" type="checkbox" ${en ? 'checked' : ''}/> 启用跨会话记忆锚</label>
      <div class="wa-row"><input id="wa-ot-path" class="wa-input" placeholder="路径（如 people.p1.life / worldFacts）"/><select id="wa-ot-kind" class="wa-input wa-w60" aria-label="锚类别">${kinds.map(opt).join('')}</select></div>
      <div class="wa-row"><input id="wa-ot-note" class="wa-input" placeholder="备注（如「找回了姐姐」）"/><button class="wa-btn" id="wa-ot-anchor" title="登记一条锚（同路径重复执行不会再生效：只刷新文本与时间，不重复入账）">登记锚</button><button class="wa-btn" id="wa-ot-anchors" title="当前在场（未释放）的锚路径清单">锚清单</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-ot-release" title="释放一条锚（破坏性，故必须显式）：世界真的变了——任务被推翻、同盟破裂。不删行，行保留为已释放（「曾经锚过」是复盘材料）">释放锚</button><button class="wa-btn" id="wa-ot-tick" title="按世界钟离线时长结一轮（步长与轮数上限由设置决定）。首调只落基准——「不知道你走了多久」不等于「你走了零秒」">结算离线时长</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-ot-summary" title="最近一批的「你不在时发生了什么」摘要">摘要</button><button class="wa-btn" id="wa-ot-block" title="注入块预览（只读）：把此刻会递进正文的那一段原样打出来">注入块</button><button class="wa-btn" id="wa-ot-stat" title="锚/批次/跳过三环与上限读数">台账</button></div>
      <div class="wa-sec">远方世界脉搏（你不在的地方）</div>
      <div class="wa-dim">近场（<b>玩家所在</b>）与远场（其他地方）分开：远场有自己简化的持续状态（只记大势，不记人名与明细），
        纯规则驱动 —— <b>不消耗 AI</b>。消息按距离延迟渗入近场，且转述会失真（「原话」与「听说的」不是一回事）。</div>
      <label class="wa-row"><input id="wa-ff-enabled" type="checkbox" ${(fcfg && fcfg.enabled) ? 'checked' : ''}/> 启用远方世界脉搏</label>
      <div class="wa-row"><button class="wa-btn" id="wa-ff-partition" title="按距离切近/远场。划分线以 region.places() 为原始记录（本模块不另存一份地区表）">分区</button><button class="wa-btn" id="wa-ff-pending" title="在途传闻（未到期的必须在这里看得见 ——「在路上」不是「没发生」）">在途</button><button class="wa-btn" id="wa-ff-stat" title="远方大事记/在途/已传到近场三环与上限读数（含四类上限：推演/窗口预算/在途/转移包）">台账</button></div>
      <div class="wa-dim">v2.157.0 四类上限<b>分列</b>（它们此前挤在一个数字上）：「一次推几窗」（推演上限）／
        「窗口预算」（同时也是大事记环长）／「在途能装几条」（满即<b>暂停接新批次</b>，不静默挤掉没到的信）／
        「一次转移包几条」（<b>整批交付或整批拒收</b>，不做部分交付）。</div>
      <label class="wa-row"><input id="wa-ff-auto" type="checkbox" ${(fcfg && fcfg.auto) ? 'checked' : ''}/> 按剧情时间自动推进远方</label>
      <div class="wa-row"><button class="wa-btn" id="wa-ff-tick" title="按当前剧情日推进一次（读 playtime.story().dayIndex，窗口数由「剧情日走了几日」决定；零时间/倒退/重放一窗不推）">按剧情日推一次</button><button class="wa-btn" id="wa-ff-transfer" title="把已传到近场的消息打成一个转移包（整批或拒收，超容量报 too-many）">转移包</button></div>
      <div id="wa-ff-out" class="wa-out"></div>
      <div id="wa-ot-out" class="wa-out"></div>
      <div class="wa-sec">游玩活动基准与时间来源（v2.156.0）</div>
      <div class="wa-dim">四种时间各有各的读法，<b>不合并</b>：墙钟（测量）／决策时间（可复现，回放冻结的是这一条）／
        剧情时间（正文世界钟，<b>缺失即拒算</b>——不拿真实时间顶替）／真实活动基准（每聊天「上次有效活动」）。</div>
      <div class="wa-dim">活动基准的价值是一句话：<b>「不知道你走了多久」与「你走了零秒」必须可分</b>。
        它是进程侧记忆（刻意不进世界存档），且<b>读取不改基准</b>——只有「更新基准」会推进它
        （先读后写是恢复编排的纪律：先刷新基准会把离线间隔抹掉）。</div>
      <div class="wa-dim">活动基准此刻：<b>${(ptcfg && ptcfg.enabled) ? '开' : '关'}</b>（关闭时写入被拒收，读数会一直空——这与「本聊天还没活动过」不是一回事）。</div>
      <label class="wa-row"><input id="wa-pt-enabled" type="checkbox" ${(ptcfg && ptcfg.enabled) ? 'checked' : ''}/> 启用游玩活动基准</label>
      <div class="wa-row"><button class="wa-btn" id="wa-pt-read" title="读回本聊天的活动基准（**不改基准**）。「从没记过」与「存储读不出来」在这里分列">读基准</button><button class="wa-btn" id="wa-pt-touch" title="更新本聊天的活动基准（显式动作，绕过节流——节流是给自动调用方的有界频率，不是给按钮的）">更新基准</button></div>
      <div class="wa-sec">离线恢复编排（v2.156.0）</div>
      <div class="wa-dim">玩家离开的这段真实时间，<b>由谁去结算</b>与<b>结算成什么</b>是两件事：本段管前者 ——
        它读活动基准、按配置恢复一轮离线推演，并把「你不在时」的摘要交给注入链。默认<b>关</b>
        （它会写世界，本仓对写入型模块一律默认关）。失败不假装：错误代码逐条如实报，
        重试沿用同一条随机磁带——重试不该再掷一次骰子。</div>
      <div class="wa-dim">恢复编排此刻：<b>${(orcfg && orcfg.enabled) ? '开' : '关'}</b>（关闭时不自动恢复，手动按钮仍可显式跑一次）。</div>
      <label class="wa-row"><input id="wa-or-enabled" type="checkbox" ${(orcfg && orcfg.enabled) ? 'checked' : ''}/> 启用离线恢复编排</label>
      <div class="wa-row"><button class="wa-btn" id="wa-or-recover" title="按当前活动基准恢复一轮（先读后写：基准在恢复前先取快照，否则刷新基准会把离线间隔抹掉）">恢复一轮</button><button class="wa-btn" id="wa-or-stat" title="恢复/跳过/失败三环与票据复核读数">台账</button></div>
      <div id="wa-or-out" class="wa-out"></div>
      <div class="wa-sec">性能与水位（v2.152.0）</div>
      <div class="wa-dim">两条观测链分列：面板渲染链（切页/重绘的耗时与 DOM 规模）与存储水位（按增速外推多少轮后到达配额档位）。
        都是<b>只读观测</b>——不做增量优化、不自动清理（发现劣化的是读数，改配置的是人）。
        渲染观测此刻：<b>${(rpcfg && rpcfg.enabled) ? '开' : '关'}</b>（关闭时不记任何一次重绘，读数会一直空——这与「还没切过页」不是一回事）。</div>
      <div class="wa-sec">记录面板渲染读数（v2.152.0）</div>
      <label class="wa-row"><input id="wa-rp-enabled" type="checkbox" ${(rpcfg && rpcfg.enabled) ? 'checked' : ''}/> 记录面板渲染读数</label>
      <div class="wa-row"><button class="wa-btn" id="wa-rp-stat" title="逐页渲染读数（次数/平均耗时/平均节点数/最近耗时）">渲染读数</button><button class="wa-btn" id="wa-rp-trend" title="三基准均值对照（近10/近50/全窗）">渲染趋势</button><button class="wa-btn" id="wa-rp-reset" title="清空两条观测链的内存环（渲染样本环 + 存储样本环）。只清进程态读数，不动存档、不改配置——「重新量一遍」与「抹掉证据」是两件事，故此处只清前者">清空观测</button></div>
      <div class="wa-sec">存储水位预测（v2.152.0）</div>
      <label class="wa-row"><input id="wa-sf-enabled" type="checkbox" ${(sfcfg && sfcfg.enabled) ? 'checked' : ''}/> 启用存储水位预测</label>
      <div class="wa-row"><button class="wa-btn" id="wa-sf-sample" title="采一次当前总字节样本（每轮结算后由调用方采，此处手动补采）">采样本</button><button class="wa-btn" id="wa-sf-forecast" title="按最小二乘外推到达 50%/75%/90%/100% 配额的轮数">水位预测</button><button class="wa-btn" id="wa-sf-stat" title="样本环与失败原因读数">台账</button></div>
      <div id="wa-rp-out" class="wa-out"></div>
      <div class="wa-sec">剧情深度与分支树（v2.153.0）</div>
      <div class="wa-dim">两条只读面。<b>张力指数</b>是四分量加权合成（悬念存量 30／推进动能 30／暗流成熟 25／到期压力 15），
        分量缺席时**该分量与它的权重一并剔除**、按在场权重归一 ——「没有线程」是<b>无从判定</b>，不是「暗流全不成熟」（算 0 分就是把后者伪装成前者）。
        <b>分支树</b>记的是玩家**实际做过**的选择；回放用的是当时那次预演钉下的那份世界指纹，世界变了就如实说不可回放。
        两条都不写世界：不自动收线、不自动推进、**零自动登记**。</div>
      <div class="wa-sec">剧情深度仪（v2.153.0）</div>
      <label class="wa-row"><input id="wa-pg-enabled" type="checkbox" ${(pgcfg && pgcfg.enabled) ? 'checked' : ''}/> 启用剧情深度仪</label>
      <div class="wa-row"><button class="wa-btn" id="wa-pg-read" title="张力指数与四个分量（分量各自可读 —— 合成值失真的第一诊断手段就是「看哪个分量在动」）">张力读数</button><button class="wa-btn" id="wa-pg-trend" title="走向（末 3 次比较方向一致才算连续）。两个点连不成趋势，不足 3 点如实说">走向</button><button class="wa-btn" id="wa-pg-advice" title="收线建议（不是剧情建议）—— 每条都带它自己读到的数">收线建议</button><button class="wa-btn" id="wa-pg-stat">台账</button></div>
      <div class="wa-row"><input id="wa-bt-round" class="wa-input" placeholder="第几轮（如 12）"/><input id="wa-bt-prompt" class="wa-input" placeholder="面对什么（如「要不要说出真相」）"/><input id="wa-bt-opts" class="wa-input" placeholder="走法（逗号分隔，至少两条）"/><button class="wa-btn" id="wa-bt-fork" title="登记一个分叉点。零自动登记 —— 谁在哪个点分叉由调用方决定（自动判断『这是重大选择』需要叙事判断，本模块不替模型做这件事）。走法不足两条拒收 no-options：一条走法的「选择」是流水账，不是分叉">登记分叉点</button></div>
      <div class="wa-row"><input id="wa-bt-id" class="wa-input" placeholder="分叉点 id"/><input id="wa-bt-choice" class="wa-input" placeholder="实际选了哪条（须在登记表内）"/><button class="wa-btn" id="wa-bt-choose" title="记录实际选择（只补一格，不新增节点）。选了登记表以外的走法一律拒收 bad-value —— 不悄悄追加，否则「我登记了三条、实际走了第四条」在树上长得像正常分支">记录选择</button><button class="wa-btn" id="wa-bt-replay" title="回放某点的预演结论。世界已变即如实报 not-comparable —— 不拿一个旧结论冒充可以回放">回放</button></div>
      <div class="wa-sec">多结局分支树（v2.153.0）</div>
      <label class="wa-row"><input id="wa-bt-enabled" type="checkbox" ${(btcfg && btcfg.enabled) ? 'checked' : ''}/> 启用多结局分支树</label>
      <div class="wa-row"><button class="wa-btn" id="wa-bt-tree" title="分支树 JSON（节点 = 分叉点，边 = 选择）。只给 JSON，不做图形渲染">分支树</button><button class="wa-btn" id="wa-bt-compare" title="两个分叉点的可比性对比。缺指纹是 unknown（没得比），不是 diff（比出来不一样）">比对两点</button><button class="wa-btn" id="wa-bt-nodes" title="分叉点清单（含各自有没有预览、选了哪条）">节点清单</button><input id="wa-bt-a" class="wa-input" placeholder="基点 id"/><input id="wa-bt-b" class="wa-input" placeholder="另一点 id"/></div>
      <div id="wa-pg-out" class="wa-out"></div>`;
  }
  function renderParallelWorld() {
    const s = WA.store.get();
    const pw = s.parallelWorld || { clock: '', npcs: [], relations: [], modules: [], round: 0 };
    const cfg = (WA.parallelWorld && typeof WA.parallelWorld.effectiveSettings === 'function') ? WA.parallelWorld.effectiveSettings() : { enabled: false, autoMode: 'manual', autoInterval: 5, diceEnabled: false, detailLevel: 'normal' };
    const st = (WA.parallelWorld && typeof WA.parallelWorld.stat === 'function') ? WA.parallelWorld.stat() : { advances: 0, failed: 0 };
    const npcs = pw.npcs || [];
    const rels = pw.relations || [];
    const mods = pw.modules || [];
    const IMPACTS = (WA.parallelWorld && WA.parallelWorld.IMPACTS) || ['none', 'low', 'mid', 'high', 'critical'];
    const IL = (WA.parallelWorld && WA.parallelWorld.IMPACT_LABEL) || {};
    const hot = mods.filter(function (m) { return IMPACTS.indexOf(m.impact_level) >= IMPACTS.indexOf('high'); });
    let out = '';
    out += '<div class="wa-stat-grid">'
      + '<div class="wa-stat"><div class="wa-stat-v">' + npcs.length + '</div><div class="wa-stat-k">平行NPC</div></div>'
      + '<div class="wa-stat"><div class="wa-stat-v">' + mods.length + '</div><div class="wa-stat-k">平行事件</div></div>'
      + '<div class="wa-stat"><div class="wa-stat-v">' + hot.length + '</div><div class="wa-stat-k">高影响（将注入）</div></div>'
      + '<div class="wa-stat"><div class="wa-stat-v">' + (pw.round || 0) + '</div><div class="wa-stat-k">推进轮次</div></div>'
      + '</div>';
    // 控制区
    out += '<div class="wa-sec">推演控制</div>'
      + '<div class="wa-row"><label class="wa-node"><input type="checkbox" id="wa-pw-enable" ' + (cfg.enabled ? 'checked' : '') + '><span class="wa-node-label">启用平行世界</span></label>'
      + ' <select id="wa-pw-mode" aria-label="推进模式" class="wa-input wa-w60"><option value="manual"' + (cfg.autoMode === 'manual' ? ' selected' : '') + '>手动</option><option value="per_turn"' + (cfg.autoMode === 'per_turn' ? ' selected' : '') + '>每轮推进</option><option value="every_n"' + (cfg.autoMode === 'every_n' ? ' selected' : '') + '>每N轮</option><option value="dice"' + (cfg.autoMode === 'dice' ? ' selected' : '') + '>骰子（1/6）</option></select>'
      + ' <input type="number" id="wa-pw-int" class="wa-input wa-w60" min="1" max="50" value="' + cfg.autoInterval + '" title="每N轮推进的N" disabled>'
      + ' <label class="wa-node"><input type="checkbox" id="wa-pw-dice" ' + (cfg.diceEnabled ? 'checked' : '') + '><span class="wa-node-label">骰子</span></label>'
      + ' <select id="wa-pw-detail" aria-label="推进明细" class="wa-input wa-w60"><option value="brief"' + (cfg.detailLevel === 'brief' ? ' selected' : '') + '>简</option><option value="normal"' + (cfg.detailLevel === 'normal' ? ' selected' : '') + '>中</option><option value="rich"' + (cfg.detailLevel === 'rich' ? ' selected' : '') + '>丰</option></select>'
      + ' <button class="wa-btn wa-mini" id="wa-pw-save">存</button></div>'
      + '<div class="wa-row"><button class="wa-btn" id="wa-pw-advance" ' + (cfg.enabled ? '' : 'disabled') + ' title="调用推演器跑一轮（走 inference 通道）">▶ 手动推进一轮</button>'
      + ' <button class="wa-btn wa-mini" id="wa-pw-prompt" title="预览推进提示词（含六大审查协议）">提示词</button>'
      + ' <button class="wa-btn wa-mini" id="wa-pw-block" title="预览当前会注入主线的平行世界块">注入块</button></div>'
      + '<div class="wa-dim">推进 ' + st.advances + ' 次 / 失败 ' + st.failed + ' 次' + (st.lastErr ? ' · 最近失败：' + esc(String(st.lastErr).slice(0, 80)) : '') + '</div>';
    if (pw.clock) out += '<div class="wa-kv"><span>世界时间锚</span><b>' + esc(pw.clock) + '</b></div>';
    // NPC 档案
    const nRows = npcs.slice(-12).reverse().map(function (n) {
      const gi = npcs.indexOf(n);
      const kb = Object.keys(n.knowledge || {}).filter(function (k) { return n.knowledge[k]; }).map(function (k) { return k + ':' + String(n.knowledge[k]).slice(0, 30); });
      return '<div class="wa-item"><b>' + esc(n.name) + '</b> <span class="wa-dim">情绪' + esc(String(n.emotionLevel != null ? n.emotionLevel : '?')) + '/态度' + esc(String(n.attitudeLevel != null ? n.attitudeLevel : '?')) + '</span>'
        + (n.CURRENT_THOUGHT ? '<div class="wa-dim">想法：' + esc(String(n.CURRENT_THOUGHT).slice(0, 80)) + '</div>' : '')
        + ((n.SHORT_TERM_GOAL || n.LONG_TERM_GOAL) ? '<div class="wa-dim">目标：' + esc(String(n.SHORT_TERM_GOAL || '').slice(0, 30)) + (n.LONG_TERM_GOAL ? ' → ' + esc(String(n.LONG_TERM_GOAL).slice(0, 30)) : '') + '</div>' : '')
        + (kb.length ? '<div class="wa-dim">认知：' + esc(kb.join('；').slice(0, 120)) + '</div>' : '')
        + ' <button class="wa-btn wa-mini" data-pwnrm="' + gi + '" title="移除该NPC档案（连带关系边）">✕</button></div>';
    });
    out += '<div class="wa-sec">平行NPC档案（' + npcs.length + '，示最近 12）</div>'
      + '<div class="wa-list">' + (nRows.join('') || '<div class="wa-empty">暂无档案——手动录入或推进一轮自动生成</div>') + '</div>'
      + '<div class="wa-row"><input type="text" id="wa-pw-npc-name" class="wa-input" placeholder="NPC姓名" maxlength="24">'
      + ' <input type="text" id="wa-pw-npc-goal" class="wa-input" placeholder="当前想法/目标（可选）" maxlength="120">'
      + ' <button class="wa-btn wa-mini" id="wa-pw-npc-add">+ NPC</button></div>';
    // 关系网
    if (rels.length) {
      const rRows = rels.slice(-20).reverse().map(function (r) {
        return '<div class="wa-item wa-dim">' + esc(r.from) + ' → ' + esc(r.to) + ' <span class="wa-badge">' + esc(r.type || '无') + '</span></div>';
      });
      out += '<div class="wa-sec">关系网（' + rels.length + '，示最近 20）</div><div class="wa-list">' + rRows.join('') + '</div>';
    }
    // 事件模块
    const mRows = mods.slice(-10).reverse().map(function (m) {
      const gi = mods.indexOf(m);
      const hotNow = IMPACTS.indexOf(m.impact_level) >= IMPACTS.indexOf('high');
      return '<div class="wa-item"><b>' + esc(m.title) + '</b> <span class="wa-badge ' + (hotNow ? 'wa-on' : '') + '">' + esc(IL[m.impact_level] || m.impact_level) + (hotNow ? '·注入' : '') + '</span>'
        + (m.perspective ? ' <span class="wa-dim">[' + esc(m.perspective) + ']</span>' : '')
        + (m.detail ? '<div class="wa-dim">' + esc(String(m.detail).slice(0, 100)) + '</div>' : '')
        + ' <button class="wa-btn wa-mini" data-pwmod="' + gi + '" title="丢弃该平行事件">✕</button></div>';
    });
    out += '<div class="wa-sec">平行事件（' + mods.length + '，示最近 10）</div>'
      + '<div class="wa-list">' + (mRows.join('') || '<div class="wa-empty">暂无平行事件（推进一轮生成）</div>') + '</div>';
    // v2.35.0: 平行世界子树快照（与工具页全量 toolSnapshot 区分：只序列化 parallelWorld 核心，不含 settings）
    const snaps = (WA.parallelWorld && typeof WA.parallelWorld.listSnapshots === 'function') ? WA.parallelWorld.listSnapshots() : (pw.snapshots || []);
    const sRows = (snaps || []).slice().reverse().map(function (sp) {
      return '<div class="wa-item"><b>' + esc(sp.label || sp.id) + '</b> <span class="wa-dim">第' + esc(String(sp.round || 0)) + '轮' + (sp.clock ? ' · ' + esc(sp.clock) : '') + '</span>'
        + ' <button class="wa-btn wa-mini" data-pwsnap-restore="' + esc(sp.id) + '">恢复</button>'
        + ' <button class="wa-btn wa-mini" data-pwsnap-drop="' + esc(sp.id) + '">✕</button></div>';
    }).join('');
    out += '<div class="wa-sec">平行世界快照（' + (snaps || []).length + '）</div>'
      + '<div class="wa-row"><input type="text" id="wa-pw-snap-label" class="wa-input" placeholder="快照名（可空=按轮次）" maxlength="40">'
      + ' <button class="wa-btn wa-mini" id="wa-pw-snap-save" title="保存当前平行世界子树（NPC/关系/事件/时间锚/轮次）">保存快照</button></div>'
      + '<div class="wa-list">' + (sRows || '<div class="wa-empty">暂无快照</div>') + '</div>';
    out += '<div id="wa-pw-out" class="wa-out"></div>';
    // v2.651.0（V38 B6）：平行世界页尾部接「并排对照」一块（本页正是「这边与那边」的所在地）。
    out += __v38XD();
    return out;
  }
  // ══ 段体结束 ══
  function __wrap(f) { return function () { __apply(); return f.apply(null, arguments); }; }
  WA.panelSegPages3 = {
    VERSION: VERSION,
    bind: bind,
    renderHealth: __wrap(renderHealth),
    renderConnect: __wrap(renderConnect),
    renderFindCenter: __wrap(renderFindCenter),
    renderOffline: __wrap(renderOffline),
    renderParallelWorld: __wrap(renderParallelWorld)
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('ui/pages/panel-seg-pages3', VERSION);
})();
