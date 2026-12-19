'use strict';
/**
 * ui/pages/panel-seg-pages5.js — 面板页面渲染段体（v2.670.0 · A 方案第二阶段）
 *
 * 拆的是什么：ui/panel.js 里 renderTravelDesk / renderPortCenter / renderChapterWorkbench / renderStoryLoop / renderRetrieval / renderSupplyChain / renderNet / renderBeatCenter / renderAssistant 的函数体搬到本文件，**逐字未改**，
 *   面板侧只留一段转发（`// <<<OPV2670-PAGES5 ...>>>` 标记包住）。重组机制见 tests/panel-source.js：
 *   把标记块整段换回段体，于是引用面门禁 / 死子面读数 / 文本锚点在重组面上逐字可见 ——
 *   拆文件不该让任何判据的可见面变窄。
 *
 * 为什么拆：A 方案第二阶段（不引框架的组件化）。拆的是文件边界，不是行为：
 *   渲染结果逐字节相同，控件 id 一个没改，按钮行为仍由面板的 bindBody 统一处理。
 *
 * 依赖注入（为什么不是复制）：段体引用的 chapSplit / esc / outlineInjectPanel 是面板闭包里的东西。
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
  let chapSplit = null;
  let esc = null;
  let outlineInjectPanel = null;
  let __v38SR = null;
  let __v38TC = null;
  let beatStatusLine = null;
  let chapScopeText = null;
  function __apply() {
    chapSplit = __d.chapSplit;
    esc = __d.esc;
    outlineInjectPanel = __d.outlineInjectPanel;
    __v38SR = __d.__v38SR;
    __v38TC = __d.__v38TC;
    beatStatusLine = __d.beatStatusLine;
    chapScopeText = __d.chapScopeText;
  }
  // ══ 段体开始（原 ui/panel.js 4739–3954 行，逐字搬迁，一个字符未改）══
  function renderTravelDesk() {
    const T = WA.travelDesk;
    const ok = !!(T && typeof T.plan === 'function');
    let d = null;
    // ⚠ 必须写**全限定**名：本仓引用面（inventory 的 REF_RE）只认 `WA.ns.mem`，
    //   写成 `T.diagnose()` 会让这个**真玩家路径读数**在账本上被算成「外部零引用」。
    try { d = ok ? WA.travelDesk.diagnose() : null; } catch (e) { d = null; }
    const cfg = (d && d.cfg) ? d.cfg : null;
    return `
      <div class="wa-sec">行动与行程工作台（能不能走到 · 走多久 · 路上堵不堵 · 发一趟货）</div>
      <div class="wa-dim">（把 <b>判定口</b> 与 <b>方案面</b> 分开：这里的耗时 / 路径 / 逐段占用 / 天气折算
        <b>逐字段取自 <code>WA.world.transit()</code></b> —— 本页与本模块都<b>不重算</b>，
        故「界面预估」与「真引擎判定」结构上不可能分家（没有第二份算法可分家）。
        此刻：<b>${ok ? (cfg && cfg.enabled ? '开' : '关（关闭时三个口一律拒 desk-off）') : '模块缺席'}</b>
        ${WA.world && Array.isArray(WA.world.CHANNELS) ? '｜通道 ' + esc(WA.world.CHANNELS.join('　')) : ''}${d ? '｜动作 ' + d.actions.declared.length + ' 条（在位 ' + d.actions.live.length + '，缺 ' + d.actions.missing.length + '）' : ''}）</div>
      <div class="wa-row">
        <select id="wa-trip-ch" class="wa-input" aria-label="通道"></select>
        <input id="wa-trip-from" class="wa-input" aria-label="起点" placeholder="起点（例如：扁担巷）…"/>
        <input id="wa-trip-to" class="wa-input" aria-label="终点" placeholder="终点（例如：城南码头）…"/>
      </div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-trip-plan" title="预览这一趟（可达 / 耗时 / 路径 / 逐段容量与占用 / 天气折算；走 WA.travelDesk.plan()）">预览方案</button>
        <button class="wa-btn" id="wa-trip-verify" title="拿回带的指纹重验路况（走 verify()，不比对本页存储的任何东西）">重验路况</button>
        <button class="wa-btn" id="wa-trip-ledger" title="在途三面（走 ledger()，每行报名自己的原始记录容器）">在途三面</button>
        <button class="wa-btn" id="wa-trip-dia" title="自证面：开关 / 通道 / 动作在位 / 本进程计数与拒收桶">诊断</button>
      </div>
      <div class="wa-row">
        <input id="wa-trip-who" class="wa-input" aria-label="执行者" placeholder="执行者（出发/中止用；缺了由来源写入操作自己拒收）…"/>
        <select id="wa-trip-act" class="wa-input" aria-label="动作">
          <option value="depart">出发（带路线语义，需回带指纹）</option>
          <option value="stop">中止</option>
        </select>
        <button class="wa-btn" id="wa-trip-commit" title="把动作原样透传给来源写入操作（world.depart / world.stop）。本页不做参数校验 —— 缺什么由来源自己拒收">执行</button>
      </div>
      <div class="wa-row">
        <input id="wa-trip-stops" class="wa-input" aria-label="多站途经点" placeholder="多站：扁担巷、城南码头、北关（「、」或「,」分隔）…"/>
        <input id="wa-trip-dwell" class="wa-input wa-mini" aria-label="停留分钟" placeholder="停留分钟"/>
        <button class="wa-btn" id="wa-trip-route" title="多站路线预览（逐段耗时 / 路径 / 天气逐字段取自 WA.world.transit()，本页与模块都不重算；超段数上限如实拒收，不静默截断）">多站路线</button>
      </div>
      <div class="wa-row">
        <input id="wa-trip-meet" class="wa-input" aria-label="会合方" placeholder="会合：甲@扁担巷、乙@北关（「、」分隔；@ 后可省，省则视为已在会合地）…"/>
        <input id="wa-trip-win" class="wa-input wa-mini" aria-label="时窗小时" placeholder="时窗（小时）"/>
        <button class="wa-btn" id="wa-trip-meet-go" title="会合时窗（各方从现地出发，能否在同一地点、同一窗口内到齐；走不过去的一方如实报，不假装能到）">会合时窗</button>
      </div>
      <div class="wa-row">
        <span class="wa-dim">原始记录：<code>WA.world.transit() / depart() / stop()</code> +
          <code>WA.travelDesk.plan() / route() / meet() / ledger() / commit()</code>（本页不另存一份行程，本模块全文零 store.transact）</span>
      </div>
      <div id="wa-trip-out" class="wa-out"></div>`;
  }
  function renderPortCenter() {
    const S = WA.worldSnapshot;
    const ok = !!(S && typeof S.exportSnapshot === 'function');
    let cap = null;
    try { cap = ok ? S.catalog() : null; } catch (e) { cap = null; }
    let lib = { count: 0, max: 0 };
    try { lib = (!ok || typeof S.library !== 'function') ? lib : S.library(); } catch (e) { }
    return `
      <div class="wa-sec">世界快照与整包搬运</div>
      <div class="wa-dim">（把一个世界搬走 / 搬进来：快照 → 兼容检查 → 预览 → 导入；
        以及快照与蓝图互转）本页<b>导入默认不覆盖</b> —— 冲突键默认跳过并逐项报，
        改名或另开槽可显式选；覆盖只有勾了才发生。此刻：
        <b>${ok ? '快照面在场' : '快照面缺席'}</b>、
        快照库 <b>${lib.count}</b> / ${lib.max} 槽。</div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-wps-snap" title="出一份世界快照（白名单 17 面；密钥与宿主态剔除并逐项报出）。原始记录 WA.worldSnapshot.exportSnapshot()">出快照</button>
        <button class="wa-btn" id="wa-wps-json" title="把快照序列化成可读 JSON（带 wsVer 与 schema 版本）—— 复制走或落文件用">出 JSON</button>
        <button class="wa-btn" id="wa-wps-check" title="导入前兼容检查（格式版本 / schema 差 / 未知面 / 冲突键）—— 差异逐项列出，不做尽力而为的静默降级">兼容检查</button>
        <button class="wa-btn" id="wa-wps-preview" title="导入预览（将要新增什么 / 冲突什么 / 跳过什么）—— 原始记录 previewImport()，不写任何东西">导入预览</button>
        <button class="wa-btn" id="wa-wps-kind" title="从 JSON **形状**认出这段文本是哪一类酒馆文件（预设/世界书/正则/角色卡/美化/脚本）。酒馆导出的文件大量都是 .json，后缀一点信息量都没有；把美化当预设导入不会报错，只会静默写进错的槽位 —— 认不出就说认不出，不猜">这是哪种文件？</button>
      </div>
      <div class="wa-row">
        <select id="wa-wps-mode" class="wa-input" aria-label="导入模式">
          <option value="merge">合并进当前世界</option>
          <option value="newslot">另开槽（不碰当前世界）</option>
        </select>
        <select id="wa-wps-conf" class="wa-input" aria-label="冲突处置">
          <option value="skip">冲突：跳过（默认，不覆盖）</option>
          <option value="rename">冲突：改名进来</option>
        </select>
        <label class="wa-row"><input id="wa-wps-ovr" type="checkbox"/> 显式覆盖冲突键</label>
        <button class="wa-btn" id="wa-wps-import" title="按选定的模式与冲突策略导入。合并走 store.transact（唯一写路径）；另开槽**一格世界状态都不动**，只进快照库">导入</button>
      </div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-wps-lib" title="快照库清单（槽名 / 指纹 / 字节 / 面计数）—— 库在 localStorage，不进存档">快照库</button>
        <input id="wa-wps-slot" class="wa-input" aria-label="槽名" placeholder="槽名（取 / 删 / 装载用）"/>
        <button class="wa-btn" id="wa-wps-take" title="取一个槽的内容（回填到下面的快照文本里）">取槽</button>
        <button class="wa-btn" id="wa-wps-drop" title="删掉一个槽">删槽</button>
      </div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-wps-blue" title="快照 → 蓝图（**单向有损**：编年史 / 章节 / 拍账 / 暗流 / 回声 / 世界事实六类不承载在蓝图里，逐项报出）">快照转蓝图</button>
        <button class="wa-btn" id="wa-wps-graph" title="本局结构面能不能转成蓝图（走 worldBlueprint.exportBlueprint 的原始记录结论，不自己算）">蓝图可转？</button>
        <button class="wa-btn" id="wa-wps-round" title="导出→往返同源对照（关键面哈希对照 —— 快照指纹 vs 活世界指纹）">往返对照</button>
        <button class="wa-btn" id="wa-wps-diag" title="自证面：白名单面在场性、密钥/宿主态名单、store 与蓝图面可用性、本进程计数">诊断</button>
      </div>
      <textarea id="wa-wps-text" class="wa-ta" placeholder="粘贴快照 JSON（或点上面的按钮出 JSON / 取槽回填）…"></textarea>
      <div id="wa-wps-out" class="wa-out"></div>`;
  }
  function renderChapterWorkbench() {
    const C = WA.chapters, L = WA.beatLedger, R = WA.beatReport;
    let cur = null, hist = [];
    try {
      cur = (C && typeof C.current === 'function') ? C.current() : null;
      const s = (WA.store && typeof WA.store.get === 'function') ? WA.store.get() : null;
      hist = (s && s.chapters && Array.isArray(s.chapters.history)) ? s.chapters.history : [];
    } catch (e) { cur = null; hist = []; }
    const chapOn = !!(C && typeof C.current === 'function');
    // 本章口径读数（真源 = 拍账，不是面板累计）
    let rows = [];
    try { rows = ((L && typeof L.view === 'function') ? (L.view() || {}).rows : []) || []; } catch (e) { rows = []; }
    const sc = chapSplit(cur, rows);
    return `
      <div class="wa-sec">章节生成工作台</div>
      <div class="wa-dim">（章节从「后台概念」变成可操作流程：第几章 / 本章目标 / 还欠哪几个待补的因）
        本页<b>只读</b> —— 不写世界状态、不代落拍、不代收章。拍的原始记录是<b>拍账引擎</b>，
        章节的写入操作仍在战役页；本页只把该看的读数摆到一处。此刻：
        <b>${chapOn ? '章节面开' : '章节面缺席'}</b>、
        <b>${cur ? '当前《' + esc(cur.title || '') + '》' : '本章未开'}</b>。</div>
      <div class="wa-row">${beatStatusLine()}</div>
      <div class="wa-item"><b>当前章</b>：${cur
        ? '第 ' + esc(String(cur.no == null ? '?' : cur.no)) + ' 章 · ' + esc(cur.title || '（未命名）')
          + '　目标：' + (cur.script ? esc(String(cur.script).slice(0, 120)) : '<span class="wa-dim">未设（script 栏空）</span>')
          + '　' + chapScopeText(sc)
        : '<span class="wa-dim">本章未开（开章写入操作在战役页 · <code>WA.chapters.start</code>）</span>'}</div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-chw-open" title="开章前该看什么：上一章怎么收的 + 本章的因欠在哪 + script/notes 两栏的现场值与原始记录（开章写入操作不在本页）">开章前该看</button>
        <button class="wa-btn" id="wa-chw-cards" title="推进卡点：按住哪一拍 + 待补的因（原始记录 beatReport.buildBlock + 拍账拍序 + 生成闸门逐档）—— 只读，不代落拍">推进卡点</button>
        <button class="wa-btn" id="wa-chw-close" title="收章前欠什么：未落的拍 / 未回收的伏笔 / 来源可读性 —— 本页不提供收章按钮">收章前欠什么</button>
        <button class="wa-btn" id="wa-chw-todo" title="本章待办：按归属（世界/人物/组织）分组，逐条带来源模块与到期条件（原始记录 pendingCenter 的聚合口）">本章待办</button>
        <button class="wa-btn" id="wa-chw-history" title="章节史：最近若干章的起止与收尾注（有界 20 章）；说清是被裁剪还是真的只有这些">章节史</button>
        <button class="wa-btn" id="wa-chw-src" title="数据来源自证：六个源的在场性与启用态、各自读了几条；缺席的如实报缺">数据来源</button>
      </div>
      <div id="wa-chw-out" class="wa-out"></div>`
      // v2.231.0（优化 OPT-7）：本页 = Y2 六枚只读段 + OPT-7 大纲注入段（编辑→预览→采纳→撤销）。
      //   为什么在渲染器内部拼接、而不去改 RENDERERS 表里那一行：本仓有门禁把「页表项」
      //   与「渲染器函数」按字面锁成一对（Y2 专锁 A2b/A8）。为新增一段去动那条既有契约
      //   是不划算的；拼接在渲染器内部，两边同时成立。
      + outlineInjectPanel();
  }
  function renderStoryLoop() {
    // v2.227.0(拓展 N9):三项目剧情事件闭环。
    //   「桥在」与「整链已形成」在界面上必须分得开 —— 前者只答线接上了,后者逐笔看闭环。
    const lcfg = (WA.storyLoop && WA.storyLoop.getSettings) ? WA.storyLoop.getSettings() : null;
    const a = (WA.storyLoop && typeof WA.storyLoop.audit === 'function') ? WA.storyLoop.audit() : null;
    const cs = (WA.storyLoop && typeof WA.storyLoop.contracts === 'function') ? WA.storyLoop.contracts() : null;
    const edgeRows = (cs && cs.edges ? cs.edges : []).map(function (e) {
      return '<div class="wa-item">' + esc(e.edge) + ' — ' + esc(e.duty)
        + '<div class="wa-dim">' + (e.present ? '在场' : '缺席') + ' · 对端自报 '
        + esc(e.version === null ? '读不到' : String(e.version)) + ' · 本侧认 '
        + esc(e.expect === null ? '未登记' : String(e.expect)) + ' · '
        + (e.matched ? '已对齐' : '未对齐(' + esc(e.why) + ')') + '</div></div>';
    }).join('');
    return `
      <div class="wa-sec">事件跟进<span class="wa-dim">（更改需逐项确认）</span></div>
      <div class="wa-dim">复用出站桥 / phoneBridge 入站 / lonsha-reader。桥在 <b>不等于</b> 整链已形成 —— 逐笔看闭环。缺席 / 迟到 / 重复 / 时钟分歧一律如实报,不伪造同步成功。</div>
      <label class="wa-row"><input id="wa-sl-enabled" type="checkbox" ${(lcfg && lcfg.enabled) ? 'checked' : ''}/> 启用事件跟进</label>
      <div class="wa-row">
        <span class="wa-dim">三条边契约</span>
        <button class="wa-btn" id="wa-sl-contracts">核契约</button>
        <button class="wa-btn" id="wa-sl-audit">闭环审计</button>
        <button class="wa-btn" id="wa-sl-stat">诊断</button>
        <button class="wa-btn" id="wa-sl-reset">清零计数</button>
      </div>
      <div id="wa-sl-edges" class="wa-out">${edgeRows}</div>
      <div class="wa-row">
        <span class="wa-dim">闭环读数:${a ? esc(a.verdict) + ' · 已闭环 ' + a.closedLoops + ' / 待闭环 ' + a.unlinked + (a.dangling ? ' / 悬空 ' + a.dangling : '') : '(未加载)'}</span>
      </div>
      <div class="wa-row">
        <input id="wa-sl-cause" class="wa-input" placeholder="候选原因 id(须已在世界)"/>
        <button class="wa-btn" id="wa-sl-cand">列候选</button>
      </div>
      <div class="wa-row">
        <input id="wa-sl-op" class="wa-input" placeholder="手机操作 opId"/>
        <button class="wa-btn" id="wa-sl-confirm">确认落地</button>
        <button class="wa-btn" id="wa-sl-trace">追溯</button>
      </div>
      <div id="wa-sl-out" class="wa-out"></div>`;
  }
  function renderRetrieval() {
    // v2.228.0(拓展 N10):历史留存与检索。
    //   「查无结果」与「这件事没发生过」在界面上必须分得开 ——
    //   同样,「当前值」与「被替换的旧值」也必须分列(口径 2)。
    const rcfg = (WA.retrieval && WA.retrieval.getSettings) ? WA.retrieval.getSettings() : null;
    const a = (WA.retrieval && typeof WA.retrieval.audit === 'function') ? WA.retrieval.audit() : null;
    const cs = (WA.retrieval && typeof WA.retrieval.contracts === 'function') ? WA.retrieval.contracts() : null;
    const edgeRows = (cs && cs.edges ? cs.edges : []).map(function (e) {
      return '<div class="wa-item">' + esc(e.edge) + ' — ' + esc(e.duty)
        + '<div class="wa-dim">' + (e.present ? '在场' : '缺席') + ' · 来源 '
        + esc(e.source || '未知') + ' · ' + esc(e.why) + '</div></div>';
    }).join('');
    const g = (a && a.guardCounts) ? Object.keys(a.guardCounts).map(function (k) { return esc(k) + ' ' + a.guardCounts[k]; }).join(' / ') : '';
    return `
      <div class="wa-sec">历史留存与检索(N10)<span class="wa-dim">(OR 规则;反转不等于没发生)</span></div>
      <div class="wa-dim">因果相关 <b>或</b> 被提及,任一成立即入包。「查无结果」≠「没发生过」;被预算丢掉≠本来就没有。</div>
      <label class="wa-row"><input id="wa-rt-enabled" type="checkbox" ${(rcfg && rcfg.enabled) ? 'checked' : ''}/> 启用历史留存(关着时 buildBlock 返回空串)</label>
      <div class="wa-row">
        <span class="wa-dim">三条检索边契约</span>
        <button class="wa-btn" id="wa-rt-contracts">核契约</button>
        <button class="wa-btn" id="wa-rt-audit">看门审计</button>
        <button class="wa-btn" id="wa-rt-stat">诊断</button>
        <button class="wa-btn" id="wa-rt-reset">清零计数</button>
      </div>
      <div id="wa-rt-edges" class="wa-out">${edgeRows}</div>
      <div class="wa-row">
        <span class="wa-dim">看门读数:${a ? esc(a.verdict) + ' · 边 ' + a.presentCount + '/' + a.edgeTotal + ' · 候选 ' + a.candidates + ' · 入包 ' + a.assembled : '(未加载)'}</span>
      </div>
      <div class="wa-row">
        <input id="wa-rt-text" class="wa-input" placeholder="本轮输入(可留空:从聊天末条取)"/>
        <button class="wa-btn" id="wa-rt-cand">列候选</button>
      </div>
      <div class="wa-row">
        <input id="wa-rt-key" class="wa-input" placeholder="事实键(取全版本链)"/>
        <button class="wa-btn" id="wa-rt-history">查历史链</button>
      </div>
      <div id="wa-rt-out" class="wa-out"></div>${__v38SR()}`;
  }
  function renderSupplyChain() {
    const S = WA.supplyChain;
    const ok = !!(S && typeof S.plan === 'function');
    let d = null;
    // ⚠ 必须写**全限定**名：本仓引用面（inventory 的 REF_RE）只认 `WA.ns.mem`。
    try { d = ok ? WA.supplyChain.diagnose() : null; } catch (e) { d = null; }
    const cfg = (d && d.cfg) ? d.cfg : null;
    return `
      <div class="wa-sec">经营供应链（采购 → 运输 → 生产 → 交付：走不走得通 · 断在第几段 · 为什么断）</div>
      <div class="wa-dim">（把 <b>四段各有各的口</b> 串成<b>一条订单</b>：这里的「够不够」<b>逐字段取自来源读取方式</b>
        （<code>economy.view</code> / <code>economy.routeView</code> / <code>org.canAfford</code> / <code>economy.RECIPES</code>）——
        本页与本模块都<b>不重算</b>，故「预览」与「真引擎」结构上不可能分家。
        此刻：<b>${ok ? (cfg && cfg.enabled ? '开' : '关（关闭时四个口一律拒 chain-off）') : '模块缺席'}</b>
        ${d ? '｜段 ' + d.stages.declared.length + ' 类（在位 ' + d.stages.live.length + '，缺 ' + d.stages.missing.length + '）' : ''}）</div>
      <div class="wa-row">
        <textarea id="wa-schain-order" class="wa-input" rows="4" aria-label="订单（JSON）" placeholder='订单 JSON：{"id":"o1","stages":[{"kind":"procure","place":"码头","resource":"米","qty":3,"by":"甲"}]}…'></textarea>
      </div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-schain-plan" title="逐段检查一条订单（够不够 / 通不通 / 交得出交不出；走 WA.supplyChain.plan()）">预览编排</button>
        <button class="wa-btn" id="wa-schain-bottleneck" title="瓶颈图（只报量到的约束量与缺口，不编概率；走 bottleneck()）">瓶颈图</button>
        <button class="wa-btn" id="wa-schain-verify" title="拿回带的指纹重验约束（走 verify()，不比对本页存储的任何东西）">重验约束</button>
        <button class="wa-btn" id="wa-schain-dia" title="自证面：开关 / 段类在位 / 本进程计数与拒收桶">诊断</button>
      </div>
      <div class="wa-row">
        <input id="wa-schain-who" class="wa-input" aria-label="执行者" placeholder="执行者（缺了由来源写入操作自己拒收）…"/>
        <button class="wa-btn" id="wa-schain-commit" title="把各段原样透传给来源写入操作（economy.buy / freight.dispatch / economy.craft / org.transfer）。本页不做参数校验 —— 缺什么由来源自己拒收">执行编排</button>
      </div>
      <div class="wa-row">
        <span class="wa-dim">原始记录：<code>WA.economy.view() / routeView() / RECIPES</code> +
          <code>WA.org.canAfford()</code> + <code>WA.supplyChain.plan() / bottleneck() / verify() / commit()</code>（本页不另存一份订单，本模块全文零 store.transact）</span>
      </div>
      <div id="wa-schain-out" class="wa-out"></div>`;
  }
  function renderNet() {
    const nbcfg = (WA.worldBridge && WA.worldBridge.getSettings) ? WA.worldBridge.getSettings() : null;
    const eccfg = (WA.ecoAudit && WA.ecoAudit.getSettings) ? WA.ecoAudit.getSettings() : null;
    const nbOn = !!(nbcfg && nbcfg.enabled);
    const ecOn = !!(eccfg && eccfg.enabled);
    const on = function (v) { return v ? 'checked' : ''; };
    return `
      <div class="wa-sec">世界联网面（别人家的大事传到这里）</div>
      <div class="wa-dim">世界身份 = <b>(世界观 ID + 玩家 ID)</b> 两段派生哈希合成 ——
        半份身份一律不成签名（拿半份身份去判「是不是同一个世界」是假判据，故这里如实说缺哪一半）。
        传说只有三种走法：<b>导出</b>（编年史三类大事逐句脱敏后打包，纯读）、
        <b>导入</b>（别处的包以「听说的」身份进传说链，唯一写入口）、
        <b>转投 rumor</b>（显式落一条世界事实再起链）。<b>传说不写世界事实</b> ——
        写了它就变成「这里发生过的事」，模型下一轮会照着它推本地人物的行动。
        联网面此刻：<b>${nbOn ? '开' : '关'}</b>（关闭时导出/导入/转投三处一并拒收，读数会一直空 ——
        这与「还没传过」不是一回事）。</div>
      <label class="wa-row"><input id="wa-nb-enabled" type="checkbox" ${on(nbOn)}/> 启用世界联网面</label>
      <div class="wa-row"><input id="wa-nb-title" class="wa-input" placeholder="世界观 ID（留空回落宿主角色名）" value="${esc(nbcfg ? nbcfg.worldTitle : '')}"/><input id="wa-nb-player" class="wa-input" placeholder="玩家 ID（留空回落宿主 name1）" value="${esc(nbcfg ? nbcfg.playerName : '')}"/><button class="wa-btn" id="wa-nb-ident" title="保存两段身份（世界签名的输入；改身份会改变签名，故是显式写动作）">保存身份</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-nb-key" title="世界签名（两段派生值 + 合成哈希 + 缺哪一半）">世界签名</button><button class="wa-btn" id="wa-nb-seed" title="把当前身份与计数记进本世界的联网档案（重复执行不会再生效：同签名重复只累加计数）">落种子</button><button class="wa-btn" id="wa-nb-export" title="从编年史取「大战/大案/大人物崛起」三类，逐句脱敏后打包。脱敏剔了几句随读数给出；脱敏后什么都不剩的整条剔除（不导出空传说）">导出传说</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-nb-import" title="唯一写入口：把别处来的传说包以「听说的」身份存进传说链。同签名 = 本世界自己的回灌，硬拒收（「拒收」不是「导入了 0 条」）；档位写错的行逐条剔除并如实报数">导入传说</button><input id="wa-nb-pack" class="wa-input" placeholder="传说包 JSON（留空则用本页上一次导出的包）"/><button class="wa-btn" id="wa-nb-legends" title="收进来的传说清单（逐条标明来自哪个世界、已传开几次）">传说清单</button></div>
      <div class="wa-row"><input id="wa-nb-lg" class="wa-input" placeholder="传说 id（如 lg_1a2b3c4d_5e6f7a8b）"/><button class="wa-btn" id="wa-nb-relay" title="把这条传说落成一条世界事实、再起 rumor 链（两步独立事务）。为什么不自动转交：rumor 的链只能挂在已存在的事实键上（unknown-fact 是硬拒收），不落事实而直接起链，唯一结果是它永远传不出去；链没起成时**事实不回滚**（它确实被记下了，删掉就是篡改）">转投 rumor</button><button class="wa-btn" id="wa-nb-block" title="注入块预览（只念收进来的传说，逐条标「来自别处」—— 没有这条标注，模型会把听说的远方事当成本地既成事实写下去）">注入块</button><button class="wa-btn" id="wa-nb-stat" title="传说/已导入签名/种子三环与上限、导出脱敏与失败原因">台账</button></div>
      <div id="wa-nb-out" class="wa-out"></div>
      <div class="wa-sec">世界生态自洽审计（v2.154.0）</div>
      <div class="wa-dim">四类跨模块一致性，<b>只报不改</b>：<b>时间线</b>（排期倒挂 / 引用未来的事）、
        <b>空间</b>（同一人同时出现在两处）、<b>认知</b>（知道了他不该知道的事 —— 判据以 rumor.visibleTo 为原始记录，
        缺席时如实回落到 local-hops 并标出来）、<b>因果</b>（原因不成立 / 无因之果）。
        审计器**不参与修复**：自动改架空的正是「世界为什么自洽」这件事本身。审计器自身耗时进性能台账。
        此刻：<b>${ecOn ? '开' : '关'}</b>（关闭时不扫，读数会一直空 —— 这与「扫过没问题」不是一回事）。</div>
      <label class="wa-row"><input id="wa-ec-enabled" type="checkbox" ${on(ecOn)}/> 启用世界生态自洽审计</label>
      <div class="wa-row"><label><input id="wa-ec-tl" type="checkbox" ${on(eccfg && eccfg.timelineEnabled)}/> 时间线</label><label><input id="wa-ec-sp" type="checkbox" ${on(eccfg && eccfg.spaceEnabled)}/> 空间</label><label><input id="wa-ec-cog" type="checkbox" ${on(eccfg && eccfg.cognitionEnabled)}/> 认知</label><label><input id="wa-ec-cau" type="checkbox" ${on(eccfg && eccfg.causalEnabled)}/> 因果</label><button class="wa-btn" id="wa-ec-save" title="保存四类开关（关掉的那一类不进本次扫描，读数里如实标 off —— 不拿「没扫」冒充「没问题」）">保存类别</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-ec-sweep" title="扫一遍（唯一真入口：面板与常规巡视读的是同一份读数，不另立两套判据）">扫描</button><button class="wa-btn" id="wa-ec-issues" title="上一次的问题清单（逐条带码、类别、级别与两个读数）。行数被上限截断时如实报「还有多少条没列出来」">问题清单</button><button class="wa-btn" id="wa-ec-last" title="上一次扫描读数（四类开关状态/判据来源/截断数/没做成的小节）。从未扫过报 never-swept —— 不拿 0 条冒充「干净」">上次读数</button><button class="wa-btn" id="wa-ec-stat" title="扫描次数/问题累计/按码按类分布/降级小节">台账</button></div>
      <div id="wa-ec-out" class="wa-out"></div>`;
  }
  function renderBeatCenter() {
    const L = WA.beatLedger, R = WA.beatReport, G = WA.genGate, A = WA.planAudit;
    const ledgerOn = !!(L && typeof L.getSettings === 'function' && (L.getSettings() || {}).enabled);
    const reportOn = !!(R && typeof R.getSettings === 'function' && (R.getSettings() || {}).enabled);
    const gateOn = !!(G && typeof G.getSettings === 'function' && (G.getSettings() || {}).enabled);
    // ── 常驻读数：当前拍号 + 本章已落拍数（真源 = beatLedger.view，不是面板缓存）──
    let cur = null, tot = 0, landed = 0;
    try {
      const v = (L && typeof L.view === 'function') ? L.view() : null;
      if (v) { tot = (v.rows || []).length; landed = (v.rows || []).filter(function (r) { return r && r.status === 'landed'; }).length; }
      cur = (L && typeof L.current === 'function') ? L.current() : null;
    } catch (e) { cur = null; }
    return `
      <div class="wa-sec">拍控制中心</div>
      <div class="wa-dim">（四引擎的第一个玩家入口：现在卡在第几拍 / 上一拍被判了什么 / 为什么这一拍没过去）
        本页<b>只读</b> —— 不写世界状态、不推进拍号、不改拒收判定。拍号的原始记录是<b>拍账引擎</b>，
        面板不缓存、不代算。此刻：<b>${ledgerOn ? '拍账开' : '拍账关'}</b>、
        <b>${reportOn ? '拍回报开' : '拍回报关'}</b>、<b>${gateOn ? '闸门开' : '闸门关'}</b>。</div>
      <div class="wa-row">${beatStatusLine()}</div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-bt-view" title="当前拍 + 本幕拍序（原始记录：beatLedger.view/current —— 面板不缓存拍号）">当前拍</button>
        <button class="wa-btn" id="wa-bt-verdict" title="上一拍判定（四值 + purpose/keeps/need 明细）；没判过就说没判过，不拿空表冒充">上一拍判定</button>
        <button class="wa-btn" id="wa-bt-gates" title="四道生成闸门逐档读数：还差几轮（不是内部计数）；轮次取不到时如实报拒算">闸门卡点</button>
        <button class="wa-btn" id="wa-bt-audit" title="计划复验（只读）：复验结论与依据面三个来源的现场计数 —— 本页不提供任何写按钮">计划复验</button>
        <button class="wa-btn" id="wa-bt-blocked" title="本刻谁在卡：读四引擎的最近一次拒收理由，汇成一句话">谁在卡</button>
        <button class="wa-btn" id="wa-bt-diag" title="自证面：四个引擎与门面的在场性、各自的启用态、以及本页读到的四个库面">诊断</button>
        <button class="wa-btn" id="wa-bt-driver" title="驱动者台账（只读）：每台机制归到哪一档、凭什么。链上自动 / 路由登记 / 面板控件 / 引擎互调 / 只被诊断面读 / 没人碰。开关开着但没有驱动入口的机制，这一页才看得见">驱动者</button>
        <button class="wa-btn" id="wa-bt-driver-sw" title="切换驱动者台账总开关。关掉后这一栏不参与任何面（面板不显示、诊断面报关着）。它只影响「要不要读这份台账」，不影响任何引擎的 enabled —— 开关面归 capabilityTier 管">台账开关</button>
      </div>
      <div id="wa-bt-out" class="wa-out"></div>${__v38TC()}`;
  }
  function renderAssistant() {
    // v2.208.0（E1）：问答改为「现场检索 + 证据引用」。此处两处可见性：
    //   ① 引用区先渲染上一次**代码核对过的**引用号（不是模型自称）；
    //   ② 缺口区把「读不到 / 挡下 / 玩家视角未检索」摆出来，与「查了没有」分开。
    const st = (WA.assistant && typeof WA.assistant.stat === 'function') ? WA.assistant.stat() : null;
    const pol = (WA.assistant && WA.assistant.FACE_POLICY) ? WA.assistant.FACE_POLICY.playerDenied : [];
    return `
      <div class="wa-sec">世界助手（现场检索 + 证据引用，上帝视角）</div>
      <div class="wa-row"><input id="wa-ask-input" class="wa-input" placeholder="问世界/人物/暗流/舆情…（可追问：这是谁知道的 / 为什么变化）"/><button class="wa-btn" id="wa-ask-btn" title="按问题现场检索六面并作答，每条断言附代码核对过的引用号；没证据会说没证据">问</button></div>
      <div class="wa-row"><button class="wa-btn wa-mini" id="wa-ask-ev">只查证据（不调模型）</button>
        <span class="wa-dim" id="wa-ask-hint">${st ? ('提问 ' + st.asks + ' 次 · 有据 ' + st.cited + ' · 无据 ' + st.uncited
          + ' · 零命中 ' + st.noEvidence + (st.blindRuns ? (' · 没查全 ' + st.blindRuns) : '')
          + (st.viewFiltered ? (' · 玩家视角收窄 ' + st.viewFiltered) : '')) : ''}</span></div>
      <div id="wa-ask-out" class="wa-out"></div>
      <div id="wa-ask-cites" class="wa-out"></div>
      <div id="wa-ask-gaps" class="wa-out"></div>
      <div class="wa-dim">玩家视角下检索面会摘掉：${esc(pol.join(' / ') || '（无）')}（作者侧设定面，正文角色不该经由问答读到）</div>
      <div class="wa-sec">番外小剧场</div>
      <div class="wa-row"><input id="wa-theater-input" class="wa-input" placeholder="剧场指令（可空）…"/><button class="wa-btn" id="wa-theater-btn" title="生成与主线无关的番外/小剧场文本（不写入世界状态）">生成番外</button></div>
      <div class="wa-row"><button class="wa-btn wa-mini" id="wa-theater-insert" disabled>插入输入框</button><button class="wa-btn wa-mini" id="wa-theater-copy">复制</button></div>
      <div id="wa-theater-out" class="wa-out">${(() => {
        // v2.2.0: 剧场产出留痕（此前 wrap 零调用，产物送不出去也无人知情）
        if (!WA.theater || typeof WA.theater.stat !== 'function') return '';
        const ts = WA.theater.stat();
        if (!ts.generated && !ts.failed) return '';
        return '<span class="wa-dim">已生成 ' + ts.generated + ' 次 · 送达 ' + ts.sent + ' 次'
          + (ts.failed ? ' · 失败 ' + ts.failed : '') + (ts.sendFailed ? ' · 送达失败 ' + ts.sendFailed : '')
          + (ts.lastReason ? ' · 最近：' + esc(ts.lastReason) : '') + '</span>';
      })()}</div>`;
  }
  // ══ 段体结束 ══
  function __wrap(f) { return function () { __apply(); return f.apply(null, arguments); }; }
  WA.panelSegPages5 = {
    VERSION: VERSION,
    bind: bind,
    renderTravelDesk: __wrap(renderTravelDesk),
    renderPortCenter: __wrap(renderPortCenter),
    renderChapterWorkbench: __wrap(renderChapterWorkbench),
    renderStoryLoop: __wrap(renderStoryLoop),
    renderRetrieval: __wrap(renderRetrieval),
    renderSupplyChain: __wrap(renderSupplyChain),
    renderNet: __wrap(renderNet),
    renderBeatCenter: __wrap(renderBeatCenter),
    renderAssistant: __wrap(renderAssistant)
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('ui/pages/panel-seg-pages5', VERSION);
})();
