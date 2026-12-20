/**
 * WorldAxis ui/journal.js — 玩家面「夜读手札」（v2.406.0）
 *
 * v2.401 相对 v2.400 的增强（逐条对应玩家体验缺口）：
 *   ① 「自上次翻开以来」：记住上次合上手札时的世界刻度，新发生的条目标「新」，
 *      页签与悬浮球上出现未读点 —— 这是「世界在你不看时也在转」的直接证据。
 *   ② 可行动：远方/风声/伏笔每条都能「带进对话」（追加到酒馆输入框），
 *      玩家看到传闻就能接着演，而不是看完就算。
 *   ③ 人物分组：同场 / 别处 / 久未露面；卡片显示与你的亲疏与信任。
 *   ④ 新手引导：世界还是空的时候，概览显示三步开局而不是一排「还没有记录」。
 *   ⑤ 阅读偏好：纸色底，三档字号；尊重减弱动效。
 *   ⑥ 手势与无障碍：手机左右滑切页、Esc 关闭、页签带 aria 状态、焦点留在面板内。
 *   ⑦ 推演按钮有忙碌态，不能连点。
 *
 * 边界：只读世界（不写 store）；唯一的外部写是酒馆输入框（玩家主动点击）。
 *   ◈ 一律开手札（含开发者模式）；手札设置页里有通往完整面板的入口。所有字段读取带兜底。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  // v2.566.0（G20 门禁收口）：产品代码零裸调 Date.now()。本模块 3 处（手势打点两处 + 去重窗口
  //   一处）此前直接裸调，被「产品代码零裸调 Date.now()（去注释后）」判据点名。全仓惯例是
  //   一个带回退的薄壳：优先走 WA.clock.wallNow()（墙钟单一出口），clock 未装载时才回退。
  //   回退分支留在本 helper 体内，正是判据认可的形态（同 ui/panel.js 的 clockWall）。
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };
  const doc = WA.mainDoc || (typeof document !== 'undefined' ? document : null);
  // 对外只留一个**真消费**的入口（index.js 的 wa_diag_v1 装载面自证读它）。
  //   v2.542.0 收口：原稿导出的 render / tabs / go / unread 四个成员全仓零读取 —— 本仓口径是
  //   「不留死出口」（外部零引用要么接线、要么删），它们由内部事件与点击直接调用，不需要再开一次口。
  // 无头判据**不能只看 UA**：本仓 tests/mock.js 的 document 有 body、有 createElement，UA 里
//   也没有 jsdom/HeadlessChrome —— 只按原稿判据会在回归里真跑 DOM 逻辑。实测后果：mock 的
//   #wa-orb 是极简对象（没有 toggleAttribute）⇒ badge() 抛 TypeError，直接打断整轮回归。
//   故补三条结构判据：documentElement / querySelector / createDocumentFragment 任一不存在
//   = 不是真浏览环境（jsdom 三条都过，仍由 UA 那条兜住）。
  const __noDom = !doc || !doc.body || !doc.documentElement || typeof doc.querySelector !== 'function' || typeof doc.createDocumentFragment !== 'function' || (typeof navigator !== 'undefined' && /jsdom|HeadlessChrome/i.test(navigator.userAgent || ''));
  // v2.624.0（R303 跟位）：无头壳补 ownsOrb:false —— 面板的读点 `WA.journal && WA.journal.ownsOrb`
  //   在无头环境下原本查不到这个成员（inventory 判「成员不存在」= 真悬空），但语义上「没装载 UI
  //   就没有谁接管球」正是 false。补成员面而不是改判据：读点真实存在，缺的是无头壳的对称性。
  // v2.625.0：无头壳再补 refresh() —— v2.624.0 补 ownsOrb 是同一个理由（读点真实存在，
  //   缺的是无头壳的对称性）。engines/commission.js / operations.js / aftermath.js 三处的
  //   pokeJournal() 守卫是 `typeof WA.journal.refresh === 'function'`，静态引用面照样记
  //   `WA.journal.refresh` 六处 ⇒ 壳里没有这个键，inventory 就判「成员不存在」#6（真悬空）。
  //   语义上「没装载 UI 就没有可重绘的手札」正是返回 false，与 noDom 下 badge() 不跑同源。
  if (__noDom) { WA.journal = { open() {}, refresh() { return false; }, ownsOrb: false }; return; }   // 无头装载（测试）
  const KEY = 'worldaxis_journal_v1';

  const TABS = [
    { id: 'now', label: '此刻' }, { id: 'away', label: '远方' }, { id: 'people', label: '人物' },
    { id: 'threads', label: '线索' },
    // v2.624.0（MY-1）：第 6 个页签「我的」。
    //   为什么要有它：V35/V36 的 32 本玩家簿子此前只能写、只能在概览页看「本有几条 +
    //   最近三条」；玩家记到第 4 条以后就再也翻不到，也不能删。本页签把
    //   `WA.playerLedger.entries()` 的跨簿时间线给玩家看，并允许逐条删（转发给各簿 remove）。
    //   为什么放在「线索」与「设置」之间：前三页读世界（此刻/远方/人物），「线索」读世界
    //   的未收伏笔，本页读**我自己记的**，再往后才是配置 —— 读法上是同一条动线的下一站。
    //   ⚠ 加页签必须同批改 README 的「界面」节（tests/readme-slim-v2256.js 的 D3b/D3c
    //     拿本表做真源逐字比对页名与顺序）。
    { id: 'mine', label: '我的' },
    // v2.625.0（EA-1）：第 7 个页签「身家」。
    //   为什么要有它：六台管钱的引擎（livelihood / creditLedger / pawnRedemption /
    //   silverAssay / economy / commodityCirculation）全部有读口，但 `ui/` 里引用数为 0
    //   —— 玩家一处都看不到自己有多少钱、欠多少、当了什么。本页把六台读口聚合成一页。
    //   为什么放在「我的」之后、「设置」之前：前六页依次读世界（此刻/远方/人物/线索）、
    //   读自己记的（我的），本页读**自己的身家**，与「我的」同档（私有读数），
    //   再往后才是配置 —— 读法是同一条动线的下一站。
    //   ⚠ 加页签必须同批改 README 的「界面」节（tests/readme-slim-v2256.js 的 D3b/D3c
    //     拿本表做真源逐字比对页名与顺序）。
    { id: 'assets', label: '身家' },
    // v2.626.0（R311）：第 8 个页签「行动」。
    //   为什么要有它：actionDesk 有 20 条具名路由（board / workbench / preview /
    //   actFromScene / lifecycle / recoverAction …），能做的事横跨六大族；但 ui/ 里
    //   引用它的只有 ui/panel.js 那块开发者控制台 —— 玩家面一次都够不到。
    //   全仓玩家能真正动世界的控件此前只有 people-page 的 meet / letter 两个。
    //   本页把「此刻能做什么」摆出来，并让 ready 档的行直接点得动。
    //   为什么放在「身家」之后、「设置」之前：前七页是读（读世界 / 读自己记的 /
    //   读自己的身家），本页是**动**（把手伸进世界）；动完再往后才是配置。
    { id: 'act', label: '行动' },
    // v2.627.0（R312）：第 9 个页签「待办」。
    //   为什么要有它：core/unified-pending.js 把七台引擎的 pending() 聚合成一份
    //   三态读数（state / hands / skipped / faults / items），设计纪律写得很清楚
    //   —— 但消费者只有 engines/pending-recon.js（两账对读器）与 ui/panel.js 的
    //   开发者按钮。玩家面搜「待办」零命中，于是「七件事等你决策」与「什么也没发生」
    //   在玩家眼里同形。本页把聚合读数端到玩家眼前，并把「哪一源没接上/读坏了」单列。
    //   为什么放在「行动」之后、「设置」之前：前八页读世界 / 读自己记的 / 读身家 /
    //   动手；本页读**世界在等你什么**（决策队列），正接在「动手」之后，再往后才是配置。
    { id: 'todo', label: '待办' },
    // v2.628.0（R313）：第 10 个页签「存档」。
    //   为什么要有它：engines/checkpoints.js 是「存档 ≠ 保存过 = 分支」这一面的唯一实现
    //   （具名槽位 / 父链 / 手动满拒收 slots-full / 版本迁移 / 导出导入 / 分支计划），
    //   而 ui/journal.js 里搜「存档」零命中 —— 玩家够不到；ui/panel.js 的 #wa-par-* 是
    //   playerArchive 的作品归档，不是这台的槽位。于是「我存过三档、能回到第二档」与
    //   「我什么都没有、回不去」在玩家眼里同形。
    //   为什么放在「待办」之后、「设置」之前：前九页读世界 / 读自己 / 动手 / 看决策队列，
    //   本页管**退路**（把世界存回去、回到某一版），是动完手之后的事，再往后才是配置。
    { id: 'saves', label: '存档' },
    // v2.629.0（R314）：第 11 个页签「所知」。
    //   为什么要有它：世界里有整整一层在管「你知道什么、你又以为什么」，而玩家一次都够不到 ——
    //   engines/dormant-ladder.js（六态阶梯：未闻/听闻/未确认/已介入/已错过/已了结，view() 是读口）
    //   与 engines/misbelief.js（误信账，view({id}) 是读口）在 ui/ 里引用数都是 0，
    //   只有 ui/panel.js 的诊断节读过它们。于是「你听说了三件事、其中两件还信错了」
    //   与「你什么都不知道」在玩家眼里同形。
    //   为什么放在「存档」之后、「设置」之前：前十页读世界 / 读自己 / 动手 / 看决策队列 / 管退路，
    //   本页读**自己脑子里的世界**（知道什么、以为什么），仍在「读」这一侧，再往后才是配置。
    //   ⚠ 加页签必须同批改 README 的「界面」节与 enums.tab（闭合集合，漏了会被归一回 'now' 且零报错）。
    { id: 'know', label: '所知' },
    // v2.631.0（R316）：第十二个页签「世间」—— 一页装十三块
    //   （集市 / 夜巡 / 火情 / 中间人 / 问卦 / 街坊契 / 盐引 / 身份册 / 善后 / 忌讳 / 公议 / 惯例 / 作息）。
    //   为什么放在「所知」之后：前十页读世界/自己/动手/看队列/管退路，「所知」读脑子里世界，
    //   本页读**城里正在发生的事**（同一侧：都是「看一眼」，不是「动一下」），再往后才是配置。
    //   ⚠ 加页签必须同批改 README 的「界面」节与 enums.tab（闭合集合，漏了会被归一回 'now' 且零报错）。
    // v2.632.0（R317）：第十三个页签「运转」—— 一页装十二块（时辰 / 门径 / 牵线 / 章回 /
    //   事实 / 分支 / 设置索引 / 存档曲线 / 纪元 / 循环 / 预设 / 成本）。
    //   为什么仍在「设置」之前：它读的是「这城靠什么在转」，与「世间」同一侧（看一眼），
    //   而「设置」是**动一下**的那一侧 —— 看一眼的都在前，能动世界的都在后。
    //   ⚠ 加页签必须同批改 README 的「界面」节与 enums.tab（闭合集合，漏了会被归一回 'now' 且零报错）。
    { id: 'world', label: '世间' },
    { id: 'works', label: '运转' },
    // v2.644.0（R318）：第十四个页签「世道」—— 一页六块（人口与劳力 / 公产与共管 / 手艺与凭证 /
    //   互助与共担 / 一身两役 / 章程与交接）。仍是「看一眼」那一侧，故仍在「设置」之前。
    { id: 'civic', label: '世道' },
    { id: 'ledger', label: '底账' },
    // v2.644.0（R320）：第十五个页签「余绪」—— 一页八块（伏笔 / 线头 / 能不能收 / 静默 / 打断 / 退场 / 前世 / 身后）。
    //   仍是「看一眼」那一侧，故仍在「设置」之前。
    { id: 'aftermath', label: '余绪' },
    // v2.644.0（R321）：第十六个页签「文面」—— 一页八块（思考段 / 范围标签 / 前置筛选 / 观察切片 /
    //   独角戏 / 篇幅策略 / 遮蔽层 / 注入增量）。仍是「看一眼」那一侧，故仍在「设置」之前。
    { id: 'surface', label: '文面' },
    // v2.644.0（R322）：第十七个页签「场面」—— 一页八块（礼数 / 称呼 / 习惯小动作 /
    //   隔墙听到的 / 座次 / 身后名声 / 派系记事 / 潜台词）。仍是「看一眼」那一侧，故仍在「设置」之前。
    { id: 'bearing', label: '场面' },
    // v2.644.0（R323）：第十八个页签「内务」—— 一页八块（深度清扫 / 旧消息收纳 / 社群便签 /
    //   选项板 / 折叠时机 / 延迟令牌 / 梦的标记 / 临时条目）。仍是「看一眼」那一侧，故仍在「设置」之前。
    { id: 'housekeep', label: '内务' },
    // v2.644.0（R324）：第二十个页签「来路」—— 一页八块（年岁 / 遗誓 / 自传顿悟 / 旧物 /
    //   故事弧 / 时代思潮 / 研究收束 / 叙事推演）。时间沉下来的东西，仍在「设置」之前。
    { id: 'origin', label: '来路' },
    // v2.644.0（R325）：第二十一个页签「把关」—— 一页八块（推进幂等 / 身份核实 / 来源对账 /
    //   计划名册 / 故障上下文 / 令牌预算 / 场面预算 / 跟进闸）。过不过得去，仍在「设置」之前。
    { id: 'gatekeep', label: '把关' },
    // v2.644.0（R326）：第二十二个页签「读感」—— 读者侧八块（注意力 / 读岔 / 召回提示 /
    //   奖励延迟 / 线头可见度 / 行话欠账 / 导演日志 / 旧档收纳）。
    { id: 'readfeel', label: '读感' },
    // v2.644.0（R327）：第二十三个页签「推演」—— 假如 / 排练 / 接管与让位 / 观察投影 /
    //   成败定级 / 世界边界 / 抽签 / 主动拉取。
    { id: 'rehearse', label: '推演' },
    // v2.644.0（R328）：第二十四个页签「铺陈」—— 场外排队 / 支线发芽 / 母题 / 节拍遮罩 /
    //   节奏疲劳 / 场面叙述 / 世界简报 / 节奏。故事是怎么被铺开的，仍在「设置」之前。
    { id: 'stitch', label: '铺陈' },
    { id: 'settings', label: '设置' }
  ];
  /**
   * v2.652.0（R247 · 玩家面瘦身）：**玩家默认只看这 10 页**。
   *
   * ── 它治什么（这不是审美偏好，是一次实测的回归）───────────────
   *   V36/V37/V38 三个批次每一批都往手札底部加页签：R316 世间 / R317 运转 / R318 世道 /
   *   R319 底账 / R320 余绪 / R321 文面 / R322 场面 / R323 内务 / R324 来路 / R325 把关 /
   *   R326 读感 / R327 推演 / R328 铺陈 —— 十三批各加一页，每批都「只加一个」，
   *   于是没有人察觉到总数。现场读数：**24 个页签挤在 5 列网格里 = 5 行**，
   *   单格宽 20%、字号 11px。真机截图里「此刻/远方/人物/线索/我的」与
   *   「身家/行动/待办/存档/所知」两行还能读，往下三行（世间…铺陈）已经是
   *   「一排字小得点不准」—— 而它们的**内容全是引擎体检读数**
   *   （「时辰信谁」「从哪道门进」「设置面收没收干净（520 条）」），
   *   玩家看不懂，也不需要看懂。
   *
   * ── 口径（三条，都不能省）─────────────────────────────
   *   ① **TABS 表一个字不改**。有 19 把专锁按「id + label 两字段对象字面量」逐字逐序
   *      比对 TABS（player-*-v26xx 的 A3 / A10 / A11）、README 的页名行也要逐字同源。
   *      动表 = 当场打断 19 把锁与 README 三处同源；动**可见性**则不触碰任何判据。
   *      「表是全集、可见性是视图」—— 这与 panel.js 的 PAGE_CAT 是同一个分层。
   *   ② **被收起的页不是删了**。开发者模式打开后，底部导航下方出现「更多页（开发者）」
   *      折叠区，16 个页签原样在里面，`data-tab` 不变、`go(id)` 照旧可切 —— 
   *      凡是对这些页做过验收的人，验收路径一点没变。
   *   ③ **当前页被收起时回落到此刻**。旧偏好存在磁盘上（settingsBus），
   *      若停在被收起的页（比如升级前停在「铺陈」），开手札必须落到一个可见页，
   *      否则是「底部没有任何一个高亮、正文却是那一页」的鬼状态。
   *
   * ── 为什么是这 10 个 ──────────────────────────────────
   *   判据只有一条：**这一页读的是「我」还是「引擎」**。
   *   此刻（现在几点、刚发生什么）/ 远方（口信、镜头外记事）/ 人物（谁记得我）/ 线索（未收的伏笔）/
   * 我的（我自己记的）/ 身家（手头与欠账）/ 行动（现在能做什么）/ 待办（谁在等我）/ 所知（我知道什么）/
   *   设置 —— 十个全部答「我」的问题，且正好铺满 5 列 × 2 行。
   *   被收起的 14 页答的都是「引擎跑得怎么样」，那是开发者的问题。
   */
  const PLAYER_TABS = ['now', 'away', 'people', 'threads', 'mine', 'assets', 'act', 'todo', 'know', 'settings'];
  /**
   * 主栅格的页签：**两个档都是这十页**。
   *
   * 为什么不写成「开发者档就全画出来」：那会让被收起的 14 页同时出现在主栅格与折叠区
   * （真踩过：开发者档渲染出 38 个按钮 = 24 + 14 重复）。分层要正交 ——
   * 主栅格答「日常十页在哪」（位置不随开关跳），折叠区答「其余十四页在不在」。
   */
  function visibleTabs() {
    return TABS.filter(function (t) { return PLAYER_TABS.indexOf(t.id) >= 0; });
  }
  /**
   * 体检面收掉的页（仅开发者模式列出；玩家档恒空）。
   *
   * ⚠ 这些**不再是页签**：它们是 14 条引擎体检读数，只需要「一页看完」，
   *   不需要 14 个底部入口（那正是把杂乱从玩家面搬到开发者面 —— 搬运不是整理）。
   *   渲染见 build() 里的 `<details class="wj-more-tabs">`：一个入口，内部逐块排开。
   */
  function hiddenTabs() {
    if (!devMode()) return [];
    return TABS.filter(function (t) { return PLAYER_TABS.indexOf(t.id) < 0; });
  }
  // ── 偏好与「已读刻度」：走 settingsBus 登记（**不裸调 localStorage**）──
  //   原稿直接 localStorage.getItem/setItem，回归实测两处红都打在这上面：
  //     ① 「（负向）没有新增旁路写文件」—— ui/journal.js 出现在旁路写点清单里；
  //     ② G16「每处裸读点附近都有读侧归因」—— 裸读没有 reportReadFail 投递。
  //   本仓的裁决不是加白名单，而是走登记：那条路径内含写后读回校验、失败分桶、结构指纹
  //   与迁移引擎；绕开它，用户「合上手札」在诊断里就变成「没有发生过」。
  const journalReg = {
    key: KEY,
    def: { tab: 'now', tone: 'paper', size: 'm', seen: null },
    module: 'ui',
    // 三个枚举都是闭合集合：旧版本删掉某档后磁盘里会留一个永远切不过去的值，
    //   表现为「点了没反应」且零报错（与 ui/theme-switch.js 的 theme 同款理由）。
    enums: {
      // v2.625.0（R310 补正）：assets 必须同批进枚举 —— 三个枚举都是**闭合集合**，
      //   页签加了而这里没加，settingsBus.normalize 会把 'assets' 归一回缺省 'now'，
      //   表现为「点身家 → 重开手札又回到此刻」且零报错。这正是本文件头注释里
      //   警告过的同款病（旧版本删掉某档后磁盘留一个永远切不过去的值）。
      //   首版漏了这一处，专锁也没咬到 —— 现已补判据（A11）。
      // v2.627.0（R312）：'todo' 必须同批进枚举 —— 闭合集合，页签加了这里没加，
      //   settingsBus.normalize 会把 'todo' 归一回缺省 'now'，表现为「点待办 →
      //   重开手札又回到此刻」且零报错（R310 漏过一次，专锁 A11 已钉）。
      // v2.628.0（R313）：'saves' 必须同批进枚举（闭合集合，漏了会被归一回缺省 'now' 且零报错）。
      // v2.629.0（R314）：'know' 同理（R310 漏过一次，专锁已钉）。
      tab: ['now', 'away', 'people', 'threads', 'mine', 'assets', 'act', 'todo', 'saves', 'know', 'world', 'works', 'civic', 'ledger', 'aftermath', 'surface', 'bearing', 'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'],
      tone: ['paper'],
      size: ['s', 'm', 'l']
    }
  };
  // 幂等登记（filter+concat）：重复登记在 settingsBus.selfCheck() 里是 error 级阻断项。
  WA.__settingsRegs = (WA.__settingsRegs || []).filter(function (r) {
    return !r || r.key !== KEY;
  }).concat([journalReg]);
  const pref = Object.assign({}, journalReg.def);
  try {
    if (WA.settingsBus && typeof WA.settingsBus.read === 'function') {
      const v = WA.settingsBus.read(journalReg);
      if (v && typeof v === 'object') Object.assign(pref, v);
    }
  } catch (e) {}
  if (!TABS.some(x => x.id === pref.tab)) pref.tab = 'now';
  pref.tone = journalReg.def.tone; // 旧版也会保存默认墨色，只替换底色。
  if (['s', 'm', 'l'].indexOf(pref.size) < 0) pref.size = 'm';
  function save() {
    try {
      if (WA.settingsBus && typeof WA.settingsBus.saveOrThrow === 'function') {
        const r = WA.settingsBus.saveOrThrow(journalReg, pref);
        if (r && r.ok === false && WA.log) WA.log('warn', 'ui.journal: 手札偏好未落盘（' + (r.reason || '?') + '，本次会话内仍生效）', null);
        return r || { ok: false };
      }
      if (WA.log) WA.log('warn', 'ui.journal: 手札偏好未落盘——设置总线未装载（本次会话内仍生效）', null);
    } catch (e) {
      if (WA.log) WA.log('warn', 'ui.journal: 手札偏好写盘异常', e);
    }
    return { ok: false };
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const arr = v => Array.isArray(v) ? v : [];
  const obj = v => (v && typeof v === 'object') ? v : {};
  const txt = (x, keys) => x == null ? '' : (typeof x !== 'object' ? String(x) : String(keys.map(k => x[k]).find(Boolean) || ''));
  function state() { try { return (WA.store && WA.store.get && WA.store.get()) || {}; } catch (e) { return {}; } }
  function devMode() { try { return !!(WA.ui && WA.ui.devMode && WA.ui.devMode()); } catch (e) { return false; } }

  const arrivedNow = c => c.verdict === 'arrived' && (c.verdictRound == null || (Number.isFinite(c.verdictRound) && c.verdictRound <= (WA.evolution?.roundOf?.() ?? 0)));
  const playerMail = c => c && c.kind === 'letter' && (c.from === '你' || (c.to === '你' && arrivedNow(c)));
  const canReply = c => c.to === '你' && arrivedNow(c) && Number.isFinite(c.verdictRound) && !c.replyId && !c.repliedAt && !c.replyText && WA.letterPost?.getSettings?.()?.enabled;
  function visible(s) {
    const rows = arr(s.chronicle);
    return {
      chron: rows.filter(c => c && c.kind !== 'letter').slice(-12).reverse(),
      mail: rows.filter(playerMail).slice(-12).reverse(),
      facts: arr(s.worldFacts).filter(Boolean).slice(-5).reverse(),
      rum: arr(s.rumors).concat(arr(obj(s.evolution).winds)).filter(w => txt(w, ['text','content','summary','title'])).slice(-6).reverse(),
      fs: arr(obj(s.memory).foreshadows).filter(f => f && f.status !== 'dropped' && f.status !== 'recycled').slice().reverse()
    };
  }
  function token(k, x) {
    const fields = k === 'mail' ? [x.id,x.from,x.to,x.content,x.verdict,x.verdict === 'arrived' && x.replyText] : k === 'chron' ? [x.id,x.kind,x.title,x.summary] : k === 'facts' ? [x.id,x.key,x.value] : k === 'fs' ? [x.id,x.status,x.content] : [x.id,txt(x,['text','content','summary','title'])];
    // Keep text out of global reading preferences, including player correspondence.
    const str = JSON.stringify(fields); let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  }
  const chatKey = () => WA.store?.chatId?.();
  const cursors = () => arr(pref.seen?.chats);
  function remember(s) {
    const chat = chatKey(); if (!chat || chat === 'wa_default') return;
    const rows = visible(s), keys = {};
    for (const k of Object.keys(rows)) keys[k] = rows[k].map(x => token(k,x));
    pref.seen = { chats: cursors().filter(c => c.chat !== chat).slice(-15).concat({chat,keys}) }; save();
  }
  function baseline() { if (!cursors().some(c => c.chat === chatKey())) remember(state()); }
  function unread(s) {
    const prev = cursors().find(c => c.chat === chatKey())?.keys, rows = visible(s);
    const u = { any: 0, fresh: {} };
    for (const k of Object.keys(rows)) {
      const old = new Map(); for (const id of arr(prev?.[k])) old.set(id,(old.get(id)||0)+1);
      const flags = rows[k].map(x => { const id=token(k,x), n=old.get(id)||0; if(n) old.set(id,n-1); return !!prev && !n; });
      u.fresh[k] = flags; u[k] = flags.filter(Boolean).length; u.any += u[k];
    }
    return u;
  }
  let openUnread = unread({});

  // ── 视觉零件 ──
  const IC = {
    now: '<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="8"/>',
    away: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4a12 12 0 0 1 0 16M12 4a12 12 0 0 0 0 16"/>',
    people: '<circle cx="9" cy="9" r="3"/><path d="M3 19c0-3 3-5 6-5s6 2 6 5"/><path d="M16 6a3 3 0 0 1 0 6M21 19c0-2-1.5-4-4-4.7"/>',
    threads: '<path d="M6 4h9l3 3v13H6z"/><path d="M9 10h6M9 14h6M9 18h3"/>',
    // v2.624.0（MY-1）：「我的」—— 合着的簿子压着一支笔（读的是自己记下的东西）。
    mine: '<path d="M5 5h9a2 2 0 0 1 2 2v12H7a2 2 0 0 1-2-2z"/><path d="M16 9h3v12H9"/><path d="M8 9h5M8 13h5"/>',
    // v2.626.0（R311）：「行动」—— 一只伸出去的手（指尖 + 指节 + 腕）。读的是「能做到什么」。
    act: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12"/><path d="M11 12V5.5a1.5 1.5 0 0 1 3 0V12"/><path d="M14 12V7.5a1.5 1.5 0 0 1 3 0V13"/><path d="M17 13v-1.5a1.5 1.5 0 0 1 3 0V16a5 5 0 0 1-5 5h-2a6 6 0 0 1-4.6-2.2L5 14.5a1.6 1.6 0 0 1 2.4-2.1L9 14"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    // v2.625.0（EA-1）：「身家」—— 一只钱袋（扎口 + 袋身 + 袋底弧线）。读的是手头/欠账/当票/成色。
    assets: '<path d="M9 3h6l-1 3h-4z"/><path d="M8 6h8l4 8c.8 1.6-.2 4-2 4.6H6c-1.8-.6-2.8-3-2-4.6z"/><path d="M9.5 13.5c1.8 1.2 3.2 1.2 5 0"/>',
    // v2.627.0（R312）：「待办」—— 三行清单 + 三个勾。读的是「世界在等你什么」。
    todo: '<path d="M9 5h11M9 12h11M9 19h11"/><path d="M4.4 5l1.2 1.2L8 3.9"/><path d="M4.4 12l1.2 1.2L8 10.9"/><path d="M4.4 19l1.2 1.2L8 17.9"/>',
    // v2.628.0（R313）：「存档」—— 一只带盖的匣子 + 里面的横条（归档 / 取回）。
    saves: '<path d="M4 8h16v11H4z"/><path d="M3 5h18v3H3z"/><path d="M9 12h6"/>',
    // v2.629.0（R314）：「所知」—— 一只睁开的眼 + 下方一条虚线（看见的 / 以为看见的）。
    know: '<path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12S18 17.5 12 17.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/><path d="M8 20h8" stroke-dasharray="2 2"/>',
    world: '<path d="M3 21h18"/><path d="M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/>',
    // v2.632.0（R317）：「运转」—— 内外两圈 + 四个齿，表示「城里在转」。
    works: '<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="8.2"/><path d="M12 3.8v2M12 18.2v2M3.8 12h2M18.2 12h2"/>',
    // v2.644.0（R318）：「世道」—— 三层横线（街 / 屋 / 人）加一条竖脊，表示「人怎么过日子」。
    civic: '<path d="M3 7h18"/><path d="M3 12h18"/><path d="M3 17h18"/><path d="M8 7v10M16 7v10"/>',
    ledger: '<path d="M4 4h16v16H4z"/><path d="M8 9h8M8 13h8M8 17h5"/>',
    // v2.644.0（R320）：「余绪」—— 一个圈加一道虚线尾，表示「故事收了之后还在往外浪」。
    aftermath: '<path d="M6 9a6 6 0 1 1 12 0c0 4-3 5-3 8H9c0-3-3-4-3-8z"/><path d="M10 20h4"/>',
    // v2.644.0（R321）：「文面」—— 一组平行线（文面被剔 / 被解 / 被遮）。
    surface: '<path d="M4 6h16M4 12h10M4 18h16"/>',
    // v2.644.0（R322）：「场面」—— 一群人围着一个圆桌（坐次与体面）。
    bearing: '<path d="M12 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    // v2.644.0（R323）：「内务」—— 扫帚（清扫与收纳）。
    housekeep: '<path d="M4 20l6-6"/><path d="M10 14l4-8 6 3-4 8z"/>',
    // v2.644.0（R324）：「来路」—— 一条回望的弧线加一个点（时间沉下来的东西）。
    origin: '<path d="M4 18a14 14 0 0 1 16-12"/><circle cx="5" cy="19" r="1.6"/>',
    // v2.644.0（R325）：「把关」—— 一道门框带一道横栅。
    gatekeep: '<path d="M5 3v18M19 3v18M5 9h14M5 15h14"/>',
    // v2.644.0（R326）：「读感」—— 一只眼睛。
    readfeel: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    // v2.644.0（R327）：「推演」—— 两个重叠的分叉箭头。
    rehearse: '<path d="M4 18L18 6"/><path d="M4 6l14 12"/>',
    // v2.644.0（R328）：「铺陈」—— 三道平行的铺线。
    stitch: '<path d="M3 7h18M3 12h18M3 17h18"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    quill: '<path d="M4 20l7-7"/><path d="M20 4c-6 0-11 5-12 11l1 1c6-1 11-6 11-12z"/>'
  };
  const icon = (k, n) => '<svg viewBox="0 0 24 24" width="' + (n || 18) + '" height="' + (n || 18) + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[k] + '</svg>';
  // v2.649.0（OPV37-18）：空态**自带**这一页的引导句 —— 接在 `empty()` 里一处生效，
  //   二十四页只要走 empty 就都带上（散在 24 处各写一遍，漏一页没人发现）。
  //   搜索结果页不补：搜索空结果是「没搜到」，不是「这一页还没东西」。
  const empty = t => '<div class="wj-empty">' + esc(t) + '</div>'
    + (allHit ? '' : emptyGuide(pref.tab));
  const NEW = '<i class="wj-new">新</i>';
  const sec = (title, inner, extra) => '<section class="wj-sec"><h3>' + esc(title) + (extra || '') + '</h3>' + inner + '</section>';
  const cite = t => t ? '<button class="wj-cite" data-cite="' + esc(t) + '" aria-label="带进对话" title="带进对话">' + icon('quill', 14) + '</button>' : '';
  const isNew = (k, i) => !!openUnread.fresh[k]?.[i];

  // ── 五页 ──
  function recentMail(s) {
    const rows = arr(s.chronicle);
    for (let i = rows.length - 1; i >= 0; i--) {
      const c = rows[i];
      if (!playerMail(c)) continue;
      const who = c.from === '你' ? '给' + c.to : '来自' + c.from;
      return '<button type="button" class="wj-digest" data-tab="away"><b>最近一封口信 · ' + esc(who) + '</b><span>'
        + esc(String(c.content || '').slice(0, 48)) + '</span><em>翻看口信 →</em></button>';
    }
    return '';
  }
  function appointmentTravel(s, pos, destination) {
    if (pos?.inTransit || !pos?.arrived || !pos.place) return '当前位置未确定，暂不能估算';
    const iso = s.clock?.iso;
    const at = typeof iso === 'string' && /T.*(?:Z|[+-]\d\d:\d\d)$/i.test(iso) ? Date.parse(iso) : NaN;
    const route = pos.place === destination ? {ok:true,factored:0} : WA.world?.transit?.('person',pos.place,destination);
    if (!route?.ok || !Number.isFinite(route.factored)) return '暂无可用路线';
    const travel = route.factored ? '路上约 ' + route.factored + ' 分钟' : '已在约定地点';
    const win = WA.world?.useWindowOf?.(destination,'meeting');
    if (!win?.ok || !win.close) return travel + ' · 未登记开放时窗';
    if (!Number.isFinite(at)) return travel + ' · 剧情时间未确定';
    const arrival = at + route.factored * 60000;
    const fit = WA.world?.canBeAt?.('你',destination,arrival,0,'meeting');
    if (fit?.ok) return travel + ' · 可在开放时段抵达';
    if (fit?.reason === 'closed') return travel + (arrival < win.open ? ' · 抵达时尚未开放' : ' · 抵达时已经关闭');
    return travel + (fit?.reason === 'scheduled-elsewhere' ? ' · 抵达时另有日程' : ' · 暂不能确认');
  }
  // 玩家自己的待赴约：已捎过话就只报状态，否则给一个只寄信、不结算约定的入口。
  function excuseControl(s, x, chat) {
    if (!x.id || !WA.letterPost?.getSettings?.()?.enabled || typeof WA.appointment?.excuse !== 'function') return '';
    const sent = arr(s.chronicle).find(c => c && c.kind === 'letter' && c.about === x.id && c.from === '你');
    if (sent) return '<div class="wj-row"><div class="wj-row-main"><span>已托人捎话：' + esc(sent.content) + '（' + (sent.verdict ? '已有送达结果' : '在途') + '）</span></div></div>';
    return '<details><summary>托人捎话说来不了</summary><label>口信 <textarea maxlength="140" rows="2"></textarea></label><button type="button" class="wj-btn wj-btn-sm" data-wj="excuse-appointment" data-chat="' + esc(chat) + '" data-appointment="' + esc(x.id) + '">寄出口信</button></details>';
  }
  function playerAgenda(s, pos) {
    const chat = chatKey();
    if (!chat || chat === 'wa_default') return '';
    const row = (title, detail) => '<div class="wj-row"><div class="wj-row-main"><b>' + esc(title) + '</b><span>' + esc(detail) + '</span></div></div>';
    const appointments = Object.values(obj(s.actors)).flatMap(a => arr(a?.appointments)).filter(x => x?.result === '未到' && x.place && (x.who === '你' || x.withWhom === '你')).sort((a,b) => a.from-b.from);
    const contracts = arr(s.commission?.contracts).filter(c => c?.status === 'active' && ((c.agent === '你' && c.agentKind === 'person') || (c.principal === '你' && c.principalKind === 'person')));
    const losses = arr(s.lostFound?.rows).filter(r => r?.who === '你');
    const lossList = losses.length ? sec('我的失物', losses.map(r => row(r.what, (r.where ? r.where + ' · ' : '') + (r.status === 'claimed' ? '已领回' : r.status === 'found' && r.disposition === 'surrender' ? '已上交，可认领' : '暂无招领消息'))).join('')) : '';
    return lossList + (appointments.length ? sec('我的约定',appointments.map(x => row((x.who === '你' ? x.withWhom : x.who) + ' · ' + x.place, '第 ' + x.from + ' 至 ' + x.to + ' 轮 · ' + appointmentTravel(s,pos,x.place)) + excuseControl(s, x, chat)).join('')) : '')
      + (contracts.length ? sec('我的委托',contracts.map(c => row(c.title, (c.agent === '你' && c.agentKind === 'person' ? '委托方：' + c.principal : '受托方：' + c.agent) + ' · ' + (arr(c.stages)[c.currentStage]?.label || '进行中'))).join('')) : '');
  }
  function pageNow(s) {
    const clock = obj(s.clock), bg = txt(s.background, ['text']);
    const pos=WA.world?.where?.('你'), place=pos?.place||(pos?.inTransit ? pos.from : null), zone=place && WA.world?.zoneOf?.(place);
    const local=zone && WA.calendar?.localTime?.(clock.iso,zone);
    const facts = visible(s).facts;
    const trip = arr(s.world?.journeys).filter(j => j?.person === '你').slice(-1)[0];
    let travel = '';
    if (pos?.inTransit) travel = pos.from + ' → ' + pos.to + ' · 在途' + (Number.isFinite(pos.left) ? ' · 还需 ' + pos.left + ' 分钟' : '');
    else if (pos?.reason === 'halted') travel = pos.from + ' → ' + pos.to + ' · 行程中止，当前位置未知';
    else if (trip?.status === 'arrived') travel = trip.from + ' → ' + trip.to + ' · 已到达' + (Number.isFinite(trip.total) ? ' · 耗时 ' + trip.total + ' 分钟' : '');
    const receipt = travel ? sec('最近行程', '<p class="wj-prose">' + esc(travel) + '</p>') : '';
    const meeting = WA.socialEncounter?.buildBlock?.({heading:false});
    const currents = arr(s.currents).map(c => WA.atlas?.playerCurrent?.(c)).filter(Boolean).slice(0, 3);
    const nPeople = Object.keys(obj(s.people)).length;
    const mail = recentMail(s);
    const agenda = playerAgenda(s,pos);
    if (!receipt && !meeting && !openUnread.any && !mail && !clock.label && !bg && !facts.length && !currents.length && !nPeople && !agenda) return onboarding();
    const wx = arr(obj(s.weather).rows).slice(-1)[0];
    const u = openUnread;
    const target = u.chron || u.mail || u.rum ? 'away' : u.fs ? 'threads' : 'now';
    const digest = u.any ? '<button class="wj-digest" data-tab="' + target + '"><b>你不在时</b><span>'
      + [u.mail && (u.mail + ' 条口信动态'), u.chron && ('发生了 ' + u.chron + ' 件事'), u.rum && (u.rum + ' 条新风声'), u.facts && (u.facts + ' 条事实落定'), u.fs && ('埋下 ' + u.fs + ' 处伏笔')].filter(Boolean).join('，')
      + '</span><em>去看看 →</em></button>' : '';
    const hero = '<div class="wj-hero"><div class="wj-kicker">世界时间' + (clock.dayIndex ? ' · 第 ' + esc(clock.dayIndex) + ' 日' : '') + '</div>'
      + '<div class="wj-time">' + esc(local ? local.replace('T',' ')+' '+zone : clock.label || '尚未设定') + '</div>'
      + (wx ? '<div class="wj-weather">' + esc((wx.place ? wx.place + ' · ' : '') + (wx.kind || '')) + '</div>' : '')
      + '<div class="wj-busy" hidden>世界正在推演…</div></div>';
    const brew = currents.length
      ? currents.map(c => '<div class="wj-row"><div class="wj-row-main"><b>' + esc(c.title) + '</b><span>' + esc(c.text) + '</span></div>' + cite(c.title + '：' + c.text) + '</div>').join('')
      : empty('暂时风平浪静。');
    const factHtml = facts.length
      ? facts.map((f, i) => '<div class="wj-row"><div class="wj-row-main"><b>' + esc(f.key || '') + (isNew('facts', i) ? NEW : '') + '</b><span>' + esc(f.value || '') + '</span></div></div>').join('')
      : empty('还没有落定的世界事实——聊几轮之后，这里会逐渐写满。');
    return hero + receipt + agenda + (meeting ? sec('亲历偶遇', '<p class="wj-prose">' + esc(meeting) + '</p>') : '') + mail + digest + (bg ? sec('世界背景', '<details class="wj-more"><summary><p class="wj-prose wj-clamp">' + esc(bg) + '</p><span>展开</span></summary><p class="wj-prose">' + esc(bg) + '</p></details>') : '')
      + sec('正在酝酿', brew) + sec('已经落定', factHtml);
  }
  function onboarding() {
    const step = (n, t, d, btn) => '<li><span class="wj-step">' + n + '</span><div><b>' + t + '</b><p>' + d + '</p>' + (btn || '') + '</div></li>';
    return '<div class="wj-hero"><div class="wj-kicker">一本空白的手札</div><div class="wj-time">世界还没开始转动</div></div>'
      + '<ol class="wj-steps">'
      + step(1, '接上一条 API 通道', '世界要靠一个模型来推演。接上任意一个就能开始。', '<button class="wj-btn wj-btn-sm" data-wj="open-connect">去配置</button>')
      + step(2, '照常聊几轮', '每轮回复后，世界会在后台结算镜头外的变化。', '')
      + step(3, '回来翻开手札', '人物、风声、伏笔会自己出现在这里。', '')
      + '</ol>';
  }

  function pageAway(s) {
    const u = openUnread;
    const {chron, mail: letters, rum: winds} = visible(s);
    const round = WA.evolution?.roundOf?.(s);
    const mail = letters.map((c, i) => {
      let status = '在途';
      if (c.verdict === 'arrived') status = '已送达';
      else if (c.verdict === 'lost') status = '遗失';
      else if (c.verdict === 'intercepted') status = '被截获';
      else if (c.verdict) status = '结果待核实';
      else if (Number.isFinite(c.arriveRound)) status = round >= c.arriveRound ? '已到可投递轮次，尚无送达回执' : '在途 · 最早第 ' + c.arriveRound + ' 轮可投递';
      const chat = WA.store?.chatId?.();
      const hand = chat && chat !== 'wa_default' && c.from === '你' && !c.verdict && round >= c.arriveRound && WA.letterPost?.getSettings?.()?.enabled && WA.appointment?.together?.('你', c.to)
        ? '<button type="button" class="wj-btn wj-btn-sm" data-wj="give-letter" data-chat="' + esc(chat) + '" data-letter="' + esc(c.id) + '">当面交给' + esc(c.to) + '</button>' : '';
      const draft = chat && chat !== 'wa_default' && c.id ? '<button type="button" class="wj-btn wj-btn-sm" data-wj="draft-letter" data-chat="' + esc(chat) + '" data-letter="' + esc(c.id) + '">' + icon('quill', 14) + ' 起草下一句</button>' : '';
      const reply = chat && chat !== 'wa_default' && c.id && canReply(c) ? '<details><summary>写回信</summary><label>回信正文 <textarea maxlength="140" rows="2"></textarea></label><button type="button" class="wj-btn wj-btn-sm" data-wj="reply-letter" data-chat="' + esc(chat) + '" data-letter="' + esc(c.id) + '">寄出回信</button></details>' : '';
      return '<div class="wj-row"><div class="wj-row-main"><b>' + esc(c.from) + ' → ' + esc(c.to) + ' · ' + status + (isNew('mail', i) ? NEW : '') + '</b><span>' + esc(c.content) + '</span>'
        + (c.verdict === 'arrived' && c.replyText ? '<span>回信：' + esc(c.replyText) + '</span>' : '') + hand + draft + reply + '</div></div>';
    }).join('');
    const ev = obj(s.evolution);
    const factions = arr(ev.factions).slice(0, 8);
    const log = chron.length
      ? '<ol class="wj-timeline">' + chron.map((c, i) => '<li class="' + (isNew('chron', i) ? 'is-new' : '') + '"><div class="wj-tl-head"><b>' + esc(c.title || c.kind || '记事') + (isNew('chron', i) ? NEW : '') + '</b>' + cite((c.title || '') + (c.summary ? '：' + c.summary : '')) + '</div>'
        + (c.summary ? '<div class="wj-tl-body">' + esc(c.summary) + '</div>' : '') + '</li>').join('') + '</ol>'
      : empty('你不在的地方，还没有发生值得记下的事。');
    const wind = winds.length
      ? winds.map((w, i) => { const t = txt(w, ['text', 'content', 'summary', 'title']); return '<div class="wj-quote' + (isNew('rum', i) ? ' is-new' : '') + '"><p>' + esc(t) + '</p>' + cite('听说' + t) + '</div>'; }).join('')
      : empty('街头巷尾还没有传开什么。');
    const TONE = { '鼎盛': 'up', '稳固': 'up', '倾轧': 'mid', '困顿': 'down', '衰落': 'down', '瓦解': 'down' };
    const fac = factions.length ? '<div class="wj-chips">' + factions.map(f => '<span class="wj-chip wj-t-' + (TONE[f.status] || 'mid') + '">' + esc(f.name || '?') + (f.status ? '<i>' + esc(f.status) + '</i>' : '') + '</span>').join('') + '</div>' : '';
    const gazette = WA.panelMapPage?.localGazette?.();
    return (mail ? sec('我的口信', mail) : '') + (gazette ? sec('地方图志', gazette) : '') + sec('镜头之外', log) + sec('风声', wind) + (fac ? sec('各方势力', fac) : '');
  }

  function bond(p) {
    const rel = arr(obj(p.profile).relations);
    const player = WA.compat?.context?.()?.name1;
    const r = rel.find(x => x && (x.target === player && player || /^(?:user|player|玩家|主角|你|\{\{user\}\})$/i.test(String(x.target || '').trim())));
    if (!r) return '';
    const bar = (label, v) => { if ((typeof v !== 'number' && !(typeof v === 'string' && v.trim())) || !Number.isFinite(Number(v))) return ''; const n = Math.max(0, Math.min(100, Number(v))); return '<div class="wj-meter"><span>' + label + '</span><i><b style="width:' + n + '%"></b></i></div>'; };
    return '<div class="wj-meters">' + bar('亲近', r.intimacy) + bar('信任', r.trust) + (Number(r.hostility) > 20 ? bar('敌意', r.hostility).replace('wj-meter"', 'wj-meter wj-meter-hot"') : '') + '</div>';
  }
  function pagePeople(s) {
    const people = obj(s.people);
    const keys = new Map(Object.entries(people).map(([k, p]) => [p, k]));
    const ppl = Object.values(people).filter(Boolean);
    if (!ppl.length) return sec('人物', empty('还没有登记的人物。角色在正文里出场后，会自动出现在这里。'));
    ppl.sort((a, b) => (b.lastSeenAt || b.updatedAt || 0) - (a.lastSeenAt || a.updatedAt || 0));
    const here = [], away = [], gone = [], positions = new Map();
    const tracked = WA.world?.getSettings?.()?.enabled;
    const me = tracked && WA.world.where('你');
    ppl.forEach(p => {
      const pos = tracked && WA.world.where(p.name || p.id);
      positions.set(p, pos);
      const colocated = me?.arrived && pos?.arrived && me.place && me.place === pos.place;
      (colocated ? here : pos?.arrived || pos?.inTransit ? away : gone).push(p);
    });
    const card = p => {
      const name = p.name || p.id || '无名';
      const known = Object.keys(obj(p.knowledge)).length;
      const pos = positions.get(p);
      const meta = [pos?.inTransit ? '正前往' + pos.to : pos?.place ? '在 ' + pos.place : '位置未确认', p.action].filter(Boolean).join(' · ');
      return '<details class="wj-card"><summary><span class="wj-avatar">' + esc(String(name).slice(0, 1)) + '</span>'
        + '<span class="wj-card-main"><b>' + esc(name) + '</b><span class="wj-sub">' + esc(meta || '行踪未知') + '</span></span><span class="wj-chev"></span></summary>'
        + '<div class="wj-card-body">' + bond(p) + (p.name && WA.panelPeoplePage?.contactForm?.(keys.get(p), p.name) || '')
        + (p.intent ? '<div class="wj-kv"><span>打算</span><p>' + esc(txt(p.intent, ['text', 'summary'])) + '</p></div>' : '')
        + (p.innerVoice ? '<div class="wj-kv"><span>心声</span><p class="wj-italic">' + esc(txt(p.innerVoice, ['text'])) + '</p></div>' : '')
        + '<div class="wj-kv"><span>所知</span><p>' + (known ? '知道 ' + known + ' 件事——不会知道更多' : '对局势所知甚少') + '</p></div>'
        + '</div></details>';
    };
    const group = (t, list) => list.length ? sec(t, list.map(card).join(''), '<em>' + list.length + '</em>') : '';
    return '<input class="wj-search" type="search" placeholder="找人…" aria-label="搜索人物" data-wj="find"/>'
      + '<div id="wj-people">' + group('就在身边', here) + group('已有行踪', away) + group('位置未确认', gone) + '</div>';
  }

  function pageThreads(s) {
    const u = openUnread;
    const fs = visible(s).fs.map((f,i) => ({f,i}));
    const LBL = { waiting: '埋下', developing: '发展中', triggered: '已触发' };
    const direct = arr(s.directEvents).filter(e => e && e.status === 'active');
    const evs = arr(obj(s.evolution).events).slice(-6).reverse();
    let ch = null; try { ch = WA.chapters && WA.chapters.current && WA.chapters.current(); } catch (e) {}
    const chHtml = ch ? '<div class="wj-hero wj-hero-sm"><div class="wj-kicker">当前章节</div><div class="wj-title">' + esc(ch.title || ch.name || '未命名章节') + '</div></div>' : '';
    const order = { triggered: 0, developing: 1, waiting: 2 };
    fs.sort((a, b) => (order[a.f.status] ?? 3) - (order[b.f.status] ?? 3));
    const fsHtml = fs.length
      ? fs.map(x => '<div class="wj-row"><span class="wj-tag wj-tag-' + esc(x.f.status) + '">' + esc(LBL[x.f.status] || x.f.status) + '</span><div class="wj-row-main"><span>' + esc(x.f.content || '') + (isNew('fs', x.i) ? NEW : '') + '</span></div>' + cite('（伏笔）' + (x.f.content || '')) + '</div>').join('')
      : empty('没有悬而未决的伏笔。');
    const evHtml = direct.length + evs.length
      ? direct.map(e => '<div class="wj-row wj-row-hot"><div class="wj-row-main"><b>' + esc(e.title || e.name || '突发事件') + '</b><span>正在发生</span></div></div>').join('')
        + evs.map(e => '<div class="wj-row"><div class="wj-row-main"><b>' + esc(e.title || e.name || '事件') + '</b><span>' + esc(e.stage || e.status || '') + '</span></div></div>').join('')
      : empty('目前没有进行中的事件。');
    return chHtml + sec('事件', evHtml) + sec('未收的伏笔', fsHtml, fs.length ? '<em>' + fs.length + ' 处待收</em>' : '')
      // v2.654.0（V40 OPV40-01）：线总览段。**本页此前只列事件与伏笔** —— 悬案、市井怪谈、
      //   支线萌芽、暗流四本账各在别人手里，玩家读不出「我到底挂着几条线」。
      //   段体在 ui/pages/player-thread-page.js（零业务逻辑 / 零写 / 零控件），排版原语由本层注入
      //   （转义单一真源）。JCTX 定义在本函数**之后**（const 的 TDZ），故这里内联同一组原语，
      //   不提前引用 JCTX —— 否则本页首帧就 ReferenceError。
      + (WA.playerThreadPage && typeof WA.playerThreadPage.page === 'function'
        ? WA.playerThreadPage.page(s, { esc: esc, sec: sec, empty: empty })
        : '<div class="wj-hint">线总览缺席（「线索」这一页没装载）'
          + ' —— 上面三块仍可读，这一块读不到</div>');
  }

  function pageSettings() {
    const seg = (key, opts) => '<div class="wj-seg" role="radiogroup">' + opts.map(o => '<button role="radio" aria-checked="' + (pref[key] === o[0]) + '" data-pref="' + key + ':' + o[0] + '">' + o[1] + '</button>').join('') + '</div>';
    const retryId = WA.backstage?.simHealth?.().retryId;
    const action = retryId ? '重试保存推演' : '让世界走一步';
    const hint = retryId ? '请先检查存储空间。只保存本次结果，不再请求模型。' : '平时每轮回复后会自动推演，这里可以手动补一次。';
    return sec('推演', '<button class="wj-btn wj-btn-primary" data-wj="simulate" data-retry="' + (retryId || '') + '">' + action + '</button><p class="wj-hint">' + hint + '</p><div class="wj-out" id="wj-out" role="status"></div>')
      + sec('阅读', '<div class="wj-field"><span>字号</span>' + seg('size', [['s', '小'], ['m', '中'], ['l', '大']]) + '</div>')
      + sec('连接与机制', '<button class="wj-btn" data-wj="open-connect">配置 API 通道<span>›</span></button><button class="wj-btn" data-wj="open-settings">机制开关与强度<span>›</span></button>')
      + sec('高级', '<label class="wj-switch"><input type="checkbox" data-wj="dev" ' + (devMode() ? 'checked' : '') + '/><span></span>开发者模式</label>' + (devMode() ? '<button type="button" class="wj-btn" data-wj="open-full">打开完整面板<span>›</span></button>' : ''));
  }
    // v2.624.0（MY-1）：手札「我的」页签。
  //   它自己不含任何业务逻辑：跨簿时间线与删除都走 `WA.playerLedger`
  //   （engines/player-ledger.js），本段只把 journal 的排版原语注入过去。
  //   注入而不是让它自己带一份 esc：转义在本仓有单一真源，第二份迟早会走样
  //   —— 而走样的表现是「多转义一次/少转义一次」，两种都不报错。
  const JCTX = { esc: esc, sec: sec, empty: empty };
  function pageMine(s) {
    // ⚠ 字面形态（不先 `const p = WA.journalLedgerPage`）：module-cycle-gate 的读面只认
    //   `WA.<ns>.<mem>` 字面，中间变量会让提供方被判成 static-only。
    if (!WA.journalLedgerPage || typeof WA.journalLedgerPage.page !== 'function') {
      return empty('玩家簿子暂时打不开，请稍后再试。');
    }
    return WA.journalLedgerPage.page(s, JCTX);
  }
  // v2.625.0（EA-1）：第 7 页「身家」。与 pageMine 同一契约：
  //   页面体在 ui/pages/player-assets-page.js，只拼 HTML、零宿主调用；
  //   排版原语（esc/sec/empty）由本层注入（转义单真源）。
  function pageAssets(s) {
    // ⚠ 字面形态：module-cycle-gate 的读面只认 `WA.<ns>.<mem>` 字面，
    //   中间变量会让提供方被判成 static-only。
    if (!WA.playerAssetsPage || typeof WA.playerAssetsPage.page !== 'function') {
      return empty('身家暂时打不开，请稍后再试。');
    }
    return WA.playerAssetsPage.page(s, JCTX);
  }
  // v2.626.0（R311）：第 8 页「行动」。与 pageAssets 同一契约：
  //   页面体在 ui/pages/player-action-page.js，只拼 HTML（只调 board 这个纯读口）；
  //   排版原语由本层注入。真正的写发生在下面 onClick 的 do-action 分支里 ——
  //   页面模块自己不写，接线层显式调 workbench（幂等键也在接线层生成）。
  function pageAct(s) {
    // ⚠ 字面形态：module-cycle-gate 的读面只认 `WA.<ns>.<mem>` 字面。
    if (!WA.playerActionPage || typeof WA.playerActionPage.page !== 'function') {
      return empty('行动暂时打不开，请稍后再试。');
    }
    return WA.playerActionPage.page(s, JCTX);
  }
  // v2.627.0（R312）：第 9 页「待办」。与 pageAssets / pageAct 同一契约：
  //   页面体在 ui/pages/player-todo-page.js，只拼 HTML（只调 unifiedPending.collect()
  //   这个纯读口），排版原语由本层注入。本页**零写控件** —— 七源的写口参数各不相同
  //   （选项 label / 阶段 / 金额 / 条款），压成一个「处理」按钮等于替玩家伪造决策，
  //   故本版只做「看见 + 指路」，写口留给各引擎自己的表单页。
  function pageTodo(s) {
    // ⚠ 字面形态：module-cycle-gate 的读面只认 `WA.<ns>.<mem>` 字面。
    if (!WA.playerTodoPage || typeof WA.playerTodoPage.page !== 'function') {
      return empty('待办暂时打不开，请稍后再试。');
    }
    return WA.playerTodoPage.page(s, JCTX);
  }
  // v2.628.0（R313）：第 10 页「存档」。与前三页同一契约：
  //   页面体在 ui/pages/player-saves-page.js，只调 stat() / list() 两个读口；
  //   排版原语由本层注入。三个写口（save / restore / remove）在下面 onClick 的
  //   save-now / restore-save / remove-save 分支里，后两个走页面导出的 gate() 两步确认。
  function pageSaves(s) {
    // ⚠ 字面形态：module-cycle-gate 的读面只认 `WA.<ns>.<mem>` 字面。
    if (!WA.playerSavesPage || typeof WA.playerSavesPage.page !== 'function') {
      return empty('存档暂时打不开，请稍后再试。');
    }
    return WA.playerSavesPage.page(s, JCTX);
  }
  // v2.629.0（R314）：手札「所知」页签。
    //   与前三页同规：本层不含业务逻辑，只把 journal 的排版原语注入给页面模块
    //   （esc/sec/empty 单一真源），并保留「缺席即报缺口」的降级行。
    //   ⚠ 字面形态 `WA.playerKnowPage.page(s, JCTX)`：module-cycle-gate 的读面只认字面。
  function pageKnow(s) {
    if (!WA.playerKnowPage || typeof WA.playerKnowPage.page !== 'function') {
      return empty('所知暂时打不开，请稍后再试。');
    }
    return WA.playerKnowPage.page(s, JCTX);
  }
  // v2.631.0（R316）：一页装十三块（集市/夜巡/火情/中间人/问卦/街坊契/盐引/身份册/善后/忌讳/公议/惯例/作息）。
  //   与「所知」同规：本层不含业务逻辑，只把排版原语（esc/sec/empty）注入给页面模块。
  //   ⚠ 字面形态 `WA.playerWorldPage.page(s, JCTX)`：module-cycle-gate 的读面只认字面。
  function pageWorld(s) {
    if (!WA.playerWorldPage || typeof WA.playerWorldPage.page !== 'function') {
      return empty('世间暂时打不开，请稍后再试。');
    }
    return WA.playerWorldPage.page(s, JCTX);
  }
  /** v2.632.0（R317）：手札「运转」页 —— 十二台引擎一条读口一块。字面形态（module-cycle 的读面只认字面）。 */
  function pageWorks(s) {
    if (!WA.playerWorksPage || typeof WA.playerWorksPage.page !== 'function') {
      return empty('运转暂时打不开，请稍后再试。');
    }
    return WA.playerWorksPage.page(s, JCTX);
  }
  /** v2.644.0（R318）：手札「世道」页 —— 六台社会层引擎的投影口。字面形态（只认字面）。 */
  function pageCivic(s) {
    if (!WA.playerCivicPage || typeof WA.playerCivicPage.page !== 'function') {
      return empty('世道暂时打不开，请稍后再试。');
    }
    return WA.playerCivicPage.page(s, JCTX);
  }
  /** v2.644.0（R319）：手札「底账」页 —— 八条宿主管道的 stat() 读口。字面形态（只认字面）。 */
  function pageLedger(s) {
    if (!WA.playerLedgerPage || typeof WA.playerLedgerPage.page !== 'function') {
      return empty('底账暂时打不开，请稍后再试。');
    }
    return WA.playerLedgerPage.page(s, JCTX);
  }
  /** v2.644.0（R320）：手扎「余绪」页 —— 八台叙事收束引擎的读口。字面形态（只认字面）。 */
  function pageAftermath(s) {
    if (!WA.playerAftermathPage || typeof WA.playerAftermathPage.page !== 'function') {
      return empty('余绪暂时打不开，请稍后再试。');
    }
    return WA.playerAftermathPage.page(s, JCTX);
  }
  /** v2.644.0（R321）：手札「文面」页 —— 八台文面流水线引擎的 stat() 读口。字面形态（只认字面）。 */
  function pageSurface(s) {
    if (!WA.playerSurfacePage || typeof WA.playerSurfacePage.page !== 'function') {
      return empty('文面暂时打不开，请稍后再试。');
    }
    return WA.playerSurfacePage.page(s, JCTX);
  }
  /** v2.644.0（R322）：手札「场面」页 —— 八台「别人怎么待你」引擎的 stat() 读口。字面形态（只认字面）。 */
  function pageBearing(s) {
    if (!WA.playerBearingPage || typeof WA.playerBearingPage.page !== 'function') {
      return empty('场面暂时打不开，请稍后再试。');
    }
    return WA.playerBearingPage.page(s, JCTX);
  }
  /** v2.644.0（R323）：手札「内务」页 —— 八台「房子里的卫生」引擎的 stat() 读口。字面形态（只认字面）。 */
  function pageHousekeep(s) {
    if (!WA.playerHousekeepPage || typeof WA.playerHousekeepPage.page !== 'function') {
      return empty('内务暂时打不开，请稍后再试。');
    }
    return WA.playerHousekeepPage.page(s, JCTX);
  }
  /** v2.644.0（R324）：手札「来路」页 —— 八台「时间沉下来的东西」引擎的 stat() 读口。字面形态（只认字面）。 */
  function pageOrigin(s) {
    if (!WA.playerOriginPage || typeof WA.playerOriginPage.page !== 'function') {
      return empty('来路暂时打不开，请稍后再试。');
    }
    return WA.playerOriginPage.page(s, JCTX);
  }
  /** v2.644.0（R325）：手札「把关」页 —— 八台「过不过得去」引擎的 stat() 读口。字面形态（只认字面）。 */
  function pageGatekeep(s) {
    if (!WA.playerGatekeepPage || typeof WA.playerGatekeepPage.page !== 'function') {
      return empty('把关暂时打不开，请稍后再试。');
    }
    return WA.playerGatekeepPage.page(s, JCTX);
  }
  /** v2.644.0（R326）：手札「读感」页 —— 八台读者侧引擎的读口。字面形态（只认字面）。 */
  function pageReadfeel(s) {
    if (!WA.playerReadfeelPage || typeof WA.playerReadfeelPage.page !== 'function') {
      return empty('读感暂时打不开，请稍后再试。');
    }
    return WA.playerReadfeelPage.page(s, JCTX);
  }
  /** v2.644.0（R327）：手札「推演」页 —— 八台推演/沙盘引擎的读口。字面形态（只认字面）。 */
  function pageRehearse(s) {
    if (!WA.playerRehearsePage || typeof WA.playerRehearsePage.page !== 'function') {
      return empty('推演暂时打不开，请稍后再试。');
    }
    return WA.playerRehearsePage.page(s, JCTX);
  }
  /** v2.644.0（R328）：手札「铺陈」页 —— 八台「怎么铺开」引擎的读口。字面形态（只认字面）。 */
  function pageStitch(s) {
    if (!WA.playerStitchPage || typeof WA.playerStitchPage.page !== 'function') {
      return empty('铺陈暂时打不开，请稍后再试。');
    }
    return WA.playerStitchPage.page(s, JCTX);
  }
  const PAGES = { now: pageNow, away: pageAway, people: pagePeople, threads: pageThreads, mine: pageMine, assets: pageAssets, act: pageAct, todo: pageTodo, saves: pageSaves, know: pageKnow, world: pageWorld, works: pageWorks, civic: pageCivic, ledger: pageLedger, aftermath: pageAftermath, surface: pageSurface, bearing: pageBearing, housekeep: pageHousekeep, origin: pageOrigin, gatekeep: pageGatekeep, readfeel: pageReadfeel, rehearse: pageRehearse, stitch: pageStitch, settings: pageSettings };
  // ── v2.667.0（OPV43-01～18）：18 块线面读面按页挂载 ──────────────────
  //   段体在 ui/pages/v43-faces.js（只读 / 四态 / 零控件）。本层只做「挂到哪一页」。
  //   未装载 v43-faces.js 时 `WA.v43Faces` 不存在 ⇒ 逐字返回原页（老锁用假 WA 跑，不受牵动）。
  const V43_PAGE_BLOCKS = { act: ['op01'], people: ['op02', 'op04'], world: ['op03', 'op06', 'op11', 'op15'], todo: ['op05'], know: ['op07'], now: ['op08', 'op10', 'op13', 'op14'], ledger: ['op09'], readfeel: ['op12'], housekeep: ['op16'], saves: ['op17'], threads: ['op18'] };
  // ── v2.668.0（V44-B1～B8）：缝合批 8 块读面按页挂载 ──────────────────
  //   段体在 ui/pages/v44-faces.js（只读 / 四态 / 零控件）。本层只做「挂到哪一页」。
  //   与 v43 的 18 块同一套挂法：未装载 v44-faces.js 时 `WA.v44Faces` 不存在 ⇒ 逐字返回原页。
  const V44_PAGE_BLOCKS = { readfeel: ['op01', 'op02'], ledger: ['op03'], know: ['op04'], world: ['op05'], threads: ['op06'], saves: ['op07'], now: ['op08'] };
  function pageWithV43(id, s) {
    let h = PAGES[id](s);
    if (!WA.v43Faces || typeof WA.v43Faces.render !== 'function') return h;
    const ids = V43_PAGE_BLOCKS[id];
    if (ids) for (let i = 0; i < ids.length; i++) {
      // v2.668.0：挂载表写错块号时**跳过**（别再渲染一个空串进页面）—— 这是 WA.v43Faces.ids 的真消费点
      const ok43 = Array.isArray(WA.v43Faces.ids) ? WA.v43Faces.ids.indexOf(ids[i]) >= 0 : true;
      if (ok43) h += WA.v43Faces.render(ids[i], JCTX);
    }
    // v2.668.0（V44）：第二层段体挂在同一守卫之后 —— 两条缺席路径都是「逐字返回原页」：
    //   · v43Faces 缺席 ⇒ 本函数第一行就 return h（老页面锁不受牵动）；
    //   · v44Faces 缺席 ⇒ 本行就 return h（与 v43 同形，锁字面可直接咬住）。
    //   为什么不让 v44 单独成一层：段体的追加顺序是「v43 块 → v44 块」，独立成层会把顺序翻过来。
    if (!WA.v44Faces || typeof WA.v44Faces.render !== 'function') return h;
    const ids44 = V44_PAGE_BLOCKS[id];
    if (ids44) for (let j = 0; j < ids44.length; j++) {
      const ok44 = Array.isArray(WA.v44Faces.ids) ? WA.v44Faces.ids.indexOf(ids44[j]) >= 0 : true;
      if (ok44) h += WA.v44Faces.render(ids44[j], JCTX);
    }
    return h;
  }

  // ── 外壳 ──
  let root = null, lastFocus = null, busy = false, lastDown = null, lastTapAt = 0, lastTapKind = '';
  /**
   * v2.648.0（V37 OPV37-13）跨页搜索的**当前结果**（模块级，不是渲染局部）。
   *   为什么不能活在 render 的局部变量里：手札每来一个状态事件就整块重绘，
   *   结果若只活在一次渲染里，玩家搜完一转身（任何一次自动重绘）就退回「此刻」页。
   *   null = 没在搜（正常走页签渲染）。
   */
  let allHit = null;
  /**
   * 空态引导（OPV37-18）—— 二十四页，每一页空着的时候说清
   *   「这里该有什么、怎么才会有」。
   *
   * ── 它治什么（缺口）──────────────────────────────────────────────
   *   空态此前一律是「暂无」。玩家看到「暂无」只能得出一个结论：坏了。
   *   而真相通常有三种，长相却完全一样：
   *     ① 本来就没到（还没认识人 / 还没挣到钱）—— 该等；
   *     ② 得先做点什么（得先问一句 / 得先答应谁）—— 该动；
   *     ③ 真的接错了（引擎没装载）—— 该找开发者。
   *   本表只治①②：每页一句「这里该有什么、怎么才会有」。
   *   ③ 的接线点名留在各页自己的诊断行里 —— 那是给开发者的，不是给玩家的话。
   *
   * ── 两条纪律（可被专锁咬住）──────────────────────────────────────
   *   ① 键集合**必须**等于 `PAGES` 的键集合（24 页，缺一即红）：新增页签没写引导句，
   *      等于它一空就退回「暂无」。
   *   ② 文案**禁内部术语**（`engines/`、`.js`、`WA.`、`ns`、`未装载`、`store`）：
   *      玩家读「engines/xxx.js 未装载」只会以为自己弄坏了什么。
   */
  const EMPTY_GUIDE = {
    now: '这一刻还没有新事。和人说上一句话、走一段路、或等到某个时辰，这里就会记下来。',
    away: '远方还没有消息传来。别处的人做过事、托人捎过话，风声才会落到这里。',
    people: '你还没认识谁。见过面、说过话、打听过名字之后，人才会出现在这里。',
    threads: '眼下还没有没头没尾的事。听见风声、碰上怪事、欠下人情，才会在这里挂上一条。',
    mine: '你还没给自己记过什么。想到要留下什么就写一条 —— 写下来才会留得住。',
    assets: '你名下还什么都没有。挣到钱、置了产、当了东西，账才会记在这里。',
    act: '此刻没有可办的事。等身边有人、有地方、有由头，能做的事才会摆出来。',
    todo: '你没有挂心的事。答应过谁、想做还没做，先记在这里，记下才会不丢。',
    saves: '还没存过进度。想留住这一刻的样子，就在这里存一份 —— 存过才会回得来。',
    know: '你还没得知什么。听过、读过、问过之后，知道的事才会攒在这里。',
    world: '关于这个世界，你还没问过什么。问一句，它才会答一句。',
    works: '你名下还没有在办的事。立一个头、接一桩活，这里才会有账。',
    civic: '此地还没有跟你有关的公事。担了差事、惹上官面，才会记到这里。',
    ledger: '账上还没有进出。收过钱、付过账，才会看得见进出。',
    aftermath: '还没有留下余波的事。做过的事过上一段时间，才会回头找上你。',
    surface: '还没有浮到面上的东西。有人在装、有人在瞒，才会露出来。',
    bearing: '你还没立过什么规矩。与人来往久了，举止才会成样子。',
    housekeep: '家里还没有需要收拾的事。人多了、事多了，才会在这里堆起来。',
    origin: '你还不知道自己的来处。问过、想起来过，才会记下来。',
    gatekeep: '还没有需要你点头或摇头的事。手里有别人的请求时，才会排到这里。',
    readfeel: '还没有可回看的感觉。走完一段路、过完一场事，回来尝过才会记住当时的滋味。',
    rehearse: '还没有可预演的分岔。面前有两条路时，先在这里走一遍，才会知道哪条走得通。',
    stitch: '还没有可编的线。手里攒下几条线索之后，试着把它们连起来，才会串成一条。',
    settings: '这里没有待办的空态 —— 想调什么，翻上面的分栏才会找到。'
  };
  /** 内部术语黑名单：玩家读不懂、也帮不上忙的词。 */
  const GUIDE_INTERNAL = ['engines/', '.js', 'WA.', 'ns', '未装载', 'store'];
  /** 取这一页的引导句（没有就返回空串，不编）。 */
  function emptyGuide(id) {
    const t = EMPTY_GUIDE[id];
    if (!t) return '';
    return '<p class="wj-hint wj-guide" data-wj-guide="' + esc(String(id)) + '">' + esc(t) + '</p>';
  }
  function build() {
    if (root) return root;
    root = doc.createElement('div');
    root.id = 'wa-journal'; root.className = 'wj-hidden';
    root.innerHTML = '<div class="wj-scrim" data-wj="close"></div>'
      + '<div class="wj-sheet" role="dialog" aria-modal="true" aria-label="世界手札" tabindex="-1">'
      + '<header class="wj-head"><span class="wj-brand">世界手札</span>'
      + '<input class="wj-search wj-search-all" type="search" placeholder="搜全部页面…" aria-label="搜索全部页面" data-wj="findall"/>'
      + '<button class="wj-icon" data-wj="close" aria-label="关闭">' + icon('close') + '</button></header>'
      + '<main class="wj-body"></main>'
      // v2.652.0（R247 · 玩家面瘦身）：底部只画**可见页**；开发者模式下再追加折叠区。
      //   TABS 表仍是全集（19 把专锁逐字比对它、README 也要同源），这里只做视图层过滤 ——
      //   与 panel.js 的 `PAGE_CAT` 同一分层：表答「有哪些」，这里答「先给人看哪些」。
      + '<nav class="wj-nav" role="tablist">' + visibleTabs().map(t => '<button role="tab" data-tab="' + t.id + '">' + icon(t.id) + '<span>' + t.label + '</span><i class="wj-dot"></i></button>').join('') + '</nav>'
      // 开发者档再给**一个**入口：「引擎体检」把 14 条体检读数一页排开。
      //   为什么不给 14 个页签：开发者面板本来就有 40 页，再把 14 个搬进去
      //   只是把杂乱从玩家面搬到开发者面 —— 搬运不是整理（用户原话点破过）。
      + (hiddenTabs().length
        ? '<details class="wj-more-tabs"><summary>更多读数（' + hiddenTabs().length + ' 项 · 开发者）</summary>'
          + '<div class="wj-diag-list">' + hiddenTabs().map(t => '<a class="wj-diag-link" href="javascript:void 0" data-diag="' + t.id + '">' + t.label + '</a>').join('') + '</div></details>'
        : '')
      + '<div class="wj-toast" role="status"></div></div>';
    doc.body.appendChild(root);
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('input', onInput);
    root.addEventListener('keydown', trap);
    swipe(root.querySelector('.wj-body'));
    return root;
  }
  // ── v2.542.27：色板自带兜底 ──
  //   真机（TauriTavern 2.4）实测：style.css 里 `#wa-journal{...}` 这一整条（--wj-* 变量、position、z-index、color）
  //   没有被应用，只有子选择器（#wa-journal .wj-sheet 之类）生效。后果是 sheet 的 background:var(--wj-ink)
  //   落空 ⇒ 底色是透明的（看到后面聊天），文字颜色继承宿主 ⇒ 纸色底上「浅字压浅底」看不清。
  const PAPER = { ink: '#f3ecdf', paper: '#ebe2d2', 'paper-2': '#ded2bc', line: 'rgba(60,45,25,.12)', 'line-2': 'rgba(60,45,25,.22)', text: '#1f1a13', 'text-2': '#453b2e', 'text-3': '#635745', lamp: '#8f5518', 'lamp-dim': 'rgba(143,85,24,.14)', ochre: '#8f3d22', moss: '#4c5738' };
  function applyTone() {
    try {
      const t = PAPER;
      Object.keys(t).forEach(function (k) { root.style.setProperty('--wj-' + k, t[k]); });
      root.style.setProperty('--wj-fs', pref.size === 's' ? '12.5px' : (pref.size === 'l' ? '15px' : '13.5px'));
      root.style.setProperty('color', 'var(--wj-text)');
      root.style.setProperty('font-family', '-apple-system,"PingFang SC","Microsoft YaHei",system-ui,sans-serif');
      const sh = root.querySelector('.wj-sheet');
      if (sh) {
        sh.style.setProperty('background', 'var(--wj-ink)');
        sh.style.setProperty('color', 'var(--wj-text)');
        sh.style.setProperty('display', 'flex');
      }
      const sc = root.querySelector('.wj-scrim');
      if (sc) sc.style.setProperty('background', 'rgba(60,45,25,.24)');
    } catch (e) {}
  }
  function render() {
    if (!root || root.classList.contains('wj-hidden')) return;
    root.dataset.tone = pref.tone; root.dataset.size = pref.size;
    applyTone();
    const body = root.querySelector('.wj-body');
    // v2.652.0（R247）：当前页若被收起（升级前停在「铺陈」这类页），落到「此刻」。
    //   旧偏好存在磁盘上，不回落就是「底部没有任何高亮、正文却是那一页」的鬼状态。
    if (!devMode() && PLAYER_TABS.indexOf(pref.tab) < 0) { pref.tab = 'now'; allHit = null; }
    let html = '';
    try { const s = state(); openUnread = unread(s); html = allHit ? searchHtml(allHit) : pageWithV43(pref.tab, s); } catch (e) { html = empty('这一页暂时打不开。可以在设置里打开开发者模式看看原因。'); }
    if (pref.tab === 'now' && !allHit) html = (WA.panelNowPage?.render?.('pending') || '') + html;
    body.innerHTML = '<div class="wj-page">' + html + '</div>';
    if (pref.tab === 'now' && WA.panelNowPage) {
      const scene = WA.panelNowPage.ferryCard?.();
      if (scene) {
        const slot = doc.createElement('div');
        slot.dataset.ferryScene = '';
        slot.innerHTML = scene;
        body.querySelector('.wj-page').prepend(slot);
      }
      WA.panelNowPage.bindFerry(body, render);
    }
    if (pref.tab === 'people') WA.panelPeoplePage?.bindContacts?.(body);
    const b = body.querySelector('.wj-busy'); if (b) b.hidden = !busy;
    const u = openUnread;
    const dots = { away: u.chron + u.mail + u.rum, now: u.facts, threads: u.fs };
    root.querySelectorAll('.wj-nav button').forEach(x => {
      const on = x.dataset.tab === pref.tab;
      x.classList.toggle('on', on); x.setAttribute('aria-selected', on);
      x.classList.toggle('has-new', !on && dots[x.dataset.tab] > 0);
    });
  }
  /**
   * v2.646.0（R339）：切页的唯一入口，同时是「使用面读数」的唯一埋点。
   *   口径三条，都要写明白，否则这个数会被读成它没有的含义：
   *     ① 只在**真的换了一页**时计数（`id === pref.tab` 早退在前）—— 重复点同一页不算
   *        「打开过」，否则高频刷新手札会把一个页顶到第一位，读起来像「最常用」；
   *     ② 首帧不计数：默认停在 'now' 是渲染的缺省，不是玩家的选择；
   *     ③ 计数失败（存储满 / 设置总线缺席）不抛、不阻断切页 —— 观测者不许污染被观测者。
   */
  function go(id) {
    if (!PAGES[id] || id === pref.tab) return;
    pref.tab = id; allHit = null; save();
    try { if (WA.usageMeter && typeof WA.usageMeter.bumpPage === 'function') WA.usageMeter.bumpPage(id); } catch (e) { /* 读数失败不影响切页 */ }
    render(); root.querySelector('.wj-body').scrollTop = 0;
  }
  function open(show) {
    build();
    const vis = show !== undefined ? show : root.classList.contains('wj-hidden');
    const s = state();
    if (vis) {
      openUnread = unread(s);
      lastFocus = doc.activeElement;
      // v2.542.26：几何自带兜底。真机（TauriTavern 2.4）实测 style.css 里的 #wa-journal{position:fixed;inset:0} 
      // 在那套宿主里会变成「root 高 0、贴在 y=770」——手札确实开了，但整个面板被宿主的容器化布局带出屏幕，
      // 看起来就是「点了没反应 / 还是老 UI」。这里用内联 !important 把几何钉死，不依赖 style.css 的层叠结果。
      try {
        root.style.setProperty('position', 'fixed', 'important');
        root.style.setProperty('left', '0', 'important'); root.style.setProperty('top', '0', 'important');
        root.style.setProperty('right', '0', 'important'); root.style.setProperty('bottom', '0', 'important');
        root.style.setProperty('z-index', '10050', 'important');
        root.style.setProperty('width', '100vw', 'important');
        root.style.setProperty('height', '100vh', 'important');
      } catch (ge) {}
      root.classList.remove('wj-hidden'); render();
      setTimeout(() => { try { if (!root.classList.contains('wj-hidden')) root.querySelector('.wj-sheet').focus(); } catch (e) {} }, 30);
    } else {
      root.classList.add('wj-hidden');
      remember(s); badge();                 // 合上 = 读过
      try { lastFocus && lastFocus.focus && lastFocus.focus(); } catch (e) {}
    }
  }
  function toast(t) { const o = root && root.querySelector('.wj-toast'); if (!o) return; o.textContent = t; o.classList.add('on'); clearTimeout(o.__t); o.__t = setTimeout(() => o.classList.remove('on'), 2200); }
  function say(t) { const o = root && root.querySelector('#wj-out'); if (o) o.textContent = t; }
  function openFull(page) {
    // v2.542.26：三步各自接错 —— 先开完整面板，再合手札，最后跳页。
    //   旧写法把三件事塞进同一个 try：open(false) 里任何一句抛错（save()/marks() 在宿主里写设置失败很常见），
    //   后面的「开面板 + 跳页」就整段被跳过，玩家看到的就是「点了去配置，界面没变 / 停在原来那页」，
    //   而那一页正好是带「开发者模式」开关的设置页。
    try { if (WA.ui && WA.ui.open) WA.ui.open(); } catch (e) { if (WA.log) WA.log('warn', 'journal: 打开完整面板失败', e); }
    try { open(false); } catch (e) { if (WA.log) WA.log('warn', 'journal: 合上手札失败', e); }
    try { if (page && WA.ui && WA.ui.goPage) WA.ui.goPage(page); } catch (e) { if (WA.log) WA.log('warn', 'journal: 跳页失败 ' + page, e); }
  }
  // 带进对话：追加到酒馆输入框，不自动发送（玩家自己决定怎么接）
  function citeToChat(t, verbatim) {
    const ta = doc.getElementById('send_textarea');
    if (!ta) { toast('没找到对话输入框'); return; }
    const line = verbatim ? String(t) : '（' + String(t).replace(/[（）]/g, '') + '）';
    ta.value += (ta.value && !ta.value.endsWith('\n') ? '\n' : '') + line;
    try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
    toast('已放进输入框');
  }

  /**
   * 取「改自己的样子」那一行里的输入（OPV38-02，v2.651.0）。
   *   与 orderCmdOf 同规：**先看按钮所在的 li，再看整篇文档**，逐级找
   *   `[data-wd-field]` 且 `data-wd-who` 与本行同一个人的那一格。
   *   为什么按人过滤、不按名字取第一个：面板上可能同时列出好几个人的行，
   *   取第一个会把 A 的口径写到 B 脸上 —— 那是最难发现的一种错。
   *   取不到就返回空串，由引擎报 missing-fields（不替玩家现编一个字）。
   */
  function disguiseFieldOf(t, name, who) {
    const scopes = [];
    if (t && t.parentNode && typeof t.parentNode.querySelectorAll === 'function') scopes.push(t.parentNode);
    if (t && t.ownerDocument && typeof t.ownerDocument.querySelectorAll === 'function') scopes.push(t.ownerDocument);
    if (typeof document !== 'undefined' && document && typeof document.querySelectorAll === 'function') scopes.push(document);
    for (let i = 0; i < scopes.length; i++) {
      let all = null;
      try { all = scopes[i].querySelectorAll('[data-wd-field]'); } catch (e) { all = null; }
      if (!all || !all.length) continue;
      for (let j = 0; j < all.length; j++) {
        const n = all[j];
        if (!n || !n.dataset) continue;
        if (String(n.dataset.wdField) !== String(name)) continue;
        if (String(n.dataset.wdWho || '') !== String(who || '')) continue;
        const v = typeof n.value === 'string' ? n.value.trim() : '';
        if (v) return v;
      }
    }
    return '';
  }
  /**
   * 取「这一头兽的令」：从**同一行**的输入框读，读不到就返回空串。
   *
   * 为什么不把兽名拼进选择器（拼出来就是 querySelector + 一段带引号的属性串）：
   *   beast 名是玩家数据，里面可能有引号 / 反斜杠，拼进选择器就是一个注入点
   *   （轻则选不中，重则抛 SyntaxError 把整次点击炸掉）。
   * 故一律按属性扫、再用 `dataset.wbCmd === beast` 比对 —— 不拼，只比。
   */
  function orderCmdOf(t, beast) {
    const scopes = [];
    if (t && t.parentNode && typeof t.parentNode.querySelectorAll === 'function') scopes.push(t.parentNode);
    if (t && t.ownerDocument && typeof t.ownerDocument.querySelectorAll === 'function') scopes.push(t.ownerDocument);
    if (typeof document !== 'undefined' && document && typeof document.querySelectorAll === 'function') scopes.push(document);
    for (let i = 0; i < scopes.length; i++) {
      let all = null;
      try { all = scopes[i].querySelectorAll('[data-wb-cmd]'); } catch (e) { all = null; }
      if (!all || !all.length) continue;
      for (let j = 0; j < all.length; j++) {
        const n = all[j];
        if (!n || !n.dataset || String(n.dataset.wbCmd) !== String(beast)) continue;
        const v = typeof n.value === 'string' ? n.value.trim() : '';
        if (v) return v;
      }
    }
    return '';
  }
  function onClick(e) {
    diagPick(e);
    const t = e.target.closest('[data-tab],[data-wj],[data-cite],[data-pref],[data-pl]');
    if (!t) return;
    if (t.dataset.cite) { e.preventDefault(); citeToChat(t.dataset.cite); return; }
    // v2.624.0（MY-1）：「我的」页的逐条删除。
    //   值形如 `playerTodo|<id>`（簿名列 id）。删不是本层删的 —— 转发给
    //   `WA.playerLedger.remove(book, id)`，由那本簿子自己的 remove() 落盘。
    //   回执**原样**显示 reason：成功就重绘（条数当场变小），失败就把引擎的话贴出来，
    //   不翻译成「删除失败」这种看不出原因的人话（no-such-todo ≠ 没权限 ≠ 引擎缺席）。
    if (t.dataset.pl) {
      e.preventDefault();
      const raw = String(t.dataset.pl);
      const cut = raw.indexOf('|');
      const book = cut < 0 ? raw : raw.slice(0, cut);
      const id = cut < 0 ? '' : raw.slice(cut + 1);
      //    ⚠ 写成 `WA.playerLedger.remove(...)` 字面形态（不先取中间变量）：
      //      tests/module-cycle-gate.js 的读面只认字面形态，用中间变量会被判成产品源没人读。
      const r = (WA.playerLedger && typeof WA.playerLedger.remove === 'function')
        ? WA.playerLedger.remove(book, id)
        : { ok: false, reason: 'engine-absent' };
      render();
      toast(r && r.ok ? '已删掉这一条。' : ('没删掉：' + ((r && r.reason) || 'unknown')));
      return;
    }
    if (t.dataset.tab) { go(t.dataset.tab); return; }
    if (t.dataset.pref) { const [k, v] = t.dataset.pref.split(':'); pref[k] = v; save(); render(); return; }
    const a = t.dataset.wj;
    if (a === 'excuse-appointment') {
      const chat = chatKey();
      if (!chat || chat === 'wa_default' || chat !== t.dataset.chat) return;
      const id = t.dataset.appointment;
      const row = Object.values(obj(state().actors)).flatMap(x => arr(x?.appointments)).find(x => x && x.id === id && x.result === '未到' && (x.who === '你' || x.withWhom === '你'));
      if (!row) { render(); toast('这项约定已经改变。'); return; }
      const field = t.closest('details')?.querySelector('textarea'), text = field?.value.trim();
      if (!text) { field?.focus(); return; }
      const ack = WA.appointment.excuse({ id: row.id, from: '你', text });
      const found = arr(state().chronicle).some(c => c && c.kind === 'letter' && c.id === ack?.letterId && c.about === row.id);
      if (!ack?.ok || !found) { toast(ack?.reason === 'too-many-open' ? '在途信件已满，口信尚未寄出。' : '口信尚未寄出。'); return; }
      render(); toast('口信在路上，约定仍未结算。'); return;
    }
    if (a === 'reply-letter') {
      const chat = chatKey();
      if (!chat || chat === 'wa_default' || chat !== t.dataset.chat) return;
      const row = arr(state().chronicle).find(c => playerMail(c) && c.id === t.dataset.letter);
      if (!row || !canReply(row)) { render(); toast('这封信现在不能回复。'); return; }
      const field = t.closest('details')?.querySelector('textarea'), text = field?.value.trim();
      if (!text) { field?.focus(); return; }
      const ack = WA.letterPost.reply({ id: row.id, text });
      if (!ack?.ok) { toast(ack?.reason === 'too-many-open' ? '在途信件已满，回信尚未寄出。' : '回信尚未寄出。'); return; }
      render(); toast('回信已寄出，尚未送达。'); return;
    }
    // v2.626.0（R311）：「行动」页的「去做」。
    //   这是全仓第一次让玩家**直接驱动 actionDesk 的写口**。四条纪律：
    //   ① 幂等键在点击这一刻生成，并且**同一次点击只生成一次**（重绘后不复用旧键、
    //      也不重新生成新键 —— 后者会让「点了两次」变成「做了两件事」）；
    //   ② 先按当前行重查一次 board：颜色/档位可能已变（世界在你不看时也在转），
    //      在语料里查到 ready 才动手，别的档位一律不当场执行；
    //   ③ 任何拒收都把 reason 原样念出来（不翻译成「失败了」）；
    //   ④ 成功后重绘 —— 但把状态回执留在 toast 上，不让「刚做完」这件事随重绘消失。
    // v2.628.0（R313）：「存档」页的三件事 —— 存一档 / 恢复 / 删掉。
    //   存一档：名字从输入框取，**本层不校验空名**（引擎的 missing-fields 更准，还带 need:'name'）。
    //   恢复 / 删掉：两步确认，判据在 ui/pages/player-saves-page.js 导出的 gate() ——
    //     逻辑只许有一份。上膛状态挂在 DOM 的 data-armed 上而不是本层闭包：
    //     重绘即重置，避免「刚确认过删除，换一格也直接删」。
    if (a === 'save-now') {
      e.preventDefault();
      // v2.644.0：取数口在渲染方（ui/pages/player-saves-page.js 的 readName），
      //   本层不再跨文件 querySelector —— 那是 ui-wire-audit 眼里的幽灵引用。
      const nm = (WA.playerSavesPage && typeof WA.playerSavesPage.readName === 'function')
        ? WA.playerSavesPage.readName(root) : '';
      const r = (WA.checkpoints && typeof WA.checkpoints.save === 'function')
        ? WA.checkpoints.save(nm, {})
        : { ok: false, reason: 'engine-absent' };
      render();
      // 拒收码原样念：slots-full（手动档满，引擎拒收而不是静默挤掉最旧）≠ disabled ≠ write-failed。
      toast(r && r.ok ? ('已存下「' + String(r.name || nm) + '」（第 ' + String(r.count || 1) + ' 份）。')
        : ('没存下：' + String((r && r.reason) || 'unknown')));
      return;
    }
    if (a === 'restore-save' || a === 'remove-save') {
      e.preventDefault();
      const id = String(t.dataset.id || '');
      if (!id) { toast('这一条没有 id。'); return; }
      const g = (WA.playerSavesPage && typeof WA.playerSavesPage.gate === 'function')
        ? WA.playerSavesPage.gate(a, t.dataset.armed === '1')
        : 'arm';
      if (g !== 'run') {
        // 只上膛：把按钮改成「确认…」，并说清再点一次会发生什么。
        t.dataset.armed = '1';
        t.textContent = (a === 'restore-save' ? '确认恢复？' : '确认删掉？');
        toast(a === 'restore-save'
          ? '再点一次就回到这一档 —— 当前世界会被换掉。'
          : '再点一次就删掉这一份 —— 删了回不来。');
        return;
      }
      if (t.disabled) { return; }
      t.disabled = true;
      if (a === 'restore-save') {
        const r = (WA.checkpoints && typeof WA.checkpoints.restore === 'function')
          ? WA.checkpoints.restore(id, {})
          : { ok: false, reason: 'engine-absent' };
        render();
        toast(r && r.ok ? '已回到那一档。' : ('没恢复：' + String((r && r.reason) || 'unknown')));
      } else {
        const r = (WA.checkpoints && typeof WA.checkpoints.remove === 'function')
          ? WA.checkpoints.remove(id)
          : { ok: false, reason: 'engine-absent' };
        render();
        if (r && r.ok) {
          const orph = Array.isArray(r.orphans) ? r.orphans.length : 0;
          toast('已删掉「' + String(r.name || id) + '」' + (orph > 0 ? ('；' + String(orph) + ' 份后代成了悬空父链（引擎不替你补）') : '') + '。');
        } else { toast('没删掉：' + String((r && r.reason) || 'unknown')); }
      }
      return;
    }
    if (a === 'do-action') {
      e.preventDefault();
      const actionId = String(t.dataset.action || '');
      if (!actionId) { toast('这条行动没有 id。'); return; }
      const host = WA.mainWin || window;
      let who = '';
      try {
        const c = host.SillyTavern && typeof host.SillyTavern.getContext === 'function'
          ? host.SillyTavern.getContext() : null;
        who = c && c.name1 ? String(c.name1).trim() : '';
      } catch (err) { who = ''; }
      if (!who) { toast('读不到玩家身份，先不动手。'); return; }
      // 地点与页面同源（WA.world.where）。读不到就带空串让引擎自己报缺 ——
      //   这一层**不猜地点**：猜错地点等于把这件事路由到别的场景上做。
      let place = '';
      try {
        const pos = WA.world && typeof WA.world.where === 'function' ? WA.world.where(who) : null;
        place = pos && pos.place ? String(pos.place) : '';
      } catch (err) { place = ''; }
      if (t.disabled) { return; }
      t.disabled = true;
      // ② 重查：只认此刻仍是 ready 的同一行。
      const fresh = (function () {
        try { return WA.actionDesk.board({ person: who }); } catch (err) { return null; }
      })();
      if (!fresh || fresh.ok !== true) {
        t.disabled = false;
        toast('行动桌读取失败（' + ((fresh && fresh.reason) || 'no-return') + '），先不动手。');
        return;
      }
      const row = (Array.isArray(fresh.rows) ? fresh.rows : []).find(function (x) {
        return x && String(x.id) === actionId;
      });
      if (!row) { t.disabled = false; render(); toast('这件事已经不在了。'); return; }
      if (row.state !== 'ready') {
        t.disabled = false; render();
        toast('这件事现在还不能做（' + String(row.state || 'unknown') + '）。');
        return;
      }
      // ① 幂等键：同一次点击只算一次。用 世界刻度 + actionId 的稳定拼法，
      //   而不是随机数 —— 随机数在重绘后拿不到同一个值，重试就会变成第二笔世界写。
      const stamp = (function () {
        try { const c = WA.store && typeof WA.store.get === 'function' ? WA.store.get() : null;
          return String((c && c.clock && c.clock.round) || 0); } catch (err) { return '0'; }
      })();
      const key = 'wj:' + stamp + ':' + who + ':' + actionId;
      // 写口缺席单独一条：这里**不自造一个新的拒收码**（拒收码表按「新码必须有可执行见证」
      //   管理，而这句只在 actionDesk 半边装载这种结构异常下才走得到）。故直接在接线层
      //   说出来，不往世界回执面上多塞一个没人见证过的 reason。
      //   ⚠ 写入口必须是**导出面**上的那一个：`actFromScene`（它把 mode/who/place/
      //   idempotencyKey 原样转给内部的 workbench）。`workbench` 本身**不在导出面上** ——
      //   它是 action-desk-routes.js 工厂的入参，调 `WA.actionDesk.workbench` 会当场 undefined。
      if (!WA.actionDesk || typeof WA.actionDesk.actFromScene !== 'function') {
        t.disabled = false;
        toast("暂时无法执行这项行动。");
        return;
      }
      const r = WA.actionDesk.actFromScene({ actionId: actionId, mode: 'execute', who: who, place: place, idempotencyKey: key });
      t.disabled = false;
      // ③ 拒收原样念码。
      if (!r || r.ok !== true) {
        const code = (r && (r.reason || r.refusal)) || 'no-return';
        const phrase = r && r.phrase ? (' —— ' + String(r.phrase)) : '';
        toast('没做成（' + String(code) + '）' + phrase);
        return;
      }
      // ④ 成功：重绘让列表反映新状态，回执留在 toast 上。
      const dup = r.duplicated === true ? '（重复提交，已返回原回执）' : '';
      render();
      toast('已办：' + (row.label ? String(row.label) : actionId) + dup);
      return;
    }
    // ── 打点（OPV37-09）：pursuitChain.cover 的玩家面写入口 ──────────────
    // 为什么在接线层而不是页面里：与 do-action 同规 —— 页面只摆按钮（零写），
    // 写、重查、幂等、回执全在这一层。三条口径：
    //   ① 重查：只认此刻还在的那条线索（页面上可能已经被人消掉了）；
    //   ② 价在点击时重算（等级可能刚被人查实过一级），**不认页面上的旧价**；
    //   ③ 钱从 livelihood 账本走：结余读不出就不出手（不凭空掏钱），
    //      出手成功后再记一笔「出」，账没记上要当面说出来 —— 静默花钱比拒收更坏。
    if (a === 'do-cover') {
      e.preventDefault();
      const chain = String(t.dataset.chain || '');
      const clue = String(t.dataset.clue || '');
      if (!chain || !clue) { toast('这一条打点缺链名或线索名。'); return; }
      if (!WA.pursuitChain || typeof WA.pursuitChain.read !== 'function'
        || typeof WA.pursuitChain.cover !== 'function') {
        toast("暂时无法处理这条线索。");
        return;
      }
      if (t.disabled) { return; }
      t.disabled = true;
      // ① 重查这一条链（不认渲染期的旧状态）
      let fresh = null;
      try { fresh = WA.pursuitChain.read({ chain: chain }); } catch (err) { fresh = null; }
      if (!fresh || fresh.ok !== true) {
        t.disabled = false;
        toast('追查链读取失败（' + String((fresh && fresh.reason) || 'no-return') + '），先不动手。');
        return;
      }
      if (fresh.status === 'netted') {
        t.disabled = false; render();
        toast('这条链已经收网了 —— 收网是终态，打点对它没用。');
        return;
      }
      const hit = (Array.isArray(fresh.clues) ? fresh.clues : []).filter(function (c) {
        return c && String(c.clue) === clue;
      })[0];
      if (!hit) {
        t.disabled = false; render();
        toast('这条线索已经不在了。');
        return;
      }
      // ② 价在点击时重算：单价只认引擎导出的 COVER_UNIT
      const unit = (typeof WA.pursuitChain.COVER_UNIT === 'number' && WA.pursuitChain.COVER_UNIT > 0)
        ? WA.pursuitChain.COVER_UNIT : 10;
      const need = (typeof hit.level === 'number' ? hit.level : 1) * unit;
      // ③ 结余：读不出就不出手（不凭空掏钱）
      let bal = null;
      if (WA.livelihood && typeof WA.livelihood.ledgerView === 'function') {
        try {
          const v = WA.livelihood.ledgerView();
          if (v && v.ok === true && typeof v.balance === 'number' && isFinite(v.balance)) bal = v.balance;
        } catch (err) { bal = null; }
      }
      if (bal === null) {
        t.disabled = false;
        toast('账本读不出结余（家计读口缺席或读不出），不敢替你出这笔钱。');
        return;
      }
      if (bal < need) {
        t.disabled = false;
        toast('账上结余 ' + String(bal) + '，打点「' + clue + '」要 ' + String(need) + '，不够。');
        return;
      }
      const r = WA.pursuitChain.cover({ chain: chain, clue: clue, pay: { money: need } });
      t.disabled = false;
      // 拒收原样念码（cost-short 的 need/got 一并带出来，不翻译）
      if (!r || r.ok !== true) {
        const code = (r && (r.reason || r.refusal)) || 'no-return';
        const extra = r && r.reason === 'cost-short'
          ? ('（要 ' + String(r.need) + '，你给 ' + String(r.got) + '）') : '';
        toast('没打成（' + String(code) + '）' + extra);
        return;
      }
      // 世界写成功了：再记一笔账。记账缺席/失败要当面说，不许静默。
      const spent = typeof r.spent === 'number' ? r.spent : need;
      let rec = { ok: false, reason: 'livelihood-absent' };
      if (WA.livelihood && typeof WA.livelihood.ledger === 'function') {
        try { rec = WA.livelihood.ledger({ direction: 'out', amount: spent, what: '打点·' + clue }) || rec; }
        catch (err) { rec = { ok: false, reason: 'threw' }; }
      }
      render();
      toast('已打点「' + clue + '」，花 ' + String(spent) + '，这条线索还剩 '
        + String(typeof r.total === 'number' ? r.total : 0) + ' 点总量。'
        + (rec && rec.ok ? '账上记了一笔。'
          : ('但账没记上（' + String((rec && rec.reason) || 'unknown') + '）—— 钱花了账没动，这一笔得你自己记着。')));
      return;
    }
    // ── 还价（OPV37-07）：bargainSession 的玩家面写入口 ──────────────────
    // 与 do-cover 同规：页面只摆按钮（零写），重查 / 重算 / 回执全在这一层。
    // 三条口径：
    //   ① **重查**：id 指向的那一场此刻还在、还开得动（页面可能停在上一轮）；
    //   ② **价在点击时重读**：标价 / 底线 / 待定价一律从引擎重读，
    //      **不认页面上的旧价** —— 页面自己算一个「压到多少」就是第二个定价真源；
    //   ③ **谈崩要说清痕**：关系账记没记上，都当作结果的一部分念出来。
    //      谈崩了但世界没记住，比谈崩更需要被看见。
    // 求医（OPV37-08）：重查 → 三条拒收理由 → 真扣诊金 → 真治 → 回执。
    //   三条理由各有真源，一个都不许编：
    //     没医：surgicalTriage 这一层在不在 / 分诊开不开；
    //     太重：断肢（severed）这里下不了手；
    //     没钱：`economy.purse` 的余额与 `injuryState.feeOf(sev)` 的诊金对比。
    if (a === 'do-heal') {
      e.preventDefault();
      if (!WA.injuryState || typeof WA.injuryState.read !== 'function' || typeof WA.injuryState.treat !== 'function') {
        toast("暂时读不到伤情，本次未扣费。");
        return;
      }
      const part = String(t.dataset.part || '');
      if (!part) { toast('这个按钮没带部位。'); return; }
      if (t.disabled) { return; }
      t.disabled = true;
      const host = WA.mainWin || window;
      let who = '';
      try {
        const c = host.SillyTavern && typeof host.SillyTavern.getContext === 'function'
          ? host.SillyTavern.getContext() : null;
        who = c && c.name1 ? String(c.name1).trim() : '';
      } catch (err) { who = ''; }
      if (!who) { t.disabled = false; toast('读不到玩家身份，先不开口。'); return; }
      // ① 重查：这一处伤此刻还在、还不是「愈」（页面可能停在上一轮）。
      let cur = null;
      try { cur = WA.injuryState.read({ who: who }); } catch (err) { cur = null; }
      if (!cur || cur.ok !== true) {
        t.disabled = false; render();
        toast('伤情读取失败（' + String((cur && cur.reason) || 'no-return') + '），先不开口。');
        return;
      }
      const row = (Array.isArray(cur.rows) ? cur.rows : []).filter(function (x) { return x && String(x.part) === part; })[0];
      if (!row) { t.disabled = false; render(); toast('这一处伤不在了（可能已经好了）。'); return; }
      if (row.state === 'healed') { t.disabled = false; render(); toast('这一处已经「愈」了 —— 疤还在，但没东西可治。'); return; }
      // ② 没医：分诊这一层在不在、开不开。
      if (!WA.surgicalTriage || typeof WA.surgicalTriage.view !== 'function') {
        t.disabled = false;
        toast("这里没有能下手的人：分诊功能暂不可用，不是「你这伤不用治」。本次未扣费，也未治疗。");
        return;
      }
      let tri = null;
      try { tri = WA.surgicalTriage.view(); } catch (err) { tri = null; }
      if (!tri || tri.ok !== true) {
        t.disabled = false;
        toast('分诊台读取失败（' + String((tri && tri.reason) || 'no-return') + '），先不开口。');
        return;
      }
      if (tri.enabled === false) {
        t.disabled = false;
        toast('这地方的手术台关着（分诊未启用）—— 关着不等于你的伤不重。');
        return;
      }
      // ③ 太重：断肢这里下不了手（要专门的外科条件，本仓还没有 —— 不假装能治）。
      if (String(row.sev) === 'severed') {
        t.disabled = false;
        toast('这处伤太重了（断肢），这里下不了手 —— 得找能做外科的人，不是钱的事。');
        return;
      }
      // ④ 没钱：诊金与余额都从引擎念；任何一边读不出来就不收钱也不动手。
      const fee = (typeof WA.injuryState.feeOf === 'function') ? WA.injuryState.feeOf(row.sev) : null;
      if (fee === null) {
        t.disabled = false;
        toast('这处伤不在价目表上，不替你估一个价；本次未扣费，也未治疗。');
        return;
      }
      if (!WA.economy || typeof WA.economy.charge !== 'function') {
        t.disabled = false;
        toast("暂时无法收取诊金，不会假装收过。本次未扣费，也未治疗。");
        return;
      }
      // ⑤ 真扣诊金：先扣款再治 —— 扣失败就不治（不许「治了没收钱」）。
      const pay = WA.economy.charge(who, fee, '诊金：' + String(row.partLabel || part));
      if (!pay || pay.ok !== true) {
        t.disabled = false; render();
        if (pay && pay.reason === 'cannot-afford') {
          toast('钱不够：诊金 ' + String(pay.want) + ' ' + String(pay.unit || '')
            + '，你身上有 ' + String(pay.have) + ' —— 治不起，伤还在。');
        } else {
          toast('没收成钱（' + String((pay && pay.reason) || 'no-return') + '），所以没治。');
        }
        return;
      }
      // ⑥ 真治：状态机前进（伤/感染 → 愈），疤保留。
      const r = WA.injuryState.treat({ who: who, part: part, by: 'clinic' });
      t.disabled = false;
      if (!r || r.ok !== true) {
        render();
        toast('钱扣了（' + String(pay.paid) + ' ' + String(pay.unit || '') + '），但没治成（'
          + String((r && r.reason) || 'no-return') + '）—— 这一笔得记着讨回来。');
        return;
      }
      render();
      toast('治好了「' + String(row.partLabel || part) + '」：' + String(r.from || row.state) + ' → 愈'
        + (r.scar ? '；疤留着。' : '。')
        + ' 诊金 ' + String(pay.paid) + ' ' + String(pay.unit || '') + '（剩 ' + String(pay.left) + '）。');
      return;
    }
    // 分家（OPV37-10）：页面只摆按钮（零写），认领这一栏的全过程在这一层。
    //   三条口径：
    //     ① 单号 / 名字 / 栏名一律从**按钮上**取，不认页面上的旧文案（可能停在上一轮）；
    //     ② 拒收原因原样念（already-awarded ≠ no-such-order ≠ not-heir ≠ no-heirs），
    //        「这一栏已经归别人」和「没这一单」在玩家那里是两件完全不同的事；
    //     ③ 栏名念中文时从 `COLUMN_LABEL` 读（引擎导出），本层不抄第二份映射。
    if (a === 'do-claim') {
      e.preventDefault();
      if (!WA.inheritanceEvent || typeof WA.inheritanceEvent.claim !== 'function') {
        toast("暂时无法领取遗产。");
        return;
      }
      const oid = String(t.dataset.id || '');
      const heir = String(t.dataset.heir || '');
      const column = String(t.dataset.column || '');
      if (!oid || !heir || !column) { toast('这个按钮没带齐单号 / 名字 / 栏名，不敢替你猜。'); return; }
      if (t.disabled) { return; }
      t.disabled = true;
      const r = WA.inheritanceEvent.claim({ id: oid, heir: heir, column: column });
      t.disabled = false;
      const lab = (WA.inheritanceEvent.COLUMN_LABEL && WA.inheritanceEvent.COLUMN_LABEL[column]) || column;
      if (!r || r.ok !== true) {
        render();
        const why = String((r && (r.reason || r.refusal)) || 'no-return');
        if (why === 'already-awarded') {
          toast('没领成：这一栏已经归 ' + String((r && r.to) || '别人')
            + ' 了 —— 定过的栏不再接第二次领。');
        } else if (why === 'not-heir') {
          toast('没领成：你不在这份遗产的继承人名单里。');
        } else if (why === 'no-heirs') {
          toast('没领成：这一单没有继承人，东西已经整体进了彼方池 —— 这里领不到。');
        } else {
          toast('没领成：' + why);
        }
        return;
      }
      render();
      toast('认下了「' + String(lab) + '」这一栏，归 ' + heir
        + '。');
      return;
    }
    // 差遣（OPV37-11）：与 do-claim 同规 —— 页面零写，令在这一层真下。
    //   ⚠ 令从**同一行的输入框**取（orderCmdOf），取不到就不下：
    //     引擎会报 missing-fields，那比替玩家现编一句令诚实。
    //   ⚠ 三档 verdict 的回执**各有各的话**：不听 ≠ 听错了，玩家要靠这句决定
    //     是哄它（喂 / 降压）还是改口令。混成一句等于把引擎算出来的区别又抹掉。
    if (a === 'do-order') {
      e.preventDefault();
      if (!WA.beastWill || typeof WA.beastWill.order !== 'function') {
        toast("暂时无法下达指令。");
        return;
      }
      const beast = String(t.dataset.beast || '');
      if (!beast) { toast('这个按钮没带兽名，不敢替你猜是哪一头。'); return; }
      if (t.disabled) { return; }
      t.disabled = true;
      const cmd = orderCmdOf(t, beast);
      const r = WA.beastWill.order({ beast: beast, cmd: cmd });
      t.disabled = false;
      render();
      if (!r || r.ok !== true) {
        const why = String((r && (r.reason || r.refusal)) || 'no-return');
        if (why === 'missing-fields') {
          toast('这一令没下成：' + String((r && r.hint) || '没读到令')
            + ' —— 在它那一行写下要它做什么，再点「差遣」。');
        } else if (why === 'missing') {
          toast('这一令没下成：兽契账里查不到「' + beast + '」的忠诚'
            + '记录。');
        } else {
          toast('这一令没下成：' + why);
        }
        return;
      }
      const v = String(r.verdict || '');
      if (v === 'obey') {
        toast('「' + beast + '」照做了。');
      } else if (v === 'refuse') {
        toast('「' + beast + '」不听：' + String(r.why || '它没给理由')
          + (r.backlash ? '（' + String(r.backlash) + '）' : ''));
      } else if (v === 'misread') {
        toast('「' + beast + '」听错了 —— 它以为是「' + String(r.actual == null ? '?' : r.actual)
          + '」' + (r.why ? '，' + String(r.why) : '') + '。');
      } else {
        toast('「' + beast + '」有没有听从，暂时还不知道。');
      }
      return;
    }
    // 改自己的样子（OPV38-02，v2.651.0）：与 do-order 同规 —— 页面零写，写发生在这层。
    //   ⚠ 三件事分开回话：戴不上（identical / missing-fields）、卸不下（missing）、
    //     脏不了（no-cause / bad-cause-kind / cause-scope）。混成一句等于把引擎算出来的
    //     区别又抹掉一次 —— 那正是这一族最初的病（「看得见改不了」）。
    //   ⚠ 成功也不说「世界都知道了」：写口回执是 `rebroadcast:'pending'`，
    //     广播归事件总线，本版没有，就照实说「别人还当你没变」。
    if (a === 'do-mask' || a === 'do-drop-mask' || a === 'do-attire') {
      e.preventDefault();
      if (!WA.disguiseWrite || typeof WA.disguiseWrite.setMask !== 'function') {
        toast("暂时无法更改装扮。");
        return;
      }
      const who = String(t.dataset.who || '你');
      if (t.disabled) { return; }
      t.disabled = true;
      let r = null;
      if (a === 'do-mask') {
        const face = disguiseFieldOf(t, 'face', who);
        const tell = disguiseFieldOf(t, 'tell', who);
        r = WA.disguiseWrite.setMask(who, { face: face, tell: tell });
      } else if (a === 'do-drop-mask') {
        r = WA.disguiseWrite.dropMask(who);
      } else {
        r = WA.disguiseWrite.setAttire({ who: who, kind: 'env', cause: '淋了一场雨', state: { cleanliness: 'rain-worn' } });
      }
      t.disabled = false;
      render();
      if (!r || r.ok !== true) {
        const why = String((r && (r.reason || r.refusal)) || 'no-return');
        if (why === 'missing-fields') {
          toast('没改成：缺字段（' + a.replace('do-', '') + '）—— 面具要把「口径」和「露馅」都写上，且不能是同一句。');
        } else if (why === 'identical') {
          toast('没改成：口径与露馅写成同一句了 —— 那样这张脸什么都遮不住，引擎不接。');
        } else if (why === 'missing') {
          toast('没卸成：' + who + ' 脸上本来就没有面具（卸一件不存在的东西不叫卸）。');
        } else if (why === 'unknown') {
          toast('没改成：' + who + ' 还没有衣着登记 —— 先让引擎记下这一身，再谈换。');
        } else if (why === 'cause-scope' || why === 'bad-cause-kind' || why === 'no-cause') {
          toast('没改成：这个理由解释不了要改的那一处（' + why + '）。');
        } else {
          toast('没改成：' + why);
        }
        return;
      }
      if (r.rebroadcast === 'pending') {
        toast('改好了。但别人还当你没变 —— 让全城重新认你要靠广播，这一步本版还没做。');
      } else {
        toast('改好了。');
      }
      return;
    }
    // 打听 · 辟谣（OPV38-05，v2.651.0）：与 do-mask 同规 —— 页面零写，写发生在这层。
    //   ⚠ 四种处境分开回话：他真没听说过（target-unheard）/ 缺字段（missing-fields）/
    //     写口没接上（owner-absent）/ 引擎自己拒收（原码念）。混成一句「失败了」
    //     就等于把引擎算出来的区别又抹掉一次。
    //   ⚠ 成功也不说「全城都知道了」：`rebroadcast:'pending'` 照实说。
    if (a === 'do-probe' || a === 'do-deny') {
      e.preventDefault();
      if (!WA.probeWrite || typeof WA.probeWrite.probe !== 'function') {
        toast("暂时无法打听或澄清消息。");
        return;
      }
      const who = String(t.dataset.who || '你');
      if (t.disabled) { return; }
      t.disabled = true;
      let r = null;
      if (a === 'do-probe') {
        const target = disguiseFieldOf(t, 'ptarget', who);
        const eventRef = disguiseFieldOf(t, 'pevent', who);
        r = WA.probeWrite.probe({ asker: who, target: target, eventRef: eventRef });
      } else {
        const eventRef = disguiseFieldOf(t, 'devent', who);
        const text = disguiseFieldOf(t, 'dtext', who);
        const raw = disguiseFieldOf(t, 'daudience', who);
        const audience = raw ? raw.split(/[，,、\s]+/).filter(Boolean) : [];
        r = WA.probeWrite.deny({ who: who, eventRef: eventRef, text: text, audience: audience });
      }
      t.disabled = false;
      render();
      if (!r || r.ok !== true) {
        const why = String((r && (r.reason || r.refusal)) || 'no-return');
        if (why === 'target-unheard') {
          toast('没打听到：「' + String((r && r.target) || '他') + '」也没听说过这件事'
            + '。');
        } else if (why === 'missing-fields') {
          toast('没办成：缺字段 —— 打听要写「问谁」和「问哪件事」；否认要写「哪件事」和「怎么说」。');
        } else if (why === 'owner-absent') {
          toast('暂时记不下这条传闻。');
        } else if (why === 'disabled') {
          toast('打听与辟谣已在设置中关闭。');
        } else if (why === 'too-many-versions') {
          toast('没办成：这件事的版本已经记满了 —— 先等旧的作废，再落新的。');
        } else {
          toast('没办成：' + why);
        }
        return;
      }
      if (r.reason === 'identical') {
        toast('你手上已经是同一版 —— 没再记一遍（反复打听不该把账本撑爆）。');
      } else if (r.reason === 'probed') {
        toast('打听到了：「' + String(r.target || '他') + '」说的是「' + String(r.content || '') + '」'
          + (r.rebroadcast === 'pending' ? '。但别人暂时还当你没听说。' : '。'));
      } else if (r.reason === 'denied') {
        const told = Array.isArray(r.told) ? r.told : [];
        const ref = Array.isArray(r.refused) ? r.refused : [];
        toast('已记下你的否认'
          + (told.length ? '，并说给了 ' + told.join('、') + ' 听' : '，但没填说给谁听')
          + (ref.length ? '；' + ref.length + ' 人没记上（' + String((ref[0] && ref[0].reason) || '?') + '）' : '')
          + (r.rebroadcast === 'pending' ? '。传开还需要时间。' : '。'));
      } else {
        toast('办成了。');
      }
      return;
    }
    // 聚散 · 征用（OPV38-08，v2.651.0）：与 do-probe 同规 —— 页面零写，写发生在这层。
    //   ⚠ 截断要念：回执带 capped 时明说「只来了多少人」，否则玩家会以为人没传到。
    //   ⚠ 疏散必须给目标人数（引擎的 missing-target 就是为这件事设的）。
    if (a === 'do-assemble' || a === 'do-disperse' || a === 'do-requisition') {
      e.preventDefault();
      if (!WA.assembleWrite || typeof WA.assembleWrite.assemble !== 'function') {
        toast("暂时无法召集或遣散人手。");
        return;
      }
      const who = String(t.dataset.who || '你');
      if (t.disabled) { return; }
      t.disabled = true;
      let r = null;
      if (a === 'do-assemble') {
        const placeId = disguiseFieldOf(t, 'aplace', who);
        const add = Number(disguiseFieldOf(t, 'aadd', who));
        r = WA.assembleWrite.assemble({ placeId: placeId, add: add });
      } else if (a === 'do-disperse') {
        const placeId = disguiseFieldOf(t, 'dplace', who);
        const toRaw = disguiseFieldOf(t, 'dto', who);
        const quell = /压|压下去|镇压/.test(disguiseFieldOf(t, 'dquell', who));
        r = WA.assembleWrite.disperse({ placeId: placeId, to: toRaw === '' ? NaN : Number(toRaw), quell: quell });
      } else {
        const resourceId = disguiseFieldOf(t, 'rres', who);
        const amount = Number(disguiseFieldOf(t, 'ramt', who));
        r = WA.assembleWrite.requisition({ resourceId: resourceId, amount: amount });
      }
      t.disabled = false;
      render();
      if (!r || r.ok !== true) {
        const why = String((r && (r.reason || r.refusal)) || 'no-return');
        if (why === 'missing-place') { toast('没办成：没写去哪儿 —— 聚散都得点名一处地方。'); }
        else if (why === 'bad-amount') { toast('没办成：人数 / 数量得是一个大于 0 的数。'); }
        else if (why === 'missing-target') { toast('没办成：疏散要给**散到多少人**（不猜「散一半」）。'); }
        else if (why === 'missing-resource') { toast('没办成：要写征什么（资源 id）。'); }
        else if (why === 'owner-absent') { toast('暂时无法变更人手。'); }
        else if (why === 'disabled') { toast('这一层被关掉了—— 打开开关才谈聚散。'); }
        else { toast('没办成：' + why); }
        return;
      }
      if (r.reason === 'assembled') {
        toast(String(r.hint || '人来了。'));
      } else if (r.reason === 'dispersed') {
        toast(String(r.hint || '散了。'));
      } else if (r.reason === 'requisitioned') {
        toast(String(r.hint || '征到了。'));
      } else {
        toast('办成了。');
      }
      return;
    }
    // 预演 · 就按这个来（OPV38-10 / OPV38-11，v2.651.0）：与 do-assemble 同规 ——
    //   页面零写，写发生在这层。⚠ 预演脏了（untouched = false）要**先念**，不许混进正常回话里。
    if (a === 'do-preflight') {
      e.preventDefault();
      if (!WA.actPreflight || typeof WA.actPreflight.preflight !== 'function') {
        toast("暂时无法预演这项行动。");
        return;
      }
      if (t.disabled) { return; }
      t.disabled = true;
      const id = String(t.dataset.act || '');
      let r = null;
      try { r = WA.actPreflight.preflight(id); } catch (err) { r = null; }
      t.disabled = false;
      render();
      if (!r || r.ok !== true) {
        const why = String((r && r.reason) || 'no-return');
        if (why === 'action-not-found') { toast('没这条行动了（可能刚被结算掉）—— 预演不拿别的顶替。'); }
        else if (why === 'owner-absent') { toast('暂时无法判断能否进行这项行动。'); }
        else if (why === 'exec-absent') { toast('这次未能预演，行动没有执行。'); }
        else if (why === 'disabled') { toast('预演被关掉了—— 打开开关才谈试算。'); }
        else if (why === 'missing-action-id') { toast('要试算哪一条？这条按钮没带行动 id。'); }
        else { toast('预演没跑成：' + why); }
        return;
      }
      if (r.untouched === false) { toast('⚠ 这次预演碰了真世界（预演本该不碰世界）：读数不可信，先查这一步。'); return; }
      toast(String(r.text || '预演完了。') + (r.costText ? ' ' + String(r.costText) : ''));
      return;
    }
    if (a === 'do-setup-commit') {
      e.preventDefault();
      if (!WA.setupCommit || typeof WA.setupCommit.commit !== 'function') {
        toast("暂时无法保存计划。");
        return;
      }
      const v = (WA.actPreflight && typeof WA.actPreflight.view === 'function') ? WA.actPreflight.view() : null;
      const last = (v && v.last) ? v.last : null;
      if (!last) { toast('先「试算这一下」，再「就按这个来」—— 没预演过的方案不登记。'); return; }
      const plan = { restore: {}, save: {} };
      const acc = Array.isArray(last.accounts) ? last.accounts : [];
      acc.forEach(function (x) { if (x && x.key) plan.save[String(x.key)] = x.to; });
      if (!Object.keys(plan.save).length) {
        toast('这次预演八本账一本都不变：没有可登记的方案（空方案不入账）。');
        return;
      }
      const r = WA.setupCommit.commit(plan, {
        note: '预演：' + String(last.kind || last.actionId || ''),
        by: String(t.dataset.who || 'player')
      });
      if (!r || r.ok !== true) {
        const why = String((r && r.reason) || 'no-return');
        if (why === 'empty-plan') { toast('这份方案是空的：不登记。'); }
        else if (why === 'disabled') { toast('计划落地被关掉了。'); }
        else if (why === 'no-hash') { toast('缺指纹算法（存档的指纹口没装载）—— 不拿第二套算法顶替。'); }
        else { toast('没登记成：' + why); }
        return;
      }
      toast(String(r.text || '登记好了。'));
      return;
    }
    if (a === 'do-bargain') {
      e.preventDefault();
      const mode = String(t.dataset.mode || '');
      if (!WA.bargainSession || typeof WA.bargainSession.read !== 'function') {
        toast("暂时无法开始议价。");
        return;
      }
      if (t.disabled) { return; }
      t.disabled = true;
      // 谈崩回执的统一念法（broke 的 grudge 三态）。
      const brokeLine = function (r) {
        const g = r && r.grudge;
        if (!g) return '谈崩了，但引擎没写痕迹记录。';
        if (g.ok === true) return '谈崩了；关系账上记了一笔：「' + String(g.text || '') + '」。';
        return '谈崩了；关系账没记上（' + String(g.reason || 'unknown')
          + '）—— 钱没动，这一笔得你自己记着。';
      };
      // ①「开口谈」：从摊上当时那一条货单开一场（价与底线都在点击时重取）。
      if (mode === 'open') {
        const owner = String(t.dataset.owner || '');
        const resource = String(t.dataset.resource || '');
        if (!owner || !resource) { t.disabled = false; toast('这条货单缺摊主或货名。'); return; }
        const host = WA.mainWin || window;
        let who = '';
        try {
          const c = host.SillyTavern && typeof host.SillyTavern.getContext === 'function'
            ? host.SillyTavern.getContext() : null;
          who = c && c.name1 ? String(c.name1).trim() : '';
        } catch (err) { who = ''; }
        if (!who) { t.disabled = false; toast('读不到玩家身份，先不开口。'); return; }
        let place = '';
        try {
          const pos = WA.world && typeof WA.world.where === 'function' ? WA.world.where(who) : null;
          place = pos && pos.place ? String(pos.place) : '';
        } catch (err) { place = ''; }
        if (!place) { t.disabled = false; toast('读不到你在哪个地点，不敢把谈价接到别处的摊上。'); return; }
        let b = null;
        try { b = WA.stall && typeof WA.stall.board === 'function' ? WA.stall.board(place) : null; } catch (err) { b = null; }
        if (!b || b.ok !== true) {
          t.disabled = false;
          toast('摊板读取失败（' + String((b && b.reason) || 'no-return') + '），先不开口。');
          return;
        }
        // 重查这一条货单：摊主、货名都对得上，且摊主还在摊上。
        let listing = null;
        (Array.isArray(b.rows) ? b.rows : []).forEach(function (st) {
          if (!st || String(st.owner) !== owner || st.away) return;
          (Array.isArray(st.listings) ? st.listings : []).forEach(function (l) {
            if (l && String(l.resource) === resource) { listing = l; }
          });
        });
        if (!listing) {
          t.disabled = false; render();
          toast('这条货单不在了（摊主收摊、货卖了、或者人不在摊上）。');
          return;
        }
        const ask = Number(listing.price);
        const base = (WA.economy && typeof WA.economy.declaredBase === 'function')
          ? Number(WA.economy.declaredBase(resource)) : NaN;
        if (!isFinite(ask) || !isFinite(base)) {
          t.disabled = false;
          toast('这条货缺标价或缺底线（摊上价 ' + String(listing.price) + '），不替你砍一个没底的价。');
          return;
        }
        const r = WA.bargainSession.open({ item: resource, seller: owner, ask: ask, cost: base });
        t.disabled = false;
        if (!r || r.ok !== true) {
          toast('没开成（' + String((r && r.reason) || 'no-return') + '）。');
          return;
        }
        render();
        toast('和「' + owner + '」就「' + resource + '」开了口：标价 ' + String(r.ask)
          + '，底线 ' + String(r.cost) + '，耐心 ' + String(r.patience) + ' 格。');
        return;
      }
      // 其余三种都要 id：一律先重查这一场。
      const id = String(t.dataset.id || '');
      if (!id) { t.disabled = false; toast('这一场没有 id。'); return; }
      let fresh = null;
      try { fresh = WA.bargainSession.read({ id: id }); } catch (err) { fresh = null; }
      if (!fresh || fresh.ok !== true) {
        t.disabled = false; render();
        toast('这一场读取失败（' + String((fresh && fresh.reason) || 'no-return') + '），先不动手。');
        return;
      }
      // ②「重新谈」：谈崩是终态，重开是唯一出路（重开前再确认它确实不在谈了）。
      if (mode === 'reopen') {
        const r = WA.bargainSession.open({
          item: String(fresh.item), seller: String(fresh.seller),
          ask: Number(fresh.ask), cost: Number(fresh.cost)
        });
        t.disabled = false;
        if (!r || r.ok !== true) {
          toast('没重开成（' + String((r && r.reason) || 'no-return') + '）。');
          return;
        }
        render();
        toast('和「' + String(fresh.seller) + '」重新开始谈「' + String(fresh.item)
          + '」：耐心 ' + String(r.patience) + ' 格。');
        return;
      }
      if (fresh.state !== 'open') {
        t.disabled = false; render();
        toast('这一场已经不在谈了（它现在的状态：' + (fresh.state === 'open' ? '在谈' : '已经收了') + '）。');
        return;
      }
      // ② 价一律从**这一次重查**的引擎字段取（不认页面上的旧价）。
      let r = null;
      if (mode === 'accept') {
        // 有还价就接受它；没有还价就按当前待定价成交（引擎自己会拒 no-pending——
        //   这里不预判，把拒收码原样念出来，免得在接线层造第二个判据）。
        r = (fresh.pending === null || fresh.pending === undefined)
          ? WA.bargainSession.settle({ id: id })
          : WA.bargainSession.counter({ id: id });
      } else if (mode === 'at-cost' || mode === 'at-ask') {
        const n = Number(mode === 'at-cost' ? fresh.cost : fresh.ask);
        if (!isFinite(n) || n <= 0) {
          t.disabled = false;
          toast('这一场缺' + (mode === 'at-cost' ? '底线' : '标价') + '，不凭空给一个数。');
          return;
        }
        r = WA.bargainSession.offer({ id: id, n: n });
      } else {
        t.disabled = false;
        toast('这一步不认识（这一步的动作是「' + (mode === 'accept' ? '接价' : (mode === 'reopen' ? '重开' : (mode === 'at-cost' ? '按底线' : (mode === 'at-ask' ? '按标价' : '别的')))) + '」）。');
        return;
      }
      t.disabled = false;
      if (!r || r.ok !== true) {
        const code = (r && (r.reason || r.refusal)) || 'no-return';
        toast('没谈成（' + String(code) + '）。');
        return;
      }
      render();
      if (r.verdict === 'settled') {
        toast('成交：「' + String(r.item) + '」按 ' + String(r.price) + ' 成交'
          + (r.clamped === true
            ? '（你给的是 ' + String(r.raw) + '，引擎夹回到 [' + String(r.cost) + ', ' + String(r.ask) + '] 内 —— 夹了就是夹了）'
            : '')
          + '。');
      } else if (r.verdict === 'countered') {
        toast('卖主还价了：你出 ' + String(r.offer) + '，还到 ' + String(r.counter)
          + (r.why === 'below-cost' ? '（低于底线，只能还到底线）' : '') + '；耐心还剩 '
          + String(r.patience) + ' 格。');
      } else if (r.verdict === 'broke') {
        toast(brokeLine(r));
      } else {
        toast('世界给了一个没见过的结果（' + String(r.verdict || 'unknown') + '）。');
      }
      return;
    }
    if (a === 'draft-letter') {
      const chat = WA.store?.chatId?.();
      const row = chat && chat !== 'wa_default' && chat === t.dataset.chat && arr(state().chronicle).find(c => playerMail(c) && c.id === t.dataset.letter);
      if (!row) { render(); toast('当前聊天里没有这封口信。'); return; }
      const ta = doc.getElementById('send_textarea');
      if (!ta) { toast('没找到对话输入框'); return; }
      const subject = '给' + row.to + '的那句「' + (row.content || '') + '」';
      const line = row.from !== '你' ? row.from + '捎来的那句「' + row.content + '」，我想回一句：'
        : row.verdict === 'arrived' && row.replyText ? row.to + '回了「' + row.replyText + '」。我想说：'
        : row.verdict === 'arrived' ? subject + '已经送到。我接下来想……'
        : row.verdict === 'lost' ? subject + '没能送到。还有谁能帮我带话？'
        : row.verdict === 'intercepted' ? subject + '被人截下了。我能从哪里打听它的下落？'
        : subject + '，现在有消息了吗？';
      citeToChat(line, true); open(false); ta.focus(); return;
    }
    if (a === 'give-letter') {
      const chat = WA.store?.chatId?.();
      if (!chat || chat === 'wa_default' || chat !== t.dataset.chat) return;
      const row = arr(state().chronicle).find(c => c && c.kind === 'letter' && c.id === t.dataset.letter && c.from === '你');
      if (!row || row.verdict || !WA.appointment?.together?.('你', row.to)) { render(); toast('现在不能当面交信。'); return; }
      const ack = WA.letterPost?.deliver?.({ id: row.id, verdict: 'arrived' });
      const found = arr(state().chronicle).some(c => c && c.kind === 'letter' && c.id === row.id && c.verdict === 'arrived');
      render(); toast(ack?.ok && found ? '信已交到对方手里。' : '尚未确认送达。'); return;
    }
    if (a === 'close') open(false);
    else if (a === 'open-connect') openFull('connect');
    else if (a === 'open-settings') openFull('settings');
    else if (a === 'open-full' && devMode()) openFull('overview');
    else if (a === 'simulate') simulate(t);
  }
  let manualRequest = null;
  function simulate(btn) {
    const chat = WA.store.chatId();
    if (manualRequest?.chat === chat) return;
    const req = { chat };
    manualRequest = req;
    const show = text => { if (manualRequest === req && WA.store.chatId() === chat) say(text); };
    const retryId = btn.dataset.retry, label = btn.textContent;
    btn.disabled = true; btn.textContent = retryId ? '正在保存…' : '世界正在走…'; say('');
    Promise.resolve().then(() => retryId ? WA.backstage.retrySave(Number(retryId)) : WA.backstage?.forceSimulate()).then(async r => {
      if (r?.queued) {
        show('已排队，尚未结算。');
        if (!r.completion) return;
        r = await r.completion;
      }
      if (r?.pendingSave) {
        show('推演已完成，等待存档确认。');
        r = await r.completion;
      }
      if (r?.retryId) { render(); show('尚未保存，请检查存储空间后重试保存。'); return; }
      if (retryId && r?.reason === 'stale') { render(); show('原推演已失效，未重新推演。'); return; }
      show(r?.ok === true ? '本次推演已结算。' : ('未确认结算：' + (r?.reason || '没有回执')));
    }).catch(err => show('没走成：' + (err?.message || err)))
      .finally(() => { if (manualRequest === req) manualRequest = null; btn.disabled = false; btn.textContent = label; });
  }
  /** v2.652.0（R247）：体检入口点击 ⇒ 走 go() 这个唯一切页口（不另开跳转路径）。
   *  折叠区里的条目是 `<a data-diag="id">` 而不是 `<button data-tab="id">` 的原因：
   *  它们是「口头清单」不是页签（页签只有 10 个），但点下去仍要能看到那块读数。 */
  function diagPick(e) {
    const el = e.target && e.target.closest && e.target.closest('[data-diag]');
    if (!el) return;
    const id = el.getAttribute('data-diag');
    if (id) go(id);
  }
  function onChange(e) {
    if (e.target.dataset.wj !== 'dev') return;
    try { WA.ui && WA.ui.setDevMode && WA.ui.setDevMode(e.target.checked); } catch (err) {}
    if (e.target.checked) openFull('overview');
  }
  /**
   * v2.648.0（V37 OPV37-13）跨页搜索。
   *
   * 治什么：手札二十四页里搜一件事（比如「好感」）此前只能在「人物」页按名字过滤 ——
   *   其余二十三页**没有任何搜索**。三处假绿都能骗过读源码：
   *     ① **只搜当前页**：搜「好感」只命中你正站着的那一页，别的页明明也提到；
   *     ② **结果不分页**：一锅端地列出来，玩家不知道该去哪一页看全；
   *     ③ **空结果不说话**：搜不到就什么都不画，读者分不清「没有」与「坏了」。
   *   故本实现：**把每一页的渲染产物都过一遍**（搜的就是玩家真能看见的字，不是另造一份索引
   *   ——索引会漂移，而渲染产物不会），按页分组、每组给命中数；空结果明说「这一页都没提到」。
   *
   * 为什么用「渲染产物」而不是「数据」：数据里有而页面上没画的（比如被折叠的、被 filter 掉的）
   *   搜出来也没用 —— 玩家点进去看不见。搜的就是看得见的。
   */
  function stripText(h) {
    return String(h == null ? '' : h)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/(div|p|li|h[1-6]|section|summary|tr|button|details)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      // ⚠ 引号实体在搜索面上只需要「不挡词」：换成空格即可（不还原成引号，免得拼出假边界）。
      .replace(new RegExp('&qu' + 'ot;|&#39;', 'g'), ' ')
      .replace(/[ \t\u00a0]+/g, ' ');
  }
  /** 搜遍二十四页（页名取 TABS —— 单一真源）。返回 {q, groups, total, skipped}。 */
  function searchAll(q) {
    const raw = String(q == null ? '' : q).trim();
    const kw = raw.toLowerCase();
    if (!kw) return null;
    const s = state();
    const groups = [], skipped = [];
    let total = 0;
    TABS.forEach(function (t) {
      if (typeof PAGES[t.id] !== 'function') { skipped.push(t.label); return; }
      let html = '';
      try { html = pageWithV43(t.id, s) || ''; } catch (e) { skipped.push(t.label); return; }
      const lines = stripText(html).split('\n');
      const hits = [];
      for (let i = 0; i < lines.length && hits.length < 5; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        if (line.toLowerCase().indexOf(kw) >= 0) hits.push(line.length > 90 ? (line.slice(0, 90) + '…') : line);
      }
      if (hits.length) { groups.push({ id: t.id, label: t.label, hits: hits }); total += hits.length; }
    });
    return { q: raw, groups: groups, total: total, skipped: skipped };
  }
  function searchHtml(h) {
    if (!h || !h.groups.length) {
      return sec('搜索「' + (h ? h.q : '') + '」',
        empty('这一页都没提到「' + (h ? h.q : '') + '」。换个词试试 —— 也可能是这件事还没发生'
          + '（没发生的事这里不会编）。'
          + ((h && h.skipped && h.skipped.length) ? ('（另有 ' + h.skipped.length + ' 页这次打不开：'
            + h.skipped.join('、') + '）') : '')));
    }
    return sec('搜索「' + h.q + '」：' + h.total + ' 处，分布在 ' + h.groups.length + ' 页',
      h.groups.map(function (g) {
        return '<div class="wj-sec wj-hit-group" data-wj-hit-page="' + esc(g.id) + '">'
          + '<h3 data-wj-hit-label="1">' + esc(g.label) + '<span class="wj-hint">（' + g.hits.length + ' 处）</span></h3>'
          + g.hits.map(function (x) { return '<div class="wj-hit">' + esc(x) + '</div>'; }).join('')
          + '</div>';
      }).join(''));
  }
  function onInput(e) {
    // v2.648.0（OPV37-13）：顶部「搜全部页面」—— 每次输入重算一遍（二十四页都是纯读面，
    //   没有写盘与副作用；重绘代价远小于「搜到旧结果」的代价）。
    const kind = (e.target.dataset && e.target.dataset.wj)
      || (e.target.getAttribute ? e.target.getAttribute('data-wj') : '');
    if (kind === 'findall') { allHit = searchAll(e.target.value); render(); return; }
    if (kind !== 'find') return;
    const q = e.target.value.trim().toLowerCase();
    root.querySelectorAll('#wj-people .wj-card').forEach(c => { c.hidden = !!q && c.textContent.toLowerCase().indexOf(q) < 0; });
    root.querySelectorAll('#wj-people .wj-sec').forEach(s => { s.hidden = !s.querySelector('.wj-card:not([hidden])'); });
  }
  function trap(e) {
    if (e.key === 'Escape') { open(false); return; }
    if (e.key !== 'Tab') return;
    const f = Array.from(root.querySelectorAll('button,input,summary,[tabindex="-1"]')).filter(x => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && doc.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && doc.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
  // 手机左右滑切页（横向位移明显大于纵向才算，避免误触滚动）
  function swipe(el) {
    let x0 = 0, y0 = 0;
    el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const i = TABS.findIndex(t => t.id === pref.tab), j = i + (dx < 0 ? 1 : -1);
      if (TABS[j]) go(TABS[j].id);
    }, { passive: true });
  }

  // ── 悬浮球：接管点击 + 状态点 + 未读点 ──
  function orb() { return doc.getElementById('wa-orb'); }
  function badge() { const o = orb(); if (o) o.toggleAttribute('data-wj-new', unread(state()).any > 0 && !(root && !root.classList.contains('wj-hidden'))); }
  function hookOrb() {
    const o = orb();
    if (!o) return false;
    if (!o.__wjHooked) { o.__wjHooked = true; o.setAttribute('aria-label', '打开世界手札'); }
    // v2.542.26：手势判据从「球节点上的 pointerup」搬到「文档级 click / touchend」。
    //   真机（TauriTavern 2.4 / Android WebView 157）实测：长按能弹出主题菜单（contextmenu 到达），
    //   但球上一个 pointerdown/pointerup 都没有 ⇒ 原先只挂在 pointerup 上的开手札那条路永远不跑，
    //   用户看到的就是「点球没反应」；同一原因下 panel.js 的 pointer 拖拽/切换也一并失效。
    //   click / touchend 是浏览器兜底层，不依赖 Pointer Events 是否存在；用 600ms 去重，
    //   桌面（pointerup 先到、click 后到）不会开→关→开。
    if (!doc.__wjTapBound) {
      doc.__wjTapBound = true;
      doc.addEventListener('pointerdown', function (e) { lastDown = { x: e.clientX, y: e.clientY, at: clockWall() }; }, true);
      doc.addEventListener('touchstart', function (e) { const t = e.touches && e.touches[0]; if (t) lastDown = { x: t.clientX, y: t.clientY, at: clockWall() }; }, true);
      doc.addEventListener('pointerup', function (e) { tapOrb(e, 'pointerup'); }, false);
      // touchend 在手札弹出的同一次派发里就把合成 click 掐掉：否则 click 的命中目标会变成刚弹出的遮罩，
      // 手札会「开了立刻关」，看起来仍是没反应。
      doc.addEventListener('touchend', function (e) {
        const t = e.changedTouches && e.changedTouches[0]; if (!t) return;
        if (tapOrb({ target: e.target, clientX: t.clientX, clientY: t.clientY }, 'touchend')) { try { e.preventDefault(); } catch (err) {} }
      }, true);
      doc.addEventListener('click', function (e) { tapOrb(e, 'click'); }, true);
    }
    return true;
  }
  // 一次点击的单一入路：球本身或其子节点、位移≤5（拖拽不算点击）、600ms 内只认第一路
  function tapOrb(e, kind) {
    const t = e && e.target;
    if (!t || (t.id !== 'wa-orb' && !(t.closest && t.closest('#wa-orb')))) return false;
    const now = clockWall();
    const keyboardClick = kind === 'click' && e.detail === 0;
    if (!keyboardClick && now - lastTapAt < 600) return false;
    if (!keyboardClick && lastDown && (Math.abs(e.clientX - lastDown.x) + Math.abs(e.clientY - lastDown.y) > 5)) return false;
    lastTapAt = now; lastTapKind = kind;
    const pnl = doc.getElementById('wa-panel');
    if (pnl && !pnl.classList.contains('wa-hidden')) pnl.classList.add('wa-hidden');
    try { open(); } catch (err) { if (WA.log) WA.log('warn', 'journal: 打开手札失败', err); }
    return true;
  }
  function setBusy(v, warn) {
    busy = v; const o = orb(); if (o) o.setAttribute('data-wj-state', v ? 'busy' : (warn ? 'warn' : ''));
    const b = root && root.querySelector('.wj-busy'); if (b) b.hidden = !v;
  }
  function listen() {
    if (typeof WA.on !== 'function') return;
    WA.on('backstage:started', () => setBusy(true));
    WA.on('backstage:settled', () => { setBusy(false); badge(); render(); });
    WA.on('backstage:failed', event => { setBusy(false, true); if (event?.reason === 'store-save-failed') render(); });
    // Normal reply settlement can change mail eligibility without a backstage simulation.
    WA.on('reply:world-updated', () => { badge(); render(); });
    ['clock:changed', 'registry:changed', 'chapters:changed'].forEach(ev => WA.on(ev, () => { badge(); render(); }));
    WA.on('chat:changed', () => { baseline(); openUnread = unread(state()); badge(); render(); });   // 换聊天 = 换世界，刻度重置
  }
  // ── v2.542.25：接管不再只靠一条 60×500ms（30s）的轮询 ──
  //   现场实测（真 Chromium + 真手机 UA 跑本仓 ST）：WA.ui.mount() 到 t≈15s 才建出 #wa-orb，
  //   窗口内用户点球 → 面板照旧被人知道；但一旦建球晚于窗口（真机更慢时完全可能），
  //   hookOrb 永久失败 ⇒ 球停在 panel.js 的原行为（点开的是老面板），玩家看到的是
  //   「UI 还是老的、点了像没反应」。四条进门，任一先到都接上，接上就停：
  //     ① 事件：panel.js 建完球广播 'wa:orb-ready'（零延迟，已就绪时立刻派发）；
  //     ② 观察：MutationObserver 等 #wa-orb 进 DOM（事件早于本模块装载时的兜底）；
  //     ③ 轮询：窗口 30s → 5min（不是判据，只是最后一道保险，不承载「该不该接管」的事实）；
  //     ④ listen() 只在首次接上时跑一次（重复调用会重复订阅同一批事件）。
  let hooked = false, tries = 0;
  function tryHook() {
    if (hooked) return true;
    if (!hookOrb()) return false;
    hooked = true;
    listen();
    baseline();
    badge();
    return true;
  }
  if (typeof WA.on === 'function') WA.on('wa:orb-ready', function () { tryHook(); });
  try {
    const MO = (typeof MutationObserver !== 'undefined') ? MutationObserver
      : (typeof win !== 'undefined' && win.MutationObserver ? win.MutationObserver : null);
    if (MO && doc.body) {
      const mo = new MO(function () { if (tryHook() && mo && mo.disconnect) mo.disconnect(); });
      mo.observe(doc.body, { childList: true, subtree: true });
      if (tryHook() && mo.disconnect) mo.disconnect();
    }
  } catch (e) { /* 观察器不可用不阻断轮询那一道 */ }
  (function wait() { if (tryHook()) return; if (++tries < 600) setTimeout(wait, 500); })();

  // v2.625.0：旁路写口也要求的重绘入口。
  //   现场：手札 DOM 里的按钮只在 badge()/render() 被调过之后才存在，而 render() 只由
  //   listen() 订阅的八类事件驱动。正常回合结算发 reply:world-updated，已被覆盖；
  //   但 engines/commission.js / operations.js / aftermath.js 三个写口**一个事件都不发**
  //   ⇒ 页外直接调 commission.create() 后 items().rows 已是 1，手札仍是 0 枚按钮，
  //   玩家只能切页或关掉重开才能看见。
  //   为什么不是给写口发新事件：新事件若无人监听就是**死信号**，store 的健康分会扣分
  //   （bus.dead 口径），而引擎层也不知道 UI 装没装。改投一个**拉式**入口：写口只管叫一声，
  //   手札在这里自己决定要不要重绘（关着就什么都不做）。
  function refresh() {
    try { if (!root || root.classList.contains('wj-hidden')) return false; badge(); render(); return true; }
    catch (e) { return false; }
  }
  WA.journal = { open: open, refresh: refresh, ownsOrb: true };
})();
