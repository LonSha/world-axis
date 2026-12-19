'use strict';
/**
 * ui/pages/panel-seg-pages2.js — 面板页面渲染段体（v2.670.0 · A 方案第二阶段）
 *
 * 拆的是什么：ui/panel.js 里 renderPeople / renderWorld / renderMemory 的函数体搬到本文件，**逐字未改**，
 *   面板侧只留一段转发（`// <<<OPV2670-PAGES2 ...>>>` 标记包住）。重组机制见 tests/panel-source.js：
 *   把标记块整段换回段体，于是引用面门禁 / 死子面读数 / 文本锚点在重组面上逐字可见 ——
 *   拆文件不该让任何判据的可见面变窄。
 *
 * 为什么拆：A 方案第二阶段（不引框架的组件化）。拆的是文件边界，不是行为：
 *   渲染结果逐字节相同，控件 id 一个没改，按钮行为仍由面板的 bindBody 统一处理。
 *
 * 依赖注入（为什么不是复制）：段体引用的 __devMode / __memQ / _msRefBadge / _msRefToggle / _msTs / esc / navBtn 是面板闭包里的东西。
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
  let __devMode = null;
  let __memQ = null;
  let _msRefBadge = null;
  let _msRefToggle = null;
  let _msTs = null;
  let esc = null;
  let navBtn = null;
  let __wbScan = null;
  function __apply() {
    __devMode = __d.__devMode;
    __memQ = __d.__memQ;
    _msRefBadge = __d._msRefBadge;
    _msRefToggle = __d._msRefToggle;
    _msTs = __d._msTs;
    esc = __d.esc;
    navBtn = __d.navBtn;
    __wbScan = __d.__wbScan;
  }
  // ══ 段体开始（原 ui/panel.js 1007–2251 行，逐字搬迁，一个字符未改）══
  function renderPeople() {
    // v2.231.0（拓展 EXP-1）：能力成长的开关常驻读数 ——
    //   「还没练过」与「这一面被关掉了」必须分得开（同 v2.164.0 起的惯例）。
    const trOn = !!(WA.training && WA.training.getSettings && WA.training.getSettings().enabled);
    // v2.231.0（拓展 EXP-2）：唯一物件的开关常驻读数 —— 同款纪律（「还没有物件」与
    //   「这一面被关掉了」必须分得开）。
    const grOn = !!(WA.gear && WA.gear.getSettings && WA.gear.getSettings().enabled);
    // v2.231.0（拓展 EXP-3）：持续生产的开关常驻读数 —— 同款纪律（「还没开过单」与
    //   「这一面被关掉了」必须分得开）。
    const pdOn = !!(WA.production && WA.production.getSettings && WA.production.getSettings().enabled);
    // v2.231.7（回归收口 · EXP-4 补账）：探索与地理发现的开关常驻读数 —— 同款纪律
    //   （「还没勘察过」与「这一面被关掉了」必须分得开）。
    //   本段此前**根本没有渲染**：27 个 wa-sv-* 早已登记进 UI_BINDINGS，ui/panel.js
    //   却零命中 —— 守卫表里躺着一整面僵尸登记，而「渲染了但绑定写错 id」这类断裂
    //   在这 27 个控件上永不可见（守卫表的全部意义正是拦这个）。本次把三件补齐。
    const svOn = !!(WA.survey && WA.survey.getSettings && WA.survey.getSettings().enabled);
    const s = WA.store.get();
    const relationNetworkBlock = (function () {
      try {
        if (!WA.relationTemp || typeof WA.relationTemp.network !== 'function') return '<div class=\"wa-dim\" id=\"wa-bond-network-block\">关系六型图读数不可用（engines/relation-temp.js 缺席）</div>';
        const r = WA.relationTemp.network();
        if (!r || r.ok !== true) {
          if (r && r.reason === 'bonds-disabled') return '<div class=\"wa-bond-network wa-bond-network-quiet\" id=\"wa-bond-network-block\">关系六型登记模块已关闭（不是没有关系记录）</div>';
          return '<div class=\"wa-dim\" id=\"wa-bond-network-block\">关系六型图读数不可用（' + esc(String((r && r.reason) || 'unknown')) + '）</div>';
        }
        if (r.quiet === true) return '<div class=\"wa-bond-network wa-bond-network-quiet\" id=\"wa-bond-network-block\"><div class=\"wa-dim\">' + esc(r.hint || '暂无登记在案的关系六型') + '</div></div>';
        const cfg = WA.relationTemp.getSettings ? WA.relationTemp.getSettings() : {};
        const lines = r.rows.map(function (x) {
          const typ = cfg.showTypes === false ? '结构显示已隐藏' : x.types.join('、');
          let temp = '无对应人物温度记录';
          if (x.temperature) temp = '温度 ' + x.temperature.value.toFixed(1) + '（' + x.temperature.band + '）' + (x.temperature.trust == null ? '' : ' · 信任 ' + x.temperature.trust);
          let why = '';
          if (cfg.showReason !== false) why = x.recent && x.recent.hasRecord ? (' · 最近依据：' + (x.recent.reason || '未注明原因')) : (' · 最近依据：' + ((x.recent && x.recent.reason) || '近期无事件记录'));
          return '<div class=\"wa-bond-network-line\"><b>' + esc(x.a) + ' ↔ ' + esc(x.b) + '</b>｜结构：' + esc(typ) + '｜' + esc(temp) + esc(why) + '</div>';
        }).join('');
        return '<div class=\"wa-bond-network wa-bond-network-live\" id=\"wa-bond-network-block\"><div class=\"wa-bond-network-head\">关系六型图（' + esc(String(r.rows.length)) + ' 条' + (r.player ? ' · 温度基准：' + esc(r.player) : '') + '）</div>' + lines + (r.truncated ? '<div class=\"wa-dim\">另有 ' + esc(String(r.dropped)) + ' 条登记关系未展开（本屏上限 ' + esc(String(r.cap)) + ' 条）</div>' : '') + '</div>';
      } catch (e) {
        return '<div class=\"wa-dim\" id=\"wa-bond-network-block\">关系六型图读数异常：' + esc((e && e.message) || e) + '</div>';
      }
    })();
    const reg = WA.registry.list();
    const people = Object.values(s.people);
    // v2.209.0（优化 6）：人物行带**记录锚点**（导航协议用）。
    //   键取 `people:<存档键>` —— 与 engines/history-search.js 的 mk('people', id, …) 逐字同源
    //   （那边 ref 就是存档键），于是「从检索跳过来要停的那一条」与本页这一行是同一个串。
    //   为什么保留 Object.values：面板多处（档案、观测、身份对照）消费的是值数组，
    //   改成 entries 会牵动一片与本次无关的读数；故另取一份键表，按同名配对。
const peopleIds = Object.keys(s.people);
    /** v2.209.0（优化 6）：人物行的记录键 `people:<存档键>`。
     *  按**同名**在键表里找第一条 —— 找不到就返回空（不硬编一个假键：
     *  假键会让跳转「看起来成功了」而永远定位不上）。 */
    const recKeyOf = function (name) {
      const n = String(name == null ? '' : name);
      for (let i = 0; i < peopleIds.length; i++) {
        const v = s.people[peopleIds[i]];
        if (v && String(v.name == null ? '' : v.name) === n) return 'people:' + peopleIds[i];
      }
      return '';
    };
    // v2.62.0：身份 ↔ 存档键对照表。`idStat()` 的 drifted 非空即说明
    //   「有人带着长期状态，却从未被登记过身份」——这在此前**完全不可观测**。
    const settleRows = (function () {
      const w = (s.world && typeof s.world === 'object') ? s.world : {};
      const js = (Array.isArray(w.journeys) ? w.journeys : []).filter(function (j) { return j && j.status === 'in-transit'; });
      const wx = (s.weather && Array.isArray(s.weather.rows)) ? s.weather.rows : [];
      const df = (WA.difficulty && typeof WA.difficulty.effective === 'function') ? WA.difficulty.effective() : null;
      const jLine = js.length
        ? js.slice(0, 4).map(function (j) { return esc(j.person) + ' ' + esc(j.from) + '→' + esc(j.to) + ' 剩' + j.left + '分'; }).join('；')
        : '无';
      const wLine = wx.length
        ? wx.slice(0, 4).map(function (x) { return esc(x.place) + ' ' + esc(x.kind); }).join('；')
        : '未登记';
      const dLine = !df ? '模块未装载'
        : (df.enabled ? (esc(df.resistance) + ' / ' + esc(df.stance) + ' / ' + esc(df.pace)) : '关闭（中性值，不改结算）');
      return '<div class="wa-item wa-dim">在途：' + jLine + '</div>'
        + '<div class="wa-item wa-dim">天气：' + wLine + '</div>'
        + '<div class="wa-item wa-dim">难度：' + dLine + '</div>';
    })();
    const idRows = (function () {
      if (!WA.registry || typeof WA.registry.idStat !== 'function') return '<div class="wa-item wa-dim">身份模块不可用</div>';
      const st = WA.registry.idStat();
      const ks = Object.keys(st.worldKeys || {});
      const head = '<div class="wa-item wa-dim">已绑定 ' + st.bound + ' 人 · 活动槽 ' + st.slotUsed + '/' + st.slotCapacity
        + ' · 有身份但未占本轮槽 ' + st.beyondSlots + ' 人'
        + (st.drifted ? ' · <b>身份缺失 ' + st.stateWithoutId.length + ' 人</b>（有状态无编号）' : '') + '</div>';
      // v2.91.0 O4：跨模块身份引用的悬空——**只报不删**。
      //   关系 / 量值 / 承诺三类行里的 target 是名字引用：被改名、被解除绑定、或从来
      //   没登记过时，行仍原样留着，而此前任何出口都看不见这一层。
      //   这里只给「几条 + 前几条」：给太多等于把这条读数淹掉，逐条明细走诊断页。
      const dang = (typeof WA.registry.danglingRefs === 'function') ? WA.registry.danglingRefs() : null;
      const dangRow = (dang && dang.rows)
        ? '<div class="wa-item wa-dim"><b>悬空引用 ' + dang.rows + ' 条</b>（指向未登记的名字：'
          + dang.items.slice(0, 4).map(function (x) { return esc(x.from) + '→' + esc(x.target) + '（' + esc(x.kind) + '）'; }).join('；')
          + (dang.rows > 4 ? ' 等' : '') + ' · 只报不删，确认后再改）</div>'
        : '';
      if (!ks.length) return head + dangRow;
      return head + dangRow + ks.map(function (k) {
        return '<div class="wa-item">' + esc(k) + ' → ' + (st.worldKeys[k] || '<b>未绑定</b>') + '</div>';
      }).join('');
    })();
    return `
      <details class="wa-details" style="margin:8px 0;border:1px solid rgba(255,255,255,0.08);border-radius:4px;padding:4px 8px;">
        <summary style="cursor:pointer;opacity:0.75;font-size:12px;">⚙️ 深度因果与底层人物调度机制（展开专家面板）</summary>
<div class="wa-sec">长线伏笔（承诺回收时刻）</div>
      <label class="wa-row"><input id="wa-ll-enabled" type="checkbox" ${WA.longline && WA.longline.getSettings().enabled ? 'checked' : ''}/> 启用长线伏笔提醒</label>
      <div class="wa-row"><input id="wa-ll-id" class="wa-input" placeholder="伏笔 id"/><input id="wa-ll-due" class="wa-input" placeholder="分钟（多久后应收）"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-ll-promise">设定承诺</button><button class="wa-btn" id="wa-ll-sweep">扫描欠账</button></div>
      <div id="wa-ll-out" class="wa-out"></div>
      <div class="wa-sec">资源与组织</div>
      <label class="wa-row"><input id="wa-org-enabled" type="checkbox" ${WA.org && WA.org.getSettings().enabled ? 'checked' : ''}/> 启用资源与组织</label>
      <div class="wa-row"><input id="wa-org-kind" class="wa-input" placeholder="faction 或 person"/><input id="wa-org-name" class="wa-input" placeholder="持有者"/><input id="wa-org-item" class="wa-input" placeholder="资源"/><input id="wa-org-qty" class="wa-input" placeholder="数量"/></div>
      <div class="wa-row"><input id="wa-org-to-kind" class="wa-input" placeholder="接收类型"/><input id="wa-org-to-name" class="wa-input" placeholder="接收者"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-org-grant">入库</button><button class="wa-btn" id="wa-org-transfer">转移</button><button class="wa-btn" id="wa-org-check">检查余额</button><button class="wa-btn" id="wa-org-ledger">资源账本</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-org-export" title="导出一卷流水（纯读：不挤出、不清空、不改计数）——跨会话全量对账靠它">导出流水</button><button class="wa-btn" id="wa-org-reconcile" title="把上一次导出的流水卷与本侧当前存量比对（带外 = 本侧环形已挤出、只有外来卷才核得到）">带外对账</button><button class="wa-btn" id="wa-org-climate" title="读数：当前经济气候（繁荣/平稳/衰退/动荡）与最近信号；只读 evolution.economy，不回落成「平稳」">经济风</button></div>
      <div class="wa-row"><input id="wa-org-person" class="wa-input" placeholder="成员姓名"/><input id="wa-org-role" class="wa-input" placeholder="职阶 novice/member/steward/chief 或 帮闲/管事/主事/当家"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-org-assign" title="编入名册或改任（同一人重复编入 = 改职，不叠加——「本来就是他」与「刚收进来」必须可区分）">编入</button><button class="wa-btn" id="wa-org-credit" title="记功：只记在册者，单次上限 99；够门槛只报 ready，不自动晋升（晋升是显式决策，不是记账的副作用）">记功</button><button class="wa-btn" id="wa-org-promote" title="晋升：贡献够门槛才升一阶；不够就照实报差多少——不四舍五入、不「看表现」">晋升</button><button class="wa-btn" id="wa-org-roster" title="名册：逐人职阶 / 贡献 / 欠薪 / 下一阶门槛 / 本期应付 + 当前经济风（两档同账不同词）">名册</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-org-pay" title="发薪：逐人把本期应付从势力转给本人（走 transfer——同一支笔，自动进流水与带外对账）；发不出就记欠薪，不静默减半">发薪</button><button class="wa-btn" id="wa-org-settle" title="补发欠薪：只补得起的量，余额照实留着（不把「还欠着」抹成「清了」）">补发欠薪</button><button class="wa-btn" id="wa-org-penalize" title="罚没：本人 → 势力一次 transfer 走完（不是「先 grant 再扣」两步——两步之间没有原子性，中途失败会凭空多出资源）">罚没</button></div>
      <div class="wa-row"><input id="wa-org-project" class="wa-input" placeholder="项目名（如 修堤）"/><input id="wa-org-needs" class="wa-input" placeholder="所需物资：粮100、布20"/><input id="wa-org-due" class="wa-input" placeholder="期限(可空)"/><input id="wa-org-why" class="wa-input" placeholder="欠账原因（登记欠账必填）"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-org-proj-open" title="立项目：目标 + 所需物资逐项刻数 + 发起人；同名未结项的项目拒收（并存两个同名项目，账面就答不出交付的货进了哪一个）">立项目</button><button class="wa-btn" id="wa-org-proj-deliver" title="交付：本人 → 势力一次 transfer（同一支笔，自动进流水与带外对账），并记进该项目的覆盖；只收清单上有的东西——把无关物资倒进来算进度，等于进度可伪造">交付物资</button><button class="wa-btn" id="wa-org-proj-view" title="项目读数：逐项目状态 / 需求 / 已覆盖 / 缺口 + 当前档位（精确档给刻数、叙事档给词、不可读即 unknown——不给词）">项目</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-org-proj-close" title="结项：全部覆盖才算完成；缺多少就报多少（shortfall），不把「差一点」写成「完成」">结项</button><button class="wa-btn" id="wa-org-owe" title="登记债务：谁欠谁、欠什么、为什么。没有原因字段的欠账，日后没人答得出它是怎么来的">登记欠账</button><button class="wa-btn" id="wa-org-debt-settle" title="清偿欠账：只还得起的量（债可分批），余额照实留着；走 transfer（人 → 势力），与罚没同一支笔">清偿欠账</button><button class="wa-btn" id="wa-org-debts" title="债权债务双向读数：逐条带对象与原因，不汇总成净额（净额会把「甲欠我 10 粮」与我欠甲 10 布抵成 0）">债务</button></div>
      <div id="wa-org-out" class="wa-out"></div>
      <div class="wa-sec">机会与题材配方（B6）</div>
      <div class="wa-row"><input id="wa-rec-name" class="wa-input" placeholder="配方名 urban/mystery/business/survival（留空看当前档）"/><button class="wa-btn" id="wa-rec-view" title="配方预览：装配面 + 规则冲突 + 基础事实核对结论。纯计算、不落设置——预览不改任何东西（wrote 恒为 null）">配方预览</button><button class="wa-btn" id="wa-rec-seed" title="取一条场景种子（取用制）：不调就一个字节都不进上下文；场景只含起手情形，不含人名与世界设定">取场景</button></div><button class="wa-btn" id="wa-lex-view" title="世界词汇面（只读）：这一局的货币叫什么、有哪些基准价与合法配方、判定维度是哪几个、扩展题材有哪些，以及逐条自洽（缺什么 / 核不了什么 / 哪些在沿用旧常量）。不写设置、不改世界">世界词汇</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-opp-run" title="扫描机会：把世界状态的变化收敛成「此刻可参与的窗口」（承诺逾期/项目缺口/目标互斥/情报未核实/欠账未清/因果后果到期）。到窗口末尾的在途行转「作废」，已接/已拒永不重开">扫描机会</button><button class="wa-btn" id="wa-opp-view" title="机会读数：在途窗口逐条带「涉及谁 / 窗口多久」；涉及者未记录就印未记录，不猜一个人名填上">机会读数</button></div>
      <div id="wa-rec-out" class="wa-out"></div>
      <div class="wa-sec">因果与情报</div>
      <label class="wa-row"><input id="wa-intel-enabled" type="checkbox" ${WA.intel && WA.intel.getSettings().enabled ? 'checked' : ''}/> 启用因果与情报</label>
      <div class="wa-row"><input id="wa-intel-cause" class="wa-input" placeholder="已有前因"/><input id="wa-intel-effect" class="wa-input" placeholder="结果"/></div>
      <div class="wa-row"><input id="wa-intel-person" class="wa-input" placeholder="知情人物"/><input id="wa-intel-claim" class="wa-input" placeholder="情报"/><input id="wa-intel-source" class="wa-input" placeholder="来源"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-intel-link">加因果</button><button class="wa-btn" id="wa-intel-add">加情报</button><button class="wa-btn" id="wa-intel-network" title="只读情报网；如同时填了防全知人物/事实，则转交 noesis.leakScan">情报网</button><button class="wa-btn" id="wa-intel-project" title="认知投影（只读）：这个人此刻对这一条「知道多少」。走 intel.project —— 真相只读，谁有资格听由取证档决定；无资格时**只报条数、不报内容**（「他手上有东西但看不到真相」与「他什么都没听说」是两种处境：前者会被一轮追问逼出破绽，后者不会）。查不出来与「知道得对」不许同形">查认知投影</button><button class="wa-btn" id="wa-intel-correct" title="更正：辟谣只对收到过该说法的人生效。此人从没听说过这条就报 nothing-to-correct —— 不做「更正」旁路把一条新说法塞进空脑子（那与 addIntel 是不同的口子）。旧说法标 retracted 并留痕，不删行">更正认知</button></div>
      <div id="wa-intel-out" class="wa-out"></div>
      <div class="wa-sec">防全知闸门（这个人此刻该不该知道这件事）</div>
      <label class="wa-row"><input id="wa-noe-enabled" type="checkbox" ${WA.noesis && WA.noesis.getSettings().enabled ? 'checked' : ''}/> 启用防全知闸门</label>
      <div class="wa-row"><input id="wa-noe-person" class="wa-input" placeholder="人物"/><input id="wa-noe-fact" class="wa-input" placeholder="事实 / 秘密名"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-noe-knows" title="裁决：这个人此刻该不该知道这件事。四个归因码分开报——没登记过（not-registered）/登记了但此人不知（not-holder）/人不在场（out-of-range）/时辰未到（premature），合成一个「不知」就答不出是边界没划、人不在场、还是时辰未到">裁决知情</button><button class="wa-btn" id="wa-noe-scan" title="事后泄露扫描：把「人物=秘密名」逐条核，检出有谁说出了它不该知道的事。只留痕不删文——删文是叙事决定，不是引擎决定">泄露扫描</button><button class="wa-btn" id="wa-noe-boundary" title="防全知引擎现场（几个知情面在把门 / 裁决数 / 穿帮留痕数）。穿帮数与扫描数分开报——真穿帮多要改边界，扫得勤只是用法不同">边界读数</button><button class="wa-btn" id="wa-noe-gate" title="生成前闸门：一组人物 × 一组事实，逐条答「哪些人不该知道哪些事」。只报不改正文——自动改写会把作者的笔抢走（与 E11「只报不改」同一条纪律）">生成前闸门</button><button class="wa-btn" id="wa-noe-perceive" title="感知半径：这个人此刻能否感知那个地点发生的事。三态封闭（在场 / 可达 / 不可达），不可达如实报 out-of-range——不回落成可达">感知半径</button><button class="wa-btn" id="wa-noe-duty" title="在岗闸门：此人此刻在不在这个岗上（在职 ≠ 在岗）。三态封闭——任职面缺席报「无话可说」/ 在职但被日程占住报 off-duty（等排班）/ 压根不在职报 not-in-office（走任职流程）。两码不合并，也不回落成「在岗」；只答在不在岗，不答知不知道（人下班了知道的事不会忘）">在岗闸门</button><button class="wa-btn" id="wa-noe-fidelity" title="记忆失真核查：此人手里记的是不是原版（记着 ≠ 记对）。三态封闭——传播面缺席/此人不在链上报「无话可说」/ 接到的是原版报 faithful / 接到的是被改写过的版本报 distorted 并带出改写前后的值。只报不改：更正记录是叙事决定，不是引擎决定。与「知情裁决」严格分开——人记岔了不等于他不知道">记忆失真核查</button></div>
      <div id="wa-noe-out" class="wa-out"></div>
      <div class="wa-sec">生理与照护层（带着什么状况、到哪一段、限制什么）</div>
      <label class="wa-row"><input id="wa-lfn-enabled" type="checkbox" ${WA.lifeline && WA.lifeline.getSettings().enabled ? 'checked' : ''}/> 启用生理与照护层</label>
      <div class="wa-row"><input id="wa-lfn-person" class="wa-input" placeholder="人物"/><input id="wa-lfn-cond" class="wa-input" placeholder="状况名（不是症状描述）"/></div>
      <div class="wa-row"><input id="wa-lfn-kind" class="wa-input" placeholder="类别 acute/chronic/injury/mental/neuro/trauma/disability/reproductive"/><input id="wa-lfn-limits" class="wa-input" placeholder="限制（多个用「、」：energy/sleep/cognition/sensory/mobility/social/work/medication）"/></div>
      <div class="wa-row"><input id="wa-lfn-care" class="wa-input" placeholder="照护已落账步骤（多个用「、」：triage/exam/diagnosis/treatment/monitoring/rehab/access）"/><button class="wa-btn" id="wa-lfn-register" title="登记一个病况。**这是本模块唯一的创建口**——病况只能被登记，不能被推断（零「由症状推病名」）。同名重登记必须显式 replace，不静默覆盖">登记状况</button></div>
      <div class="wa-row"><input id="wa-lfn-course" class="wa-input" placeholder="推进到哪一段 onset/progress/flare/remission/recovery/stable/longterm"/><button class="wa-btn" id="wa-lfn-advance" title="推进程段：只许沿七格**前进一格或原地**。跨格与回退一律拒收并带 from/to——「昨天病危、今天痊愈」在慢性病与创伤上是最刺眼的一种失真">推进程段</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-lfn-capacity" title="容量面（只读）：这个人此刻哪些活动受限、限到哪一档。known:false（查不到）与「无限制」严格分开——查不到不许冒充「他很健康」">容量读数</button><button class="wa-btn" id="wa-lfn-gap" title="照护缺口（只读）：按七步流程报「哪几步还没有落账」。它只答流程差，不写医疗结果——结果归别处原始记录">照护缺口</button><button class="wa-btn" id="wa-lfn-view" title="只读明细：这个人此刻带着的全部状况与程段历史。只报程段与限制，不列症状细节">看明细</button></div>
      <div id="wa-lfn-out" class="wa-out"></div>
      <div class="wa-sec">视角锁（这一笔该不该由这个视角交代）</div>
      <label class="wa-row"><input id="wa-per-enabled" type="checkbox" ${WA.perspective && WA.perspective.getSettings().enabled ? 'checked' : ''}/> 启用视角锁</label>
      <div class="wa-row"><input id="wa-per-scene" class="wa-input" placeholder="场景名（不填 = 最近登记的那一幕）"/><input id="wa-per-lens" class="wa-input" placeholder="视角五档 omniscient/first/limited/ensemble/camera"/></div>
      <div class="wa-row"><input id="wa-per-persons" class="wa-input" placeholder="视角人物（多个用「、」；camera 可空 —— 无主摄像机不是视角）"/><button class="wa-btn" id="wa-per-assign" title="登记一处场景视角。**这是本模块唯一的写入操作** —— 视角只能被登记，不能被推断。同名重登记必须显式 replace（不静默覆盖：覆盖之后没人答得出原来是哪一档）。除 camera 外，视角必须有至少一个视角人物">登记视角</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-per-current" title="当前视角（只读）：给了场景取该场景，没给则取最近登记的那一幕。一行都没有报 no-scene — **不回落成全知**（「没登记」与「随便写」是两件事）">当前视角</button><button class="wa-btn" id="wa-per-boundary" title="视角锁引擎现场（几处已登记 / 四类拒绝各多少次）。四类拒绝分开报 —— 合成一个「不许写」之后，作者就再也知道该改词表、先登记、补共视角，还是换渠道">边界读数</button></div>
      <div class="wa-row"><input id="wa-per-who" class="wa-input" placeholder="这一笔写谁"/><input id="wa-per-channel" class="wa-input" placeholder="渠道 narrator/interior/dialogue/document/flashback"/><input id="wa-per-access" class="wa-input" placeholder="取证 witnessed/perceived/inferred/exterior"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-per-allows" title="单笔裁决：这一笔能不能由当前视角交代。内心是唯一被闸死的渠道 —— 除全知外，内心只属于视角人物本人（此条任何档位下都不放宽）。不查知情面：那是防全知闸门的活，两个原始记录不可合并">单笔裁决</button><button class="wa-btn" id="wa-per-leak" title="事后扫描：在已经写进正文的笔里检出越界项（只核 written:true 的）。只留痕不删文 —— 删文是叙事决定，不是引擎决定">越界扫描</button><button class="wa-btn" id="wa-per-block" title="注入块预览：只报纪律与当前模式，不列视角人物名 —— 视角行里可能有作者预登记、尚未登场的角色，列名就是剧透">注入块预览</button></div>
      <div id="wa-per-out" class="wa-out"></div>
      <div class="wa-sec">人物生活（目标、承诺、日程）</div>
      <label class="wa-row"><input id="wa-life-enabled" type="checkbox" ${WA.life && WA.life.getSettings().enabled ? 'checked' : ''}/> 启用人物生活</label>
      <div class="wa-row"><input id="wa-life-person" class="wa-input" placeholder="人物"/><input id="wa-life-text" class="wa-input" placeholder="目标、承诺或日程"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-life-goal">加目标</button><button class="wa-btn" id="wa-life-promise">加承诺</button><button class="wa-btn" id="wa-life-schedule">加日程</button><button class="wa-btn" id="wa-life-tick">结算</button></div>
      <div id="wa-life-out" class="wa-out"></div>
      <div class="wa-sec">因果结算（原因→条件→行动→后果）</div>
      <label class="wa-row"><input id="wa-causal-enabled" type="checkbox" ${WA.causal && WA.causal.getSettings().enabled ? 'checked' : ''}/> 启用因果结算</label>
      <div class="wa-row"><input id="wa-causal-cause" class="wa-input" placeholder="已有前因（须已存在）"/><input id="wa-causal-condition" class="wa-input" placeholder="条件（可空）"/><input id="wa-causal-action" class="wa-input" placeholder="行动"/></div>
      <div class="wa-row"><input id="wa-causal-immediate" class="wa-input" placeholder="直接后果（落进世界事实）"/><input id="wa-causal-delayed" class="wa-input" placeholder="延迟后果（只排期，不到期不算发生）"/><input id="wa-causal-delayed-min" class="wa-input" placeholder="多久后(分钟)"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-causal-add">建链</button><button class="wa-btn" id="wa-causal-tick">推进一轮</button><button class="wa-btn" id="wa-causal-due">查到期</button><button class="wa-btn" id="wa-causal-classify">查状态</button></div>
      <div class="wa-row"><input id="wa-causal-id" class="wa-input" placeholder="链 id"/><input id="wa-causal-by" class="wa-input" placeholder="延期毫秒(可负)"/><button class="wa-btn" id="wa-causal-defer">延期</button><button class="wa-btn" id="wa-causal-cancel">取消</button><button class="wa-btn" id="wa-causal-settle">结算到期</button></div>
      <div class="wa-row">
  <button class="wa-btn" id="wa-causal-ripple" title="后果涟漪网（只读推导）：把单层链推成二阶网——已结算后果作为新原因被后续链引用即记一条级联边。无网如实报无涟漪，不编造。">后果涟漪网</button>
  <button class="wa-btn" id="wa-causal-endings" title="多结局分支预演（只读预演）：从当前状态把每条在途链可推演出的终态集合列全（settled/cancelled/expired），并标出有因无果的 blocked。不预测哪条会发生。">多结局预演</button>
<input id="wa-causal-trace-key" class="wa-in" placeholder="要追溯的事实键（如 causal:链id）" maxlength="120" />
<button class="wa-btn" id="wa-causal-trace" title="因果追溯图谱（只读推导）：以任一事实为轴心双向追溯——它由哪条链产出、被哪些链与回声引用、级联到哪，并标出因果跨了哪几个模块。无图谱如实报，不编造。">因果追溯图谱</button>
</div>
<div id="wa-causal-out" class="wa-out"></div>
      <div class="wa-sec">人物身份（持久 ID ↔ 存档键）</div>
      <div class="wa-row"><input id="wa-id-name" class="wa-input" placeholder="人物姓名"/><button class="wa-btn" id="wa-id-lookup">查身份</button><button class="wa-btn" id="wa-id-bindall" title="为当前聊天里已经注册、但还没有持久编号的人物补上编号（不改动任何状态）">补全已注册</button><button class="wa-btn" id="wa-id-clear" title="只解除身份绑定，不删除该人物的任何状态">解除绑定</button></div>
      <div class="wa-row"><input id="wa-id-aliasname" class="wa-input" placeholder="旧名（改名之前的名字）"/><button class="wa-btn" id="wa-id-bindalias" title="登记一条改名台账：旧名永久可解析（只增不删），于是「改过名」不再等于「断过链」。规范名须已在册（给不存在的人登记历史名 = 凭空造一个身份）；一个旧名只有一个主人；链可以深但必须有边界（超过 8 跳当场拒收）">登记旧名</button><button class="wa-btn" id="wa-id-aliasof" title="查改名：对历史名也作答——它现在是谁、经过几跳、路径是什么。查不到就说查不到（unknown-name），不替它编一个规范名">查改名</button><button class="wa-btn" id="wa-id-aliasstat" title="改名台账：几对旧名 / 涉及几人 / 最深几跳（上限 8）">改名台账</button></div>
      <div id="wa-id-out" class="wa-out"></div>
      <div class="wa-list">${idRows}</div>
      <div class="wa-sec">世界织体（地点、道路、共同日程）</div>
      <div class="wa-list">${settleRows}</div>
      <label class="wa-row"><input id="wa-world-enabled" type="checkbox" ${WA.world && WA.world.getSettings().enabled ? 'checked' : ''}/> 启用世界织体</label>
      <div class="wa-row"><input id="wa-world-place" class="wa-input" placeholder="地点名"/><input id="wa-world-parent" class="wa-input" placeholder="所属地点"/><input id="wa-world-layout" class="wa-input" placeholder="固定位置（如北门内东侧）"/><input id="wa-world-zone" class="wa-input" placeholder="时区（如 Asia/Tokyo）"/><button class="wa-btn" id="wa-world-addplace" title="登记一个地点：没登记的地方不可达（不猜「大概很近」）">登记地点</button><button class="wa-btn" id="wa-world-reach">查可到</button></div>
      <div class="wa-row"><input id="wa-world-rd-a" class="wa-input" placeholder="从"/><input id="wa-world-rd-b" class="wa-input" placeholder="到"/><input id="wa-world-rd-min" class="wa-input" placeholder="分钟"/><input id="wa-world-guide" class="wa-input" placeholder="从起点到终点的走法"/><button class="wa-btn" id="wa-world-addroad" title="登记一条道路：没登记的路走不通">登记道路</button></div>
      <div class="wa-row"><input id="wa-world-ev-title" class="wa-input" placeholder="共同日程名"/><input id="wa-world-ev-place" class="wa-input" placeholder="地点"/><button class="wa-btn" id="wa-world-addevent">登记日程</button><button class="wa-btn" id="wa-world-tick">推进日程</button><button class="wa-btn" id="wa-world-who" title="到场者只认日程证据——没依据的人不会出现在名单里">查到会人</button></div>
      <div class="wa-row"><input id="wa-world-mv-who" class="wa-input" placeholder="人物"/><input id="wa-world-mv-from" class="wa-input" placeholder="从"/><input id="wa-world-mv-to" class="wa-input" placeholder="到"/><button class="wa-btn" id="wa-world-move" title="先问路通不通，再问此人这一刻在不在别处">移动</button><button class="wa-btn" id="wa-world-canbe">能否在场</button></div>
      <div class="wa-row"><input id="wa-world-tr-ch" class="wa-input" placeholder="person / goods / message"/><button class="wa-btn" id="wa-world-transit" title="按通道判通行：人可到 / 物可到 / 消息可到分开作答；恶劣天气封锁路线（人/物不可，消息可）">判通行</button></div>
      <div class="wa-sec">场所用途与时间窗口</div>
      <div class="wa-dim">用途是**封闭集合**（business/duty/class/visit/meeting/custom）——自由文本会让「哪个用途的窗口管这一件事」永远没有答案。这里登记的是「某地某用途的开放时段」，只影响该地点的判定；没登记用途的地点仍按地点自身开闭（空白地点保持抽象）。</div>
      <div class="wa-row"><input id="wa-world-use-place" class="wa-input" placeholder="地点（留空取左侧登记地点）"/><input id="wa-world-use-kind" class="wa-input" placeholder="用途 business/duty/class/visit/meeting/custom"/><input id="wa-world-use-open" class="wa-input" placeholder="开（毫秒时刻或日期）"/><input id="wa-world-use-close" class="wa-input" placeholder="关"/></div>
      <div class="wa-row"><input id="wa-world-use-note" class="wa-input" placeholder="备注（可空，只在填了才会覆盖旧备注）"/><button class="wa-btn" id="wa-world-use-add" title="登记或更新一条用途窗口：同一地点同一用途重登记即更新；窗口容不下要办的事报 window-too-short 并回报差多少">登记用途窗口</button><button class="wa-btn" id="wa-world-use-list" title="这个地点已登记哪些用途窗口。地点没登记一律报 unknown-place——不返回空名单冒充「没有用途」">看用途窗口</button><button class="wa-btn" id="wa-world-use-win" title="某地某用途此刻生效的窗口。found:false 表示没登记该用途 ⇒ 回落到地点自身开闭">查某用途窗口</button></div>
      <div id="wa-world-use-out" class="wa-out"></div>
      <div class="wa-sec">人物行动（目标 → 候选行动 → 准入 → 执行 → 完成或失败 → 后果）</div>
      <label class="wa-row"><input id="wa-act-enabled" type="checkbox" ${WA.act && WA.act.getSettings().enabled ? 'checked' : ''}/> 启用人物行动</label>
      <div class="wa-dim">目标表达「想实现什么」（来自人物生活区的目标）；行动表达「怎么做」。<b>没有内置确认器的种类（tell/work）一律落成可见失败</b>——不凭一句话创造「已完成」。</div>
      <div class="wa-row"><input id="wa-act-person" class="wa-input" placeholder="人物（留空取人物生活区的人）"/><input id="wa-act-kind" class="wa-input" placeholder="wait/rest/move/meet/tell/work/deliver"/><input id="wa-act-text" class="wa-input" placeholder="目标来源或行动说明"/></div>
      <div class="wa-row"><input id="wa-act-with" class="wa-input" placeholder="对象（meet 的对方 / deliver 的收方）"/><input id="wa-act-item" class="wa-input" placeholder="物（deliver）"/><input id="wa-act-amount" class="wa-input wa-num" type="number" min="0" placeholder="数量"/><input id="wa-act-place" class="wa-input" placeholder="地点（可空）"/></div>
      <div class="wa-row"><input id="wa-act-from" class="wa-input" placeholder="从（move）"/><input id="wa-act-to" class="wa-input" placeholder="到（move）"/><input id="wa-act-use" class="wa-input" placeholder="用途（可空）"/><input id="wa-act-dur" class="wa-input wa-num" type="number" min="0" placeholder="时长毫秒（可空取默认）"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-act-add" title="只登记候选行动，不开工——准入是 admit 的事；目标必须是此刻仍 active 的那个（目标被撤销后挂在它下面的行动不得照常开工）">登记行动</button><button class="wa-btn" id="wa-act-admit" title="准入：问「这一刻这个人能不能开始做这件事」。判据顺序从「这件事本身」到「世界条件」，全部只读、拒收零变化">准入</button></div>
      <div class="wa-row"><input id="wa-act-id" class="wa-input" placeholder="行动 id"/><button class="wa-btn" id="wa-act-advance" title="结算所有到点的活动作（与工作流 after 链每轮自动推进同一入口）；超额者进 deferred 显式留痕，不静默跳过">结算到期</button><button class="wa-btn" id="wa-act-abort" title="中止：已消耗部分与未执行部分分别落账（spent/left 各记一格）；在途者交世界侧标成 halted，位置未知">中止</button><button class="wa-btn" id="wa-act-replan" title="受阻后改计划：旧行变 replanned 并留痕、新行指回旧行。在途者不得用本入口改道——必须先中止，否则会把真实走过的路抹成没发生">改计划</button><button class="wa-btn" id="wa-act-view" title="按状态分列，并如实带出「哪些种类没有确认器">看台账</button><button class="wa-btn" id="wa-act-verdict" title="合法不行动：判这一笔的结果属于哪一档（action/refuse/delay/status-quo）。四档不可合并——「他没动」不等于「这一轮没算」。只判定，不写世界">判结果档</button></div>
       <div id="wa-act-out" class="wa-out"></div>
       <div class="wa-sec">人物计划（目标 → 有限步数 → 受挫改选）</div>
       <label class="wa-row"><input id="wa-plan-enabled" type="checkbox" ${WA.plan && WA.plan.getSettings().enabled ? 'checked' : ''}/> 启用人物计划</label>
       <div class="wa-dim">计划只<b>展开一个已存在的 active 目标</b>（不建人、不建目标）。步骤用 〔序号(kind)文本〕 逐行写，可选 〔需要:资源×数量〕、〔前置:序号〕、〔地点:x〕、〔受阻改走:…〕。<b>受阻不等于放弃</b>——改选必须显式提交新步骤。</div>
       <div class="wa-row"><input id="wa-plan-person" class="wa-input" placeholder="人物"/><input id="wa-plan-goal" class="wa-input" placeholder="目标 id（留空取该人第一个 active 目标）"/></div>
       <div class="wa-row"><textarea id="wa-plan-steps" class="wa-input" rows="3" placeholder="0(work)去码头搬货&#10;1(work)攒够路费 前置:0 需要:银元×3&#10;2(move)搭船去乙地 前置:1 受阻改走:改走陆路"></textarea></div>
       <div class="wa-row"><button class="wa-btn" id="wa-plan-expand" title="展开为有限步数的计划：步数超上限一律拒收（too-many-steps），不静默截断；前置必须指向更小的序号（防环）">展开计划</button><button class="wa-btn" id="wa-plan-current" title="当前该做哪一步（第一个前置都已完成的 pending 步）；没有计划报 no-plan，不造一条空计划">看当前步</button><button class="wa-btn" id="wa-plan-advance" title="交出当前步并标 running——只登记「他打算做这一步」，不执行（真正开工走人物行动的准入）">登记开工</button></div>
       <div class="wa-row"><button class="wa-btn" id="wa-plan-done" title="这一步真的完成了 ⇒ 前进；全部完成 ⇒ 计划终态 done">结算完成</button><button class="wa-btn" id="wa-plan-blocked" title="这条路走不通 ⇒ 进受阻（计一次尝试，超上限报 tries-exhausted 然后停下等人决定）">结算受阻</button><button class="wa-btn" id="wa-plan-refused" title="被世界或他人拒绝 ⇒ 回到待办且不计尝试次数：拒收不是他的错">结算被拒</button></div>
       <div class="wa-row"><input id="wa-plan-reason" class="wa-input" placeholder="受阻/被拒原因（可空）"/><button class="wa-btn" id="wa-plan-candidates" title="给出被卡住的步、它声明的改选路径、仍可行的后续步与剩余次数——本模块不替调用方选">看候选</button><button class="wa-btn" id="wa-plan-view" title="整条计划逐步列出（含资源需求与受阻原因）">看计划</button><button class="wa-btn" id="wa-plan-review" title="把「已结算的事实」与「还没发生的拟稿」分开摆出（settled / draft 两栏 + asFact:false）——拟稿不得被叙述成已完成">复核拟稿</button><button class="wa-btn" id="wa-plan-abandon" title="显式放弃：留痕（已放弃的计划不删，答得出「他为什么没做成」）">放弃</button></div>
       <div class="wa-row"><button class="wa-btn" id="wa-plan-limits" title="四类限制比较（资源 / 在场 / 时间 / 知情各一码，接 org / world / noesis 三个原始记录）。未声明的一项如实报「未声明」，原始记录缺席报 «source-absent»——绝不合成一句「受阻」">看限制</button><label class="wa-row" style="display:inline-flex"><input id="wa-plan-autoadopt" type="checkbox" ${WA.plan && WA.plan.getSettings().autoAdopt ? 'checked' : ''}/> 自动采用候选</label><input id="wa-plan-adoptbudget" class="wa-input wa-num" type="number" min="0" step="1" placeholder="预算"/><button class="wa-btn" id="wa-plan-adopt" title="按显式提交的新步骤自动采用（受开关 + 每轮预算双闸）：默认关 ⇒ auto-adopt-off；超预算 ⇒ adopt-budget-exhausted。本口不生成步骤——「自动」指闸门自动，不是内容自动">采用候选</button></div>
       <div id="wa-plan-out" class="wa-out"></div>
       <div class="wa-sec">关系修复（伤害 → 道歉/补偿/守约/担保 → 结案或失败）</div>
       <label class="wa-row"><input id="wa-mend-enabled" type="checkbox" ${WA.mend && WA.mend.getSettings().enabled ? 'checked' : ''}/> 启用关系修复</label>
       <div class="wa-dim">四种手段<b>不可互相顶替</b>：道歉要对方显式接受、补偿要一笔真实转移的回执、守约要有守约证据、担保要第三方。<b>没有回执不算补偿</b>；结案改关系必须显式授权，且进度不达标一律拒收。</div>
       <div class="wa-row"><input id="wa-mend-person" class="wa-input" placeholder="当事人"/><input id="wa-mend-with" class="wa-input" placeholder="对方"/><input id="wa-mend-hurt" class="wa-input" placeholder="伤的是「什么」（必填，不能只写「他伤了我」）"/></div>
       <div class="wa-row"><button class="wa-btn" id="wa-mend-mark" title="登记一次具体伤害：伤害与「感受」分开记——情绪归情绪通道，本模块记待履行的修复条件">登记伤害</button><button class="wa-btn" id="wa-mend-id" disabled>（下方 id 框）</button></div>
       <div class="wa-row"><input id="wa-mend-id2" class="wa-input" placeholder="修复 id（登记后自动回填）"/><input id="wa-mend-acceptby" class="wa-input" placeholder="谁接受了道歉"/><input id="wa-mend-guarantor" class="wa-input" placeholder="第三方担保人"/><input id="wa-mend-evidence" class="wa-input" placeholder="证据（可空）"/></div>
       <div class="wa-row"><button class="wa-btn" id="wa-mend-apology" title="道歉：只有对方显式接受才算一步（acceptedBy 是谁接受的也是证据）">记道歉</button><button class="wa-btn" id="wa-mend-restitution" title="补偿：需要一笔真实转移的回执（receipt）——「我说我赔了」不算">记补偿</button><button class="wa-btn" id="wa-mend-keeping" title="守约：需要实际守约的证据（kept）">记守约</button><button class="wa-btn" id="wa-mend-guarantee" title="担保：担保人必须是第三方（当事人自己不算）">记担保</button></div>
       <div class="wa-row"><button class="wa-btn" id="wa-mend-view" title="进度、四格各自做了没有、还缺什么、最后的关系回执——「还差什么」必须当场可答">看修复</button><button class="wa-btn" id="wa-mend-close" title="结案：fulfilled 需要进度达标 + 显式授权改关系两件事同时成立；失败也是结果，照实留痕">结案</button><button class="wa-btn" id="wa-mend-fail" title="修复失败：一等公民，不删行——「他求过一次，被拒了」是复盘证据">判失败</button></div>
       <div id="wa-mend-out" class="wa-out"></div>
        <div class="wa-sec">能力成长（练到哪一步 · 前置 · 两制进度）</div>
        <div class="wa-dim">进度分<b>两制</b>：<b>定性阶段</b>（生疏→入门→熟练…）与<b>数值熟练度</b>。
          同一项能力建账时定死一种，两种读数各自独立 —— <b>不规定人人都有等级</b>。
          能力名必须先在<b>实体库</b>里登记过（本面只记<b>进度</b>，不建第二份能力原始记录）；
          <b>取消的训练不加进度</b>；前置未达一律拒收（不静默放行）。</div>
        <label class="wa-row"><input id="wa-tr-enabled" type="checkbox" ${trOn ? 'checked' : ''}/> 启用能力成长</label>
        <div class="wa-row"><input id="wa-tr-name" class="wa-input" placeholder="能力名（须已在实体库登记）"/>
          <input id="wa-tr-mode" class="wa-input" placeholder="进度制 stage / points（留空=stage）"/>
          <input id="wa-tr-stages" class="wa-input" placeholder="阶段名，逗号分隔（stage 制必填）"/>
          <button class="wa-btn" id="wa-tr-declare" title="建账一项能力：声明进度制与阶段名表。能力名必须已在实体库的 ability 表里（否则 entity-absent —— 本面不建第二份能力原始记录）">建账</button></div>
        <div class="wa-row"><input id="wa-tr-prereq" class="wa-input" placeholder="前置能力（可空）"/>
          <input id="wa-tr-prereqstage" class="wa-input wa-num" type="number" min="0" step="1" placeholder="前置需到第几阶"/>
          <button class="wa-btn" id="wa-tr-ables" title="能力台账（进度制 / 前置 / 阶段名表）">能力台账</button></div>
        <div class="wa-row"><input id="wa-tr-who" class="wa-input" placeholder="谁"/>
          <button class="wa-btn" id="wa-tr-practice" title="记一次有效训练：按进度制累进。前置未达 ⇒ prereq-unmet（不静默放行）">练一次</button>
          <button class="wa-btn" id="wa-tr-cancel" title="取消的训练**不加进度**（验收条款）：进 cancelled 计数，如实留痕">取消一次</button>
          <button class="wa-btn" id="wa-tr-can" title="这个人此刻够不够（按该项能力自己的进度制比门槛）—— 应用面，不是换一行描述">够不够</button>
          <input id="wa-tr-need" class="wa-input wa-num" type="number" min="0" step="1" placeholder="门槛"/></div>
        <div class="wa-row"><button class="wa-btn" id="wa-tr-progress" title="逐人进度（阶段名 / 熟练度 / 有效训练次数 / 取消次数）">看进度</button>
          <button class="wa-btn" id="wa-tr-diag" title="自证面：开关 / 两制口径 / 上限 / 声明数与进度数 / 失败原因">诊断</button></div>
        <div id="wa-tr-out" class="wa-out"></div>
        <div class="wa-sec">唯一物件（这一件在谁手上 · 还能用几次 · 修好再归还）</div>
        <div class="wa-dim">与<b>堆叠资源</b>（供需循环那一段的库存）的根本分野：这里是<b>逐件</b>的行，
          同型号两件是<b>两条</b>，各带自己的 id —— 用坏一件，另一件<b>不受影响</b>。
          物件名必须先在<b>实体库</b>的 object 表里登记过（本面只记<b>这一件的生命史</b>）；
          <b>借出即失权</b>（原持有人当场用不了）；装备槽<b>按需启用</b>（没声明的槽不收）；
          耗尽即拒收，修理<b>要材料</b>（不凭空修好）。</div>
        <label class="wa-row"><input id="wa-gr-enabled" type="checkbox" ${grOn ? 'checked' : ''}/> 启用唯一物件</label>
        <div class="wa-row"><input id="wa-gr-name" class="wa-input" placeholder="物件名（须已在实体库登记）"/>
          <input id="wa-gr-holder" class="wa-input" placeholder="持有人（可空=不在任何人手上）"/>
          <input id="wa-gr-dur" class="wa-input wa-num" type="number" min="1" step="1" placeholder="耐久（可空）"/>
          <button class="wa-btn" id="wa-gr-make" title="造一件唯一物件（每件一个 id）：同型号造两件就是两条行，各自独立损耗。物件名必须已在实体库的 object 表里">造一件</button></div>
        <div class="wa-row"><input id="wa-gr-slot" class="wa-input" placeholder="槽位名（如 手）"/>
          <button class="wa-btn" id="wa-gr-slot-add" title="声明一个装备槽（按需启用：没声明的槽 equip 会拒收 no-such-slot）">声明槽位</button>
          <button class="wa-btn" id="wa-gr-slots" title="世界已声明的槽位">看槽位</button></div>
        <div class="wa-row"><input id="wa-gr-id" class="wa-input" placeholder="物件 id（从清单里抄）"/>
          <input id="wa-gr-by" class="wa-input" placeholder="谁（留空=按当前持有人）"/>
          <input id="wa-gr-wear" class="wa-input wa-num" type="number" min="1" step="1" placeholder="本次磨损（可空=1）"/>
          <button class="wa-btn" id="wa-gr-use" title="用一次：按 id 落到**那一件**上（同型号两件分得开）。耗尽即拒收 worn-out —— 不静默当一次成功使用">用一次</button>
          <button class="wa-btn" id="wa-gr-canuse" title="这个人此刻能不能用这一件（持有 + 未耗尽），带出为什么不能">能不能用</button></div>
        <div class="wa-row"><input id="wa-gr-to" class="wa-input" placeholder="借给谁"/>
          <button class="wa-btn" id="wa-gr-lend" title="借出：原持有人**当场失去使用权**（验收条款）。这里只记「这件在谁手上」—— 不走 economy 的钱货两清">借出</button>
          <button class="wa-btn" id="wa-gr-equip" title="装备到已声明的槽位：一槽一件，被同一持有人的另一件占了 ⇒ slot-taken（要换得先脱）">装备</button>
          <button class="wa-btn" id="wa-gr-unequip" title="卸下：清空槽位，物件仍在持有人手上；没装在任何槽 ⇒ not-equipped">卸下</button></div>
        <div class="wa-row"><input id="wa-gr-mat" class="wa-input" placeholder="修理材料（如 铁）"/>
          <input id="wa-gr-amt" class="wa-input wa-num" type="number" min="1" step="1" placeholder="用量（可空=1）"/>
          <button class="wa-btn" id="wa-gr-repair" title="修理：**要材料**（取自持有人自己的资源面）。材料不足 ⇒ short-material（不凭空修好）；耐久满 ⇒ not-damaged">修理</button>
          <button class="wa-btn" id="wa-gr-list" title="逐件清单（id / 持有人 / 携带 / 槽 / 次数 / 耐久 / 修过几次）">逐件清单</button>
          <button class="wa-btn" id="wa-gr-diag" title="自证面：开关 / 三态携带 / 上限 / 槽位 / 逐件数与台账">诊断</button></div>
        <div id="wa-gr-out" class="wa-out"></div>
        <div class="wa-sec">供需循环与商路（到货 → 定价 → 成交/生产 → 时段消耗与价格响应）</div>
        <label class="wa-row"><input id="wa-eco-enabled" type="checkbox" ${WA.economy && WA.economy.getSettings().enabled ? 'checked' : ''}/> 启用供需循环</label>
        <div class="wa-dim">价格只能落在<b>许可带</b>（基础价 ± spread）内，越界一律拒收；<b>库存不为负</b>，钱不够或货不够都不改状态（拒收不是赊账）。生产只认具名配方；同一时段只能推一次，响应只影响<b>下一笔</b>。</div>
        <div class="wa-row"><input id="wa-eco-place" class="wa-input" placeholder="地点"/><input id="wa-eco-res" class="wa-input" placeholder="资源/货"/><input id="wa-eco-qty" class="wa-input wa-num" type="number" min="1" placeholder="数量"/><input id="wa-eco-base" class="wa-input wa-num" type="number" min="0" step="0.1" placeholder="基础价（首次必填）"/></div>
        <div class="wa-row"><button class="wa-btn" id="wa-eco-stock" title="到货入库：首次登记这件货必须给基础价（missing-base）——凭空的价不是价">入库</button><input id="wa-eco-price-in" class="wa-input wa-num" type="number" min="0" step="0.1" placeholder="定价"/><button class="wa-btn" id="wa-eco-price" title="定价：必须落在许可带内，越界 price-out-of-band 并带出 lo/hi（带外的价等于「这笔交易不必发生」）">定价</button><button class="wa-btn" id="wa-eco-buy" title="买：一手交钱一手交货。钱不够/货不够一律不改状态，库存不变负">买</button></div>
        <div class="wa-row"><input id="wa-eco-buyer" class="wa-input" placeholder="买主"/><input id="wa-eco-maker" class="wa-input" placeholder="生产者"/><input id="wa-eco-recipe" class="wa-input" placeholder="配方（面包/铁器）"/><input id="wa-eco-times" class="wa-input wa-num" type="number" min="1" placeholder="次数（可空取 1）"/><button class="wa-btn" id="wa-eco-craft" title="生产：配方是具名表，输入不足 short-input（带出缺什么、缺多少），够了才扣料出货">生产</button></div>
        <div class="wa-row"><input id="wa-eco-stamp" class="wa-input" placeholder="时段标记（如 D3）"/><button class="wa-btn" id="wa-eco-tick" title="时段推进：消耗 + 价格响应。同一时段只能推一次（duplicate-tick）——重复推演不得造成第二次消耗">推时段</button><button class="wa-btn" id="wa-eco-view" title="当前这一件货的库存、现价、基础价与许可带">看货</button><button class="wa-btn" id="wa-eco-shelf" title="某地货架">看货架</button></div>
        <div class="wa-row"><input id="wa-eco-route" class="wa-input" placeholder="商路 id"/><input id="wa-eco-lane" class="wa-input" placeholder="road/river/sea/rail"/><input id="wa-eco-from" class="wa-input" placeholder="从"/><input id="wa-eco-to" class="wa-input" placeholder="到"/><input id="wa-eco-cost" class="wa-input wa-num" type="number" min="0" placeholder="运费"/></div>
        <div class="wa-row"><button class="wa-btn" id="wa-eco-route-add" title="登记商路（已存在则改运费）">登记商路</button><button class="wa-btn" id="wa-eco-route-block" title="阻断：状态标记，不删行——世界仍记得有这条路，可解除后续运">阻断</button><button class="wa-btn" id="wa-eco-route-open" title="解除阻断">解除</button><button class="wa-btn" id="wa-eco-ship" title="经这条路运送：路受阻则 route-blocked，货不动（受阻可解除后续运，不消耗货）">运送</button><button class="wa-btn" id="wa-eco-routes" title="商路台账">看商路</button></div>
<div id="wa-eco-out" class="wa-out"></div>
        <div class="wa-sec">漏摊寄售（摆摊 → 挂货 → 过路人买 → 走开/收摊）</div>
        <label class="wa-row"><input id="wa-stall-enabled" type="checkbox" ${WA.stall && WA.stall.getSettings().enabled ? 'checked' : ''}/> 启用漏摊寄售</label>
        <div class="wa-dim">摊必须摆在<b>人正站着的地方</b>（否则 not-there——凭空出现的摊不认）；挂的价必须落在 economy 的<b>许可带</b>内（越界 price-out-of-band）——<b>价不是这里另开一套</b>；挂货只<b>锁</b>库存不搬走，撤货/收摊就把锁解掉；摊主走开后摊照常卖（<b>这就是它存在的理由</b>），但摊主自己改不动；摊主走远了就地收摊，并如实报出剩货（strayed）。</div>
        <div class="wa-row"><input id="wa-stall-owner" class="wa-input" placeholder="摊主"/><input id="wa-stall-place" class="wa-input" placeholder="地点"/><input id="wa-stall-sign" class="wa-input" placeholder="招牌（≤32 字，可空）"/><button class="wa-btn" id="wa-stall-lay" title="摆摊：人必须站在这个地点；一人一摊（already-laid）；总摊数有上限（stalls-full）">摆摊</button></div>
        <div class="wa-row"><input id="wa-stall-res" class="wa-input" placeholder="资源/货"/><input id="wa-stall-qty" class="wa-input wa-num" type="number" min="1" placeholder="数量"/><input id="wa-stall-price" class="wa-input wa-num" type="number" min="0" step="0.1" placeholder="单价（须在带内）"/><button class="wa-btn" id="wa-stall-list" title="挂货：价越带拒收；挂量超过手头可售则 short-stock（已挂的算在内，不重复锁）">挂货</button></div>
        <div class="wa-row"><button class="wa-btn" id="wa-stall-sign-btn" title="换招牌：超过 32 字 bad-sign；招牌没变只回 same-sign，不动台账">换招牌</button><button class="wa-btn" id="wa-stall-delist" title="撤货：锁量随行删除，货立刻回到可售">撤货</button><button class="wa-btn" id="wa-stall-view" title="这一个摊的挂货、许可带与最近三笔">看摊</button></div>
        <div class="wa-row"><input id="wa-stall-buyer" class="wa-input" placeholder="买主"/><input id="wa-stall-bqty" class="wa-input wa-num" type="number" min="1" placeholder="数量"/><button class="wa-btn" id="wa-stall-buy" title="买：摊主不在也成；买主必须站在摊所在的地方（too-far）；钱不够或挂量不够一律不改状态；抽税按整数分币，从卖家货款里扣">买</button><button class="wa-btn" id="wa-stall-board" title="某地的摊板——谁在卖、卖什么、什么价">看摊板</button></div>
        <div class="wa-row"><button class="wa-btn" id="wa-stall-away" title="走开：摊还开着，但摊主自己改不动（offline）">走开</button><button class="wa-btn" id="wa-stall-back" title="回来：只清标记，不搬货（货一直没离开 economy 的库存）">回来</button><button class="wa-btn" id="wa-stall-pack" title="收摊：剩货解回并如实报出来">收摊</button><button class="wa-btn" id="wa-stall-out-btn" title="全库读数与抽税合计">看总览</button></div>
        <div id="wa-stall-out" class="wa-out"></div>
        <div class="wa-sec">持续生产（工单跨日 · 缺料暂停 · 完工只入库一次）</div>
        <div class="wa-dim">与上面<b>即时生产</b>（economy 的「生产」按钮）的根本分野：那一笔<b>当场</b>扣料出货，
          答的是「这一刻做成了两个面包」；这里开的是<b>工单</b>，带<b>工期</b>与<b>在产状态</b> ——
          两日单<b>首日不出货</b>；料凑不齐当天那份 ⇒ 工单当场<b>暂停</b>（不静默吞天），
          补料后<b>复工</b>接着走；完工交货<b>只入库一次</b>（重试逐样跳过已入库的），并交给既有物流。
          即时生产<b>保留原意</b>，本面<b>显式启用</b>；库存原始记录仍是 economy，本面只记「这张单在产什么」。</div>
        <label class="wa-row"><input id="wa-pd-enabled" type="checkbox" ${pdOn ? 'checked' : ''}/> 启用持续生产</label>
        <div class="wa-row"><input id="wa-pd-fac" class="wa-input" placeholder="设施名（如 面包坊）"/>
          <input id="wa-pd-slots" class="wa-input wa-num" type="number" min="1" step="1" placeholder="工位数（可空=1）"/>
          <button class="wa-btn" id="wa-pd-fac-add" title="声明一个生产设施（按需启用：没声明的设施上开不出工单 —— no-such-facility，不静默收下一张自造设施上的单）">声明设施</button>
          <button class="wa-btn" id="wa-pd-facs" title="设施 / 工位数 / 此刻在产单数">看设施</button></div>
        <div class="wa-row"><input id="wa-pd-recipe" class="wa-input" placeholder="配方（须已在配方表里）"/>
          <input id="wa-pd-qty" class="wa-input wa-num" type="number" min="1" step="1" placeholder="产量（可空=1）"/>
          <input id="wa-pd-days" class="wa-input wa-num" type="number" min="1" step="1" placeholder="工期/天（可空=1）"/>
          <input id="wa-pd-by" class="wa-input" placeholder="开工者"/>
          <button class="wa-btn" id="wa-pd-open" title="开工单：跨日运行，产出要等工期走完再由「交货」入库。设施上的未完结单数不得超工位数（facility-full —— 工位不超卖）">开工单</button></div>
        <div class="wa-row"><input id="wa-pd-id" class="wa-input" placeholder="工单 id（从清单里抄）"/>
          <input id="wa-pd-place" class="wa-input" placeholder="产出地点（可空=开工单时的地点）"/>
          <button class="wa-btn" id="wa-pd-advance" title="推进工期：逐日消耗当天那一份料（先吃预留池、再吃开工者手头）。哪一天凑不出 ⇒ 当场转 paused 并如实报缺哪样缺多少（不静默吞天）">推一天</button>
          <button class="wa-btn" id="wa-pd-pause" title="停工（显式）：running → paused，不推进工期">停工</button>
          <button class="wa-btn" id="wa-pd-resume" title="复工：paused → running，接着走。已经在跑的单调它是无操作，不报错">复工</button></div>
        <div class="wa-row"><input id="wa-pd-mat" class="wa-input" placeholder="料名"/>
          <input id="wa-pd-amt" class="wa-input wa-num" type="number" min="1" step="1" placeholder="用量（可空=1）"/>
          <button class="wa-btn" id="wa-pd-resupply" title="预留料：把这批料从开工者手里扣进本单自己的预留池（手里不够 ⇒ short-input，不赊账）">补料</button>
          <input id="wa-pd-who" class="wa-input" placeholder="排班：谁"/>
          <input id="wa-pd-shift" class="wa-input" placeholder="时段（可空=day）"/>
          <button class="wa-btn" id="wa-pd-staff" title="排班：同一个人同一时段不能被两张未完结工单同时占用（shift-conflict —— 人不能同时在两个工位上）">排班</button></div>
        <div class="wa-row"><input id="wa-pd-route" class="wa-input" placeholder="商路 id（可空=只入库不发货）"/>
          <button class="wa-btn" id="wa-pd-deliver" title="交货：完工后**只入库一次**（走 economy 库存原始记录）。再交一次 ⇒ order-delivered；工期没走完 ⇒ not-done（两日单首日不出货）">交货</button>
          <button class="wa-btn" id="wa-pd-cancel" title="取消：预留池里剩下的料退回开工者手里（不吞料），已推进的天数如实保留（不假装没发生）">取消</button></div>
        <div class="wa-row"><button class="wa-btn" id="wa-pd-list" title="工单清单（配方 / 产量 / 工期 / 已推进 / 状态 / 设施 / 班次 / 预留池 / 已入库账）">工单清单</button>
          <button class="wa-btn" id="wa-pd-view" title="设施容量与在产单数（谁占着哪个工位）">看在产</button>
          <button class="wa-btn" id="wa-pd-diag" title="自证面：开关 / 状态封闭集 / 上限 / 设施数与在产数 / 失败原因">诊断</button></div>
        <div id="wa-pd-out" class="wa-out"></div>
        <div class="wa-sec">探索与地理发现（声明勘察点 → 出发 → 逐日推进 → 认知分档）</div>
        <div class="wa-dim">与世界织体（地点与道路的登记）的分野：那边记「世界有什么」，本面记<b>谁知道了什么</b>。
          勘察点必须挂在<b>已登记地点</b>上（本面不发明地点）；勘察者与勘察点之间<b>必须有登记道路</b>（未登记的路走不通）；
          <b>认知只记在勘察者本人身上</b>；转述最高只到<b>听说过</b>（听说与亲历不是一件事）；
          <b>未发现的地点只报条数、绝不列名</b>。</div>
        <label class="wa-row"><input id="wa-sv-enabled" type="checkbox" ${svOn ? 'checked' : ''}/> 启用探索与地理发现</label>
        <div class="wa-row"><input id="wa-sv-spot" class="wa-input" placeholder="勘察点名（如 旧矿洞口）"/>
          <input id="wa-sv-place" class="wa-input" placeholder="所在地点（须已登记，可空=同名）"/>
          <input id="wa-sv-days" class="wa-input wa-num" type="number" min="1" step="1" placeholder="往返天数（可空=1）"/>
          <button class="wa-btn" id="wa-sv-spot-add" title="声明一个可勘察点：它必须对应一个已登记地点（否则 unknown-place —— 本面不发明地点，只声明「这个地点上有可勘察的东西」）">声明勘察点</button>
          <button class="wa-btn" id="wa-sv-spots" title="已声明的勘察点（名称 / 所在地点 / 往返天数）">看勘察点</button></div>
        <div class="wa-row"><input id="wa-sv-who" class="wa-input" placeholder="勘察者"/>
          <input id="wa-sv-from" class="wa-input" placeholder="出发地（可空=此人当前所在地）"/>
          <button class="wa-btn" id="wa-sv-survey" title="出发勘察（跨日运行）：勘察者必须在册、勘察点必须已声明、两地之间必须有登记道路（no-road —— 未登记的路走不通，本面不造路）">出发勘察</button></div>
        <div class="wa-row"><input id="wa-sv-id" class="wa-input" placeholder="勘察单 id（从清单里抄，可空=全部在途）"/>
          <button class="wa-btn" id="wa-sv-advance" title="推一天：逐日消耗一份补给（先判后动，不够就一格都不扣），走满天数 ⇒ arrived 并把勘察者本人对该地的认知升到亲历。缺补给 ⇒ 当场暂停并如实报缺多少（不静默吞天）">推一天</button>
          <input id="wa-sv-supply" class="wa-input wa-num" type="number" min="1" step="1" placeholder="补给量（可空=1）"/>
          <button class="wa-btn" id="wa-sv-resupply" title="补补给：从勘察者手里扣进本单补给池（手里不够 ⇒ short-supply，不赊账）">补补给</button></div>
        <div class="wa-row"><button class="wa-btn" id="wa-sv-pause" title="停工（显式）：在途 → 暂停，不推进天数">停工</button>
          <button class="wa-btn" id="wa-sv-resume" title="复工：暂停 → 在途。已经在走的单叫它是无操作，不报错">复工</button>
          <button class="wa-btn" id="wa-sv-halt" title="中止：停在 halted，已消耗的补给不退、已走的天数如实保留（不假装没发生）">中止</button></div>
        <div class="wa-row"><input id="wa-sv-to" class="wa-input" placeholder="转述给谁"/>
          <button class="wa-btn" id="wa-sv-report" title="转述：把「甲知道的某地」告诉乙 —— 最高只到「听说过」，绝不到亲历。说的人自己都不知道 ⇒ not-known（不是「传了个不确定的消息」，是「没有这回事」）">转述</button>
          <input id="wa-sv-place2" class="wa-input" placeholder="确认：地点"/>
          <button class="wa-btn" id="wa-sv-confirm" title="确认亲历：把某人对某地的认知升到 confirmed —— 必须已有认知或显式在场，不能凭空确认（亲历要有亲历的样子）">确认亲历</button></div>
        <div class="wa-row"><button class="wa-btn" id="wa-sv-knows" title="这个人对这个地点知道到什么程度（不知道 / 听说过 / 亲历）—— 唯一的认知判据口">查认知</button>
          <button class="wa-btn" id="wa-sv-routes" title="他能说出名字的地点，以及他走得到哪些路（一条路两端他都知道，才算他说得出走向）">他能说出哪些路</button>
          <button class="wa-btn" id="wa-sv-fog" title="遮罩面 —— 只报「还有几处没探明」，未发现的地点绝不出现在读数里（带了名字就等于没遮）">遮罩面</button></div>
        <div class="wa-row"><button class="wa-btn" id="wa-sv-list" title="勘察单清单（谁 / 从哪到哪 / 走到第几天 / 状态 / 剩余补给 / 暂停原因）">勘察单清单</button>
          <button class="wa-btn" id="wa-sv-view" title="开关 / 认知分档 / 上限 / 勘察点数与在途数">看总览</button>
          <button class="wa-btn" id="wa-sv-diag" title="自证面：开关 / 认知封闭集 / 上限 / 声明数与认知数 / 失败原因">诊断</button></div>
        <div id="wa-sv-out" class="wa-out"></div>
        <div class="wa-sec">组织制度（建档 → 设职 → 任免 → 批准链 → 交接）</div>
        <label class="wa-row"><input id="wa-inst-enabled" type="checkbox" ${WA.inst && WA.inst.getSettings().enabled ? 'checked' : ''}/> 启用组织制度</label>
        <div class="wa-dim">权限是<b>具名表</b>（approve/grant/hire/punish），自造权限一律拒收；<b>无职不任</b>、<b>一职一人</b>（换人要显式）；<b>没人能批的事不许挂起</b>；交接必须写明在途项目与旧承诺，<b>不因换人自动作废</b>。</div>
        <div class="wa-row"><input id="wa-inst-org" class="wa-input" placeholder="组织 id"/><input id="wa-inst-kind" class="wa-input" placeholder="公司/学校/家族/帮派/机关"/><input id="wa-inst-name" class="wa-input" placeholder="显示名（可空）"/><button class="wa-btn" id="wa-inst-charter" title="建档：一个组织一个 kind；重复建档须显式 replace">建档</button></div>
        <div class="wa-row"><input id="wa-inst-post" class="wa-input" placeholder="职位名"/><input id="wa-inst-perms" class="wa-input" placeholder="权限（逗号分隔：approve,grant）"/><button class="wa-btn" id="wa-inst-setpost" title="设职：权限必须落在具名权限表内——自造权限等于自造权力，下一任接不了手">设职</button></div>
        <div class="wa-row"><input id="wa-inst-person" class="wa-input" placeholder="人"/><label class="wa-row"><input id="wa-inst-replace" type="checkbox"/> 显式换人</label><button class="wa-btn" id="wa-inst-assign" title="任职：职位必须先存在；同职只一人，换人必须勾选显式换人">任职</button><button class="wa-btn" id="wa-inst-vacate" title="离任：必须写明理由（resigned/dismissed/succeeded）">离任</button></div>
        <div class="wa-row"><input id="wa-inst-why" class="wa-input" placeholder="离任理由"/><input id="wa-inst-from" class="wa-input" placeholder="交接：从"/><input id="wa-inst-to" class="wa-input" placeholder="交接：到"/><input id="wa-inst-projects" class="wa-input wa-num" type="number" min="0" placeholder="在途项目数"/><input id="wa-inst-oaths" class="wa-input wa-num" type="number" min="0" placeholder="旧承诺数"/><button class="wa-btn" id="wa-inst-succeed" title="交接：必须写明在途项目数与旧承诺数——不写明就拒收，而不是默认归零">登记交接</button></div>
        <div class="wa-row"><input id="wa-inst-dec" class="wa-input" placeholder="待批事项"/><input id="wa-inst-needs" class="wa-input" placeholder="需要的权限（默认 approve）"/><button class="wa-btn" id="wa-inst-propose" title="提一项待批：若需要的权限无人持有，一律拒收——挂起等于永远办不了">提交待批</button></div>
        <div class="wa-row"><input id="wa-inst-dec2" class="wa-input" placeholder="决策 id"/><input id="wa-inst-by" class="wa-input" placeholder="批准人"/><button class="wa-btn" id="wa-inst-approve" title="批准：批准者本人必须持有 approve——批准不是「谁点一下都行」">批准</button><button class="wa-btn" id="wa-inst-reject" title="否决：同样要有批准权">否决</button></div>
        <div class="wa-row"><input id="wa-inst-breach" class="wa-input" placeholder="违约事项"/><input id="wa-inst-penalty" class="wa-input" placeholder="罚则（必填，本模块不自行判罚）"/><button class="wa-btn" id="wa-inst-mark-breach" title="违约：必须写明罚则">记违约</button><input id="wa-inst-br2" class="wa-input" placeholder="违约 id"/><input id="wa-inst-evidence" class="wa-input" placeholder="结案依据"/><button class="wa-btn" id="wa-inst-settle" title="违约结案：必须有据">结案</button></div>
        <div class="wa-row"><button class="wa-btn" id="wa-inst-view" title="职位/在任者/权限/待批数/未结违约/交接记录">看组织</button><button class="wa-btn" id="wa-inst-out-btn" title="全库读数">看总览</button></div>
        <div id="wa-inst-out" class="wa-out"></div>
        <div class="wa-sec">调查卷宗（立案 → 举证 → 对质 → 定案或未决）</div>
        <label class="wa-row"><input id="wa-probe-enabled" type="checkbox" ${WA.probe && WA.probe.getSettings().enabled ? 'checked' : ''}/> 启用调查卷宗</label>
        <div class="wa-dim">立案<b>至少两条假说</b>（只有一个可能性的不是调查，是通知）；来源必须具名（rumor/report/witness/record）；<b>支持与反驳各自留行</b>不得取平均；支持够且有反证时只能定「未决」；<b>对质要有本钱</b>，误指也留痕。</div>
        <div class="wa-row"><input id="wa-probe-q" class="wa-input" placeholder="要查的问题"/><input id="wa-probe-hyps" class="wa-input" placeholder="假说（分号分隔，至少两条）"/><button class="wa-btn" id="wa-probe-open" title="立案：问题必填，至少两条假说">立案</button></div>
        <div class="wa-row"><input id="wa-probe-case" class="wa-input" placeholder="案件 id"/><input id="wa-probe-claim" class="wa-input" placeholder="线索内容"/><input id="wa-probe-level" class="wa-input" placeholder="来源等级"/><input id="wa-probe-about" class="wa-input" placeholder="指向哪条假说（h0/h1…）"/></div>
        <div class="wa-row"><input id="wa-probe-by" class="wa-input" placeholder="举证人"/><button class="wa-btn" id="wa-probe-support" title="支持：支持与反驳各自留行，不取平均">记支持</button><button class="wa-btn" id="wa-probe-refute" title="反驳：反证不合并，永远单独占一行">记反驳</button><button class="wa-btn" id="wa-probe-view" title="各假说支持/反驳数与「能不能定案」">看卷宗</button></div>
        <div class="wa-row"><input id="wa-probe-who" class="wa-input" placeholder="对质对象"/><button class="wa-btn" id="wa-probe-confront" title="对质：手里证据不足 minSupport 条就不能去——「我觉得就是他」不是证据。认知变化走 intel.believe">对质</button><button class="wa-btn" id="wa-probe-decide" title="定案：支持够且无任何反证才定 guilty；否则记「未决」（证据不足是一等结论）">定案</button></div>
        <div class="wa-row"><input id="wa-probe-why" class="wa-input" placeholder="误指原因（必填）"/><button class="wa-btn" id="wa-probe-wrong" title="误指留痕：查错了人也记录在案，不静默删">记误指</button><button class="wa-btn" id="wa-probe-out-btn" title="全库读数">看总览</button></div>
        <div id="wa-probe-out" class="wa-out"></div>
        <div class="wa-sec">远方传播（登记远方 → 出事 → 按里程落地）</div>
        <label class="wa-row"><input id="wa-rg-enabled" type="checkbox" ${WA.region && WA.region.getSettings().enabled ? 'checked' : ''}/> 启用远方传播</label>
        <div class="wa-dim">远方必须写明<b>距离与渠道</b>（没有它们就算不出延迟）；<b>未到期不许提前落地</b>；路断不吞事——消息在原地等，解除后照常到；<b>本地逐条明细、远方只给类型与时辰</b>。</div>
        <div class="wa-row"><input id="wa-rg-place" class="wa-input" placeholder="远方名"/><input id="wa-rg-days" class="wa-input wa-num" type="number" min="0" step="0.5" placeholder="距本地多少天"/><input id="wa-rg-lane" class="wa-input" placeholder="road/river/rail/word"/><button class="wa-btn" id="wa-rg-register" title="登记远方：距离与渠道都是必需的（missing-distance）">登记远方</button></div>
        <div class="wa-row"><input id="wa-rg-kind" class="wa-input" placeholder="market/strife/plague/disaster/feast"/><input id="wa-rg-text" class="wa-input" placeholder="细节（可空）"/><button class="wa-btn" id="wa-rg-occur" title="远方出事：事件类型必须具名；登记即进入传播队列（延迟 = 距离 ÷ 渠道速率）">记出事</button><button class="wa-btn" id="wa-rg-view" title="远方拓扑与事件台账">看台账</button></div>
        <div class="wa-row"><input id="wa-rg-eid" class="wa-input" placeholder="事件 id"/><button class="wa-btn" id="wa-rg-deliver" title="落地：未到期一律拒收（too-early），路阻则原地等（route-blocked）">落地</button><input id="wa-rg-why" class="wa-input" placeholder="阻断原因"/><button class="wa-btn" id="wa-rg-block" title="阻断通路：状态标记，不删行">阻断</button><button class="wa-btn" id="wa-rg-open" title="解除阻断">解除</button></div>
        <div class="wa-row"><input id="wa-rg-who" class="wa-input" placeholder="听说的人"/><button class="wa-btn" id="wa-rg-heard" title="本地认知：只有已落地的事件才被听说，且传闻会随时间变淡">听说了什么</button><button class="wa-btn" id="wa-rg-fine" title="近处精细、远处粗粒度：本地逐条明细，远方只给类型与时辰">看粒度</button><button class="wa-btn" id="wa-rg-out-btn" title="全库读数">看总览</button></div>
        <div id="wa-rg-out" class="wa-out"></div>
        <div class="wa-sec">玩法进度（采纳玩法包 → 记进度 → 声明迁移 → 换阶段）</div>
        <label class="wa-row"><input id="wa-st-enabled" type="checkbox" ${WA.stage && WA.stage.getSettings().enabled ? 'checked' : ''}/> 启用玩法进度</label>
        <div class="wa-dim">玩法包必须<b>具名</b>（都市生活/经营/悬疑/冒险）；指标是包声明的且<b>只能递增</b>；迁移必须写明<b>条件与清单</b>；<b>清单未落实就不得进入下一阶段</b>；未达条件的迁移不进正文（不剧透）。</div>
        <div class="wa-row"><input id="wa-st-pack" class="wa-input" placeholder="玩法包"/><label class="wa-row"><input id="wa-st-replace" type="checkbox"/> 显式换包</label><button class="wa-btn" id="wa-st-adopt" title="采纳玩法包：包名必须具名，且一套一采纳（换包要显式）">采纳</button></div>
        <div class="wa-row"><input id="wa-st-metric" class="wa-input" placeholder="指标（包声明）"/><input id="wa-st-delta" class="wa-input wa-num" type="number" min="0.1" step="0.1" placeholder="增量（只能为正）"/><button class="wa-btn" id="wa-st-mark" title="记进度：指标必须在包声明的表内，且只能递增——成就不可回卷">记进度</button></div>
        <div class="wa-row"><input id="wa-st-to" class="wa-input" placeholder="下一阶段"/><input id="wa-st-need" class="wa-input wa-num" type="number" min="0" step="1" placeholder="门槛"/><input id="wa-st-changes" class="wa-input" placeholder="要变的槽位（逗号分隔）"/><button class="wa-btn" id="wa-st-plan" title="声明迁移：触发条件与迁移清单缺一不可">声明迁移</button></div>
        <div class="wa-row"><input id="wa-st-tid" class="wa-input" placeholder="迁移 id"/><input id="wa-st-applied" class="wa-input" placeholder="已落实的槽位（逗号分隔）"/><button class="wa-btn" id="wa-st-transit" title="换阶段：门槛未达拒收；清单未逐项确认已生效也拒收（换阶段不是一句宣告）">换阶段</button></div>
        <div class="wa-row"><button class="wa-btn" id="wa-st-view" title="当前阶段、指标、已声明未到的迁移与已完成的迁移">看进度</button><button class="wa-btn" id="wa-st-out-btn" title="全库读数">看总览</button></div>
        <div id="wa-st-out" class="wa-out"></div>
        <div class="wa-sec">多人场（入座 → 验票 → 发言 → 续传/重同步）</div>
        <label class="wa-row"><input id="wa-se-enabled" type="checkbox" ${WA.session && WA.session.getSettings().enabled ? 'checked' : ''}/> 启用多人场</label>
        <div class="wa-dim">入座<b>必须持票</b>（只存指纹，不落明文）；一个名字一个座、<b>角色独占</b>（接管要显式）；发言<b>序号必须连续</b>；越窗不许假装没漏，<b>必须重同步</b>；视点按权限过滤（主持人看全量）。</div>
        <div class="wa-row"><input id="wa-se-name" class="wa-input" placeholder="名字"/><input id="wa-se-role" class="wa-input" placeholder="角色"/><input id="wa-se-token" class="wa-input" placeholder="凭证（本机留存，不写进状态）"/><label class="wa-row"><input id="wa-se-takeover" type="checkbox"/> 显式接管</label></div>
        <div class="wa-row"><button class="wa-btn" id="wa-se-host" title="开主持座：主持人是权限最全的座">开主持</button><input id="wa-se-perms" class="wa-input" placeholder="权限（逗号分隔：post,decide）"/><button class="wa-btn" id="wa-se-join" title="玩家入座：重名拒收；角色被占除非勾选接管；权限必须是具名表子集">入座</button><button class="wa-btn" id="wa-se-auth" title="验票：只认凭证，不认「他说他是谁」">验票</button></div>
        <div class="wa-row"><input id="wa-se-body" class="wa-input" placeholder="发言内容"/><input id="wa-se-seq" class="wa-input wa-num" type="number" min="1" placeholder="顺序号（可空取下一个）"/><button class="wa-btn" id="wa-se-post" title="发言：顺序号必须连续（跳号拒收，带出期望值）">发言</button></div>
        <div class="wa-row"><input id="wa-se-last" class="wa-input wa-num" type="number" min="0" placeholder="已收到的最大序号"/><button class="wa-btn" id="wa-se-since" title="续传：越窗一律拒收，必须先重同步">续传</button><button class="wa-btn" id="wa-se-resync" title="重同步：给带版本号与历史水位的快照">重同步</button><button class="wa-btn" id="wa-se-leave" title="卸座：不删已发消息（历史不可篡改）">卸座</button></div>
        <div class="wa-row"><button class="wa-btn" id="wa-se-view" title="按权限过滤的视点（主持人看全量）">看视点</button><button class="wa-btn" id="wa-se-out-btn" title="在场与进度总览">看总览</button></div>
        <div id="wa-se-out" class="wa-out"></div>
        <div id="wa-world-out" class="wa-out"></div>
      <div class="wa-sec">社交漩涡（共同隐瞒、关系经历）</div>
      <label class="wa-row"><input id="wa-shadow-enabled" type="checkbox" ${WA.shadow && WA.shadow.getSettings().enabled ? 'checked' : ''}/> 启用社交漩涡</label>
      <div class="wa-row"><input id="wa-shadow-a" class="wa-input" placeholder="甲"/><input id="wa-shadow-b" class="wa-input" placeholder="乙"/><input id="wa-shadow-secret" class="wa-input" placeholder="共同隐瞒的事"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-shadow-add" title="共同隐瞒必须双方各持一行——单方面持有的不是共同秘密">记隐瞒</button><button class="wa-btn" id="wa-shadow-deepen" title="只在已有秘密且仍在生效时才允许加深">加深</button><button class="wa-btn" id="wa-shadow-brighten" title="只降胁迫感，不删「秘密存在过」这一事实">变淡</button><button class="wa-btn" id="wa-shadow-lookup">查此对</button><button class="wa-btn" id="wa-shadow-visible" title="此人「持有」的秘密（而不是「关于此人」的秘密）——两件事极易混">查持有</button></div>
      <div class="wa-row"><input id="wa-shadow-what" class="wa-input" placeholder="关系经历（发生过什么）"/><button class="wa-btn" id="wa-shadow-exp-kept" title="履行：守了。与背弃分开留痕">记履行</button><button class="wa-btn" id="wa-shadow-exp-broken" title="背弃：赖了。不得写成「关系结束」而隐去他赖了">记背弃</button></div>
      <div id="wa-shadow-out" class="wa-out"></div>
      <div class="wa-sec">悬案（线索、矛盾、结案依据）</div>
      <label class="wa-row"><input id="wa-threads-enabled" type="checkbox" ${WA.threads && WA.threads.getSettings().enabled ? 'checked' : ''}/> 启用悬案</label>
      <div class="wa-row"><input id="wa-threads-q" class="wa-input" placeholder="待查的问题"/><button class="wa-btn" id="wa-threads-open">立案</button></div>
      <div class="wa-row"><input id="wa-threads-id" class="wa-input" placeholder="案 id"/><input id="wa-threads-claim" class="wa-input" placeholder="线索主张"/><input id="wa-threads-src" class="wa-input" placeholder="来源"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-threads-lead" title="没来源的线索不是线索：可靠性由来源类型决定，不由「我觉得可信」决定">加线索</button><button class="wa-btn" id="wa-threads-refute" title="反证：与支撑线索打脸的必须各自保留，不得取平均">加反证</button><button class="wa-btn" id="wa-threads-converge">汇聚</button><button class="wa-btn" id="wa-threads-stall" title="查不下去但仍在查——记录不删，这不是结案">悬置</button></div>
      <div class="wa-row"><input id="wa-threads-answer" class="wa-input" placeholder="结案结论（须有依据）"/><button class="wa-btn" id="wa-threads-resolve" title="结案必须有依据：无线索支撑、或矛盾未解时一律拒收">结案</button><button class="wa-btn" id="wa-threads-abandon" title="主动放下并写明理由——与「悬置」是两种事实">放弃</button><button class="wa-btn" id="wa-threads-why">查依据</button></div>
      <div id="wa-threads-out" class="wa-out"></div>
      <div class="wa-sec">原著幕目（把原著长文本切成「幕 → 剧情点」，只切分不改写）</div>
      <label class="wa-row"><input id="wa-cn-enabled" type="checkbox" ${WA.canon && WA.canon.getSettings().enabled ? 'checked' : ''}/> 启用原著幕目</label>
      <div class="wa-row"><input id="wa-cn-peract" class="wa-input wa-num" type="number" min="1" max="40" value="${WA.canon ? WA.canon.getSettings().perAct : 6}" title="每幕合并多少节（节 = 该点数的剧情点）。架构源 ADR-0009 的「幕数 ≈ 节数/6」即此值取 6。调小 ⇒ 幕更密"/><button class="wa-btn" id="wa-cn-build" title="纯计算：按字符/段落边界切分成「幕 → 剧情点」，只切分不改写，**不采纳**（不写存档）。要落盘请再点「采纳」">切分试算</button><button class="wa-btn" id="wa-cn-adopt" title="唯一写入口：把上一次试算的大纲落盘（原著全文**不入存档**，只落可定位的骨架）。已采纳过则覆盖并留下 replacedAt">采纳大纲</button></div>
      <textarea id="wa-cn-text" class="wa-ta" placeholder="把原著正文粘在这里（只用于本次切分，不会进存档）——超上限一律拒收，不静默截断"></textarea>
      <div class="wa-row"><input id="wa-cn-src" class="wa-input" placeholder="来源备注（第几卷/哪个译本，可空）"/><input id="wa-cn-coord" class="wa-input" placeholder="定位坐标（如 A3.5）"/><button class="wa-btn" id="wa-cn-locate" title="按幕/点坐标定位回原文骨架——坐标是标出来的，越界一律照实说「不成立」，不夹到边界">定位</button><button class="wa-btn" id="wa-cn-view" title="已采纳哪一份大纲、多少幕多少点、有没有被截断（截断必须报出，不然你会以为全整理完了）">当前大纲</button><button class="wa-btn" id="wa-cn-clear" title="清掉已采纳的大纲（只清大纲，不动世界状态）">清空</button></div>
       <div class="wa-row"><input id="wa-cn-check" class="wa-input" placeholder="贴当前这一段正文，看它最像原著哪一幕（对的是题名，不是正文）"/><button class="wa-btn" id="wa-cn-signal" title="拿你贴的这段文本去撞幕目题名，报「最像第几幕」**并给证据**（共有的二字片段是哪几个）。说不出证据的读数只能让人替引擎背书。粒度是题名级——原著正文不入存档，故引擎手里只有题名">对位试算</button><button class="wa-btn" id="wa-cn-position" title="拿**世界侧已经发生的事**（纪事 / 暗流 / 回声 / 章节）去撞幕目题名，答「现在最接近原著第几幕」。它是猜测、不是判定——「有没有偏离」由你看着这些证据自己说">用世界侧历史对位</button><button class="wa-btn" id="wa-cn-gap" title="按上面的幕号，答「还剩几幕」= 总数 − 这个幕号。**只报数，不判偏离**：「还剩 4 幕」是事实，「所以你不该在这里」是判定，判定不是引擎的活">看推进度</button><button class="wa-btn" id="wa-cn-deviation" title="偏离度量化：当前世界侧历史 vs 已采纳大纲的事件差异（撞上了哪几幕）与推进度，给出 score ∈ [0,1]（0 = 严格遵循）。**只报不改**——偏离不自动拉回；且 spread（散不散）与 lag（快不快）各自报出，合成一个数就答不出偏在哪一种偏法上">偏离度</button><button class="wa-btn" id="wa-cn-trend" title="偏离曲线（最近若干轮）：**怎么走到今天**的走势，而不是「今天怎么样」的另一个说法。用它看「是不是越走越远」——单点分数看不出这件事">偏离曲线</button></div>
       <div id="wa-cn-out" class="wa-out"></div>
       <div class="wa-row"><input id="wa-cn-actno" class="wa-input wa-num" type="number" min="1" placeholder="幕号"/><input id="wa-cn-ptno" class="wa-input wa-num" type="number" min="1" placeholder="点号（可空 = 整幕）"/><button class="wa-btn" id="wa-cn-go" title="按幕/点号拼出坐标再定位。拼坐标这一步**只有 coordOf 一处实现**——面板不自己拼 'A'+a+'.'+p：手拼的写法会绕开边界判定，于是 A0 / A999 这类号先被拼出来再撞进 locate，报错理由从「号不对」（bad-coord）变成「越界」（out-of-range），两句话的处置完全不同">按号定位</button><button class="wa-btn" id="wa-cn-act" title="取某一幕的剧情点题名（作者面，不进正文）。与「当前大纲」分列：那个答「整理到哪了」，这个答「这一幕里有哪些点」">看这一幕的点</button></div>
      <div class="wa-sec">传播与辟谣（一条事实在人际间怎么传、传到最后还是不是原来那条）</div>
      <label class="wa-row"><input id="wa-rm-enabled" type="checkbox" ${WA.rumor && WA.rumor.getSettings().enabled ? 'checked' : ''}/> 启用传播与辟谣</label>
      <div class="wa-row"><input id="wa-rm-fact" class="wa-input" placeholder="事实 key（须已在世界事实里）"/><button class="wa-btn" id="wa-rm-start" title="起一条传播链：一事实一链（同一件事不该有两条互不相干的链）——事实没登记一律拒收，不凭空造一条">起链</button><button class="wa-btn" id="wa-rm-investigate" title="证据调查：逐跳列出经手人，并回答那个唯一的问题——传到最后还是不是原来那条。纯读，不改任何状态">调查</button><button class="wa-btn" id="wa-rm-fullview" title="全知视图（四层全出）：给作者看底牌，含被隐瞒者与已被改写者；不进正文">全知视图</button></div>
      <div class="wa-row"><input id="wa-rm-id" class="wa-input" placeholder="链 id（rm_事实key）"/><input id="wa-rm-from" class="wa-input" placeholder="经手人（从）"/><input id="wa-rm-to" class="wa-input" placeholder="经手人（到）"/></div>
      <div class="wa-row"><input id="wa-rm-motive" class="wa-input" placeholder="动机 honest/conceal/distort/refute"/><input id="wa-rm-value" class="wa-input" placeholder="值（只有歪曲能动）"/><input id="wa-rm-layer" class="wa-input" placeholder="层（留空即自动下一层；只能往更不真走）"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-rm-relay" title="转述一跳：没声明要改就不许改值——随手动改值（未声明）一律拒收，那是账面上最危险的一种错">转述</button><button class="wa-btn" id="wa-rm-refute" title="辟谣：改的是「有人不再当它是一回事」，不是「这件事没发生过」——事实与层都不动">辟谣</button><button class="wa-btn" id="wa-rm-conceal" title="隐瞒：有人知道但没往外传。它不是一次传播，故另记「隐瞒」而不混进跳数（隐瞒者取『经手人（从）』，理由取右侧栏）">隐瞒</button></div>
      <div class="wa-row"><input id="wa-rm-person" class="wa-input" placeholder="人物（查某人可见）"/><input id="wa-rm-why" class="wa-input" placeholder="隐瞒理由"/><button class="wa-btn" id="wa-rm-visible" title="某人在本链上看得到什么——只出事实与亲历两层；转述与流言不过玩家面">查可见</button></div>
      <div id="wa-rm-out" class="wa-out"></div>
      <div class="wa-sec">跨插件因果桥（入站：手机侧的动作怎么进世界）</div>
      <label class="wa-row"><input id="wa-pb-enabled" type="checkbox" ${WA.phoneBridge && WA.phoneBridge.getSettings().enabled ? 'checked' : ''}/> 启用跨插件因果桥</label>
      <div class="wa-row"><input id="wa-pb-opid" class="wa-input" placeholder="opId（手机侧那笔操作的唯一号）"/><input id="wa-pb-act" class="wa-input" placeholder="act message/pin/block/unblock"/><input id="wa-pb-to" class="wa-input" placeholder="对象（拉黑谁 / 回给谁）"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-pb-note" title="登记一笔手机侧操作：按 opId 避免重复执行（重复上报返回 reused 而不是第二条——手机侧重试是常态）；不认识的动作一律拒收 unknown-act，让外部替本扩展决定因果词汇表是更坏的选项">记一笔操作</button><button class="wa-btn" id="wa-pb-view" title="入站台账视图：最近几笔 + 未接链笔数 + 手机侧推送相位（相位三态，unknown 不等于 quiet）">看台账</button></div>
      <div class="wa-row"><input id="wa-pb-chain" class="wa-input" placeholder="因果链 id（须已存在）"/><button class="wa-btn" id="wa-pb-link" title="把这笔操作接到一条因果链上：链必须已存在（接一条不存在的链 = 用桥给世界造一条因果）；已接过别的链不覆盖（静默改写会让「这条链的因」事后被换掉而没人知道）">接链</button><button class="wa-btn" id="wa-pb-trace" title="追溯：一笔操作 → 它接在哪条链上（反过来问「这条链的因是不是手机侧」由因果工作台的证据面答）">查追溯</button></div>
      <div id="wa-pb-out" class="wa-out"></div>
      <div class="wa-sec">因果链追踪（现在这个状态从哪一步来；撤回那一步会让谁失准）</div>
      <label class="wa-row"><input id="wa-ch-enabled" type="checkbox" ${WA.chrono && WA.chrono.getSettings().enabled ? 'checked' : ''}/> 启用因果链追踪</label>
      <div class="wa-row"><input id="wa-ch-anchor" class="wa-input" placeholder="锚点（改了哪条设定）"/><input id="wa-ch-base" class="wa-input" placeholder="踩在哪条记录上（空=根）"/><input id="wa-ch-note" class="wa-input" placeholder="备注（可空）"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-ch-record" title="登记一次变更：依赖只认显式反向引用，不按时间接近去猜">记一步</button><button class="wa-btn" id="wa-ch-stale" title="哪些下游踩在已被撤回的事实上（失准名单，不悄悄修）">失准名单</button><button class="wa-btn" id="wa-ch-undo" title="试算撤销：只回答「会让你看到什么」，不写世界">试算撤销</button><button class="wa-btn" id="wa-ch-apply" title="真撤销必须二次确认：追加一条 revert，不抹历史">确认撤销</button></div>
      <div id="wa-ch-out" class="wa-out"></div>
      <div class="wa-sec">协作会话（谁占着哪个角色、待重放队列、两端分歧）</div>
      <label class="wa-row"><input id="wa-co-enabled" type="checkbox" ${WA.collab && WA.collab.getSettings().enabled ? 'checked' : ''}/> 启用协作会话</label>
      <div class="wa-row"><input id="wa-co-sid" class="wa-input" placeholder="会话 id"/><input id="wa-co-who" class="wa-input" placeholder="角色 / 操作人"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-co-open" title="打开一个会话：不限制同时在线、不踢人">开会话</button><button class="wa-btn" id="wa-co-claim" title="占用角色：已被别人占用则 claimed-by-other，不静默夺取">占角色</button><button class="wa-btn" id="wa-co-pending" title="待重放队列（同 opId 不产生第二条）">待重放</button><button class="wa-btn" id="wa-co-conflicts" title="尚未裁决的两端分歧（单边改动不是冲突）">未裁决冲突</button></div>
      <div id="wa-co-out" class="wa-out"></div>
      <div class="wa-sec">协作任务与违约（约好一起做什么、到点各人做到没有）</div>
      <div class="wa-row"><input id="wa-task-goal" class="wa-input" placeholder="目标（如 修水渠）"/><input id="wa-task-partners" class="wa-input" placeholder="参与人：甲:3,乙:3（冒号后是承诺量，可省）"/><input id="wa-task-deadline" class="wa-input" placeholder="多少秒后截止（如 600）"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-task-create" title="建一个协作任务：参与人须属同一势力（缺归属与分属两家分开报）——多势力协作要先建联合势力，不把两家合成一个任务">建任务</button><button class="wa-btn" id="wa-task-view" title="活跃/完成/违约三桶 + 违约记录数与真罚数（两个数不可合并：一个答『记下了』、一个答『真罚了』）">任务读数</button></div>
      <div class="wa-row"><input id="wa-task-id" class="wa-input" placeholder="任务号（如 T1）"/><input id="wa-task-person" class="wa-input" placeholder="人物（罚没可留空=按违约名单逐人）"/><input id="wa-task-amount" class="wa-input" placeholder="数额（贡献/罚没）"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-task-contribute" title="记一笔贡献：只有正数（回撤不是贡献）；不在任务名册上的人拒收 not-on-roster">记贡献</button><button class="wa-btn" id="wa-task-settle" title="到点结算：未到截止拒收 not-due；本操作只记不罚（缺缴者进违约名单），真罚要另按罚没">结算</button><button class="wa-btn" id="wa-task-penalize" title="显式罚没：逐人交给 org.penalize（本人 → 势力的一次转移），结果原话转述；未结算的任务不许罚（还没有违约名单）">罚没</button></div>
      <div id="wa-task-out" class="wa-out"></div>

      <div class="wa-sec">插件钩子（进程内生命周期；不做市场／REST）</div>
      <div class="wa-row"><input id="wa-pl-name" class="wa-input" placeholder="插件名…"/><button class="wa-btn" id="wa-pl-reg" title="注册一个只记日志的 beforeSave 示例插件">注册示例</button><button class="wa-btn" id="wa-pl-unreg" title="按名字卸载已注册的插件（注册的逆操作；不留残钩）">卸载</button><button class="wa-btn" id="wa-pl-list" title="只读已注册插件">列表</button><button class="wa-btn" id="wa-pl-fire" title="只读触发计数">读数</button></div>
      <div id="wa-pl-out" class="wa-out"></div>
      <div class="wa-sec">NPC注册（发送前独白推演的候选集）</div>
      <div class="wa-row"><input id="wa-npc-name" class="wa-input" placeholder="角色全名…"/><button class="wa-btn" id="wa-npc-add" title="把角色名加入「发送前独白推演」的候选集（不是创建人物卡）">注册</button></div>
      <div class="wa-tag-row">${reg.map(n => `<span class="wa-tag">${esc(n)}<i data-unreg="${esc(n)}">✕</i></span>`).join('') || '<span class="wa-dim">尚未注册NPC</span>'}</div>
      <div class="wa-sec">独白推演<span class="wa-dim">（按需推演，允许等待/拒绝）</span></div>
      <div id="wa-mo-row" class="wa-dim">${(() => {
        if (!WA.monologue || typeof WA.monologue.getSettings !== 'function') return '独白推演未加载';
        const cfg = WA.monologue.getSettings();
        const st = (typeof WA.monologue.stat === 'function') ? WA.monologue.stat() : {};
        return '并发 ' + esc(String(cfg.maxParallel)) + ' · 复用上限 ' + esc(String(cfg.reuseTtl)) + ' 轮';
      })()}</div>
      <div class="wa-row"><label class="wa-row"><input type="checkbox" id="wa-mo-on"${(() => { try { return WA.monologue.getSettings().enabled ? ' checked' : ''; } catch (e) { return ''; } })()}/><span>启用独白推演</span></label><button class="wa-btn wa-mini" id="wa-mo-stat" title="预筛/独白调用次数、复用条数、被跳过的未提及人数、观望条数、缓存条数。">读数</button><button class="wa-btn wa-mini" id="wa-mo-reset" title="只清读数，不动缓存（缓存是「复用」的依据）。">重置读数</button><button class="wa-btn wa-mini" id="wa-mo-memo" title="清空独白缓存：换聊天/重开档时用，避免复用上一局的人物内心。">清缓存</button></div>
      <div id="wa-mo-out" class="wa-out"></div>
      </details>
<div class="wa-sec">世界人物状态（${people.length}）</div>
      <div class="wa-list">${people.map(p => {
        const rk = recKeyOf(p && p.name);
        return `
        <div class="wa-item"${rk ? ' data-rec="' + esc(rk) + '"' : ''}><b>${esc(p.name)}</b> <span class="wa-dim">@ ${esc(p.location || '?')}</span>
          <div class="wa-dim">${esc(p.action || '')}${p.intent ? ' · 意图:' + esc(p.intent) : ''}</div>
          <button class="wa-btn wa-mini" data-observe="${esc(p.name)}">观测切片</button>
          <button class="wa-btn wa-mini" data-prof="${esc(p.name)}">档案</button>
          ${rk ? navBtn('看此人', 'people', rk, '', '在人物页定位到这一条（走导航协议；页与记录同源，定位不上会如实报出）') : ''}
        </div>`;
      }).join('') || '<div class="wa-empty">世界推演后自动出现</div>'}</div>
      <div class="wa-sec">人物档案（供独白/观测子agent 作为认知边界与性格锚点）</div>
      <div id="wa-prof-mini" class="wa-dim">${(() => {
        // v2.2.0: 档案覆盖率可见——此前「性格锚点：未建立」没有任何解释入口
        if (!WA.registry || typeof WA.registry.profileStat !== 'function') return '档案计量不可用';
        const ps = WA.registry.profileStat();
        return ps.registered ? ('已建档 ' + ps.withProfile + '/' + ps.registered + ' 个 NPC（' + ps.entries + ' 条）— 点人名后的「档案」录入') : '尚无注册 NPC';
      })()}</div>
      <div id="wa-prof-out" class="wa-out"></div>
      <div class="wa-sec">关系六型图<span class="wa-dim">（登记结构 / 温度 / 最近依据分列；不替代关系图谱）</span></div>
      ${relationNetworkBlock}
      <div class="wa-sec">关系图谱<span class="wa-dim">（存档为原始记录 / 有向立场与边分开记）</span></div>
      <div id="wa-rel-row" class="wa-dim">${(() => {
        if (!WA.relationGraph || typeof WA.relationGraph.persisted !== 'function') return '关系图谱未加载';
        const p = WA.relationGraph.persisted();
        return '存档 边 ' + esc(String(p.edges)) + ' 条 · 事件引用 ' + esc(String(p.events)) + ' 条'
          + ' · 本会话索引 ' + esc(String(p.memory)) + ' 条 · 有向立场 ' + esc(String(p.directed)) + ' 对';
      })()}</div>
      <div class="wa-row">
        <input id="wa-rel-a" class="wa-input" placeholder="甲…"/>
        <input id="wa-rel-b" class="wa-input" placeholder="乙…"/>
        <button class="wa-btn wa-mini" id="wa-rel-edge" title="按对查边：A-B 与 B-A 是同一条边（边按对归一），带出档位与权重">查边</button>
        <button class="wa-btn wa-mini" id="wa-rel-dir" title="查有向立场：A→B 与 B→A 各答一次（「A 信任 B、B 仍警惕 A」这种方向差异不因边归一无序而被抹平）">查立场</button>
        <button class="wa-btn wa-mini" id="wa-rel-reload" title="从存档重建本会话索引：重载/换设备后「关系仍连续」的入口（不是重新推导，只是把存档那份读回来）">从存档重建</button>
        <button class="wa-btn wa-mini" id="wa-rel-stat" title="入账/落盘/事件引用去重/重建次数的台账">台账</button>
        <button class="wa-btn wa-mini" id="wa-rel-reset" title="只清读数，不动存档（存档是原始记录）">重置读数</button>
      </div>
      <div id="wa-rel-out" class="wa-out"></div>
      <div id="wa-observe-out" class="wa-out"></div>`;
  }
  function renderWorld() {
  /** v2.648.0（V37 OPV37-15）：世界页「这几天同时发生了什么」的转发。
   *  块的正文在 ui/pages/world-collision-block.js（与 map/timeline 同一契约：页面模块只拼 HTML）。
   *  缺席时**报读数缺口** —— 返回空串会让「没有裁决」与「这几天只有一条线」同形。
   *  顺序一律取 eventCollision.order() 的裁决结果；裁决引擎缺席时块内自己明说「未裁决」。 */
  function worldCollisionBlockHtml() {
    if (!(WA.panelWorldCollisionBlock && typeof WA.panelWorldCollisionBlock.render === 'function')) {
      return '<section class="wa-sec">这几天同时发生了什么</section>'
        + '<div class="wa-dim" id="wa-wc-block-absent">同时事件块缺席（ui/pages/world-collision-block.js 未装载）'
        + ' —— 这不是「这几天没同时发生什么」，是未能读取的项目</div>';
    }
    return WA.panelWorldCollisionBlock.render();
  }
    const s = WA.store.get();
    // v2.301.0（EXV11-2）：世界真空诊断看板 —— 合成 snapshotState 五态 + yieldAttrib 逐台归因，
    //   纯只读（不写存档、不跑引擎），每态给出可执行下一步。
    const vacuum = (function () {
      try {
        const hasSnapshot = WA.render && typeof WA.render.snapshotState === 'function';
        const R = hasSnapshot ? WA.render.snapshotState() : null;
        const st = (R && R.state) || null;
        if (!st) return '<div class="wa-item wa-dim">' + (hasSnapshot ? '本轮还没有可显示的世界快照。' : (__devMode ? '暂时无法判断世界记录是否为空。' : '世界记录暂时无法读取。')) + '</div>';
        const nextOf = {
          'no-session': '没开局：去开局页（🌱）一键立骨架，或在「手动操作」里喂第一批事实',
          'no-facts': '开了但没事实：在「手动操作」（🎛）录目标/日程/羁绊/名册，或去「模型上下文」看六源开关',
          'fault': '读面坏了：不是「世界没事」——见下方故障段名，去工具页跑一次体检',
          'off': '六源全关：去「模型上下文」打开源开关（开关优先于状态声明）',
          'live': '正常运转（本轮快照为实时态）'
        };
        let h = '<div class="wa-item"><b>真空诊断</b>（运行状态 · 只读）：state = <b>' + esc(st) + '</b>'
          + '<div class="wa-dim">下一步：' + esc(nextOf[st] || '未知态（见 snapshotState 原文）') + '</div>';
        if (R.faults && R.faults.length) h += '<div class="wa-log-warn">取数失败段：' + esc(R.faults.join('、')) + '</div>';
        try {
          const ya = (WA.healthPreflight && typeof WA.healthPreflight.yieldAttrib === 'function')
            ? WA.healthPreflight.yieldAttrib({ limit: 8 }) : null;
          if (ya && ya.ok && Array.isArray(ya.rows) && ya.rows.length) {
            h += '<div class="wa-dim">引擎采样（含非空产出；前 ' + ya.rows.length + ' 台）：'
              + ya.rows.map(function (r) { return esc(r.key || r.engine || '?') + (r.why ? '（' + esc(String(r.why).slice(0, 40)) + '）' : ''); }).join('、')
              + '</div>';
          }
        } catch (e2) {}
        // v2.539.3（六页内容重写 · 世界页）：诊断让位给结论。
        //  病（现场）：世界页首屏第一块是「真空诊断」，玩家看到的是 state = live、
        //    引擎采样（含非空产出；前 8 台）—— 这是运维语言，不是「我的世界怎么了」。
        //  治法：① 正常态（live 且无取数失败段）时把整块收进折叠，标题只说「运行诊断（正常）」；
        //       ② 非正常态照原样展开 —— 那时它确实是玩家该看的第一件事。
        if (st === 'live' && !(R.faults && R.faults.length)) {
          h = '<details class="wa-collapse"><summary>运行诊断（正常 · 只读）</summary>' + h + '</details>';
        }
        return h + '</div>';
      } catch (e) { return '<div class="wa-item wa-dim">真空诊断读取失败（' + esc(String(e && e.message || e).slice(0, 60)) + '）</div>'; }
    })();
    // v2.539.3（六页内容重写 · 世界页）：结论卡 —— 玩家打开这页要的是三句话，不是二十个读数。
    //  每条都带「没有时怎么办」：空态不是「尚无 X」，而是「还没有 X —— 去做 Y」。
    //  取数全部来自 store 既有字段（clock / background / worldFacts），零新状态、零引擎调用。
    const __verdict = (function () {
      const lines = [];
      lines.push((s.clock && s.clock.label)
        ? ('时间：' + s.clock.label)
        : '时间：还没设定 —— 世界钟没走，「今天 / 明天」就没有锚点');
      const bgLen = String((s.background && s.background.text) || '').length;
      lines.push(bgLen
        ? ('背景：已写 ' + bgLen + ' 字（角色的语气与禁忌从这里来）')
        : '背景：还没写 —— 这是模型「像不像这个世界」的主要依据');
      const wf = (s.worldFacts || []).length;
      lines.push(wf
        ? ('权威事实：' + wf + ' 条（已结算，注入时压过推测）')
        : '还没有已确认的世界事实。');
      return '<div class="wa-verdict"><b>此刻</b><ul>'
        + lines.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('')
        + '</ul></div>';
    })();
    return `
      ${__verdict}
      ${vacuum}
      ${worldCollisionBlockHtml()}
      ${(function () {
        // v2.536.0：世界账本 —— 玩家端第一眼要答的问题不是「某台引擎算得对不对」，
        //   而是「我的世界现在有哪些账」。本块**枚举 store 的顶层键**（不硬编码清单）：
        //   数组报条目数、对象报字段数、标量报值，空的一律不列（空账报「0 条」会让页面变成
        //   一堵「都是 0」的墙）。它只读、不改、不落盘；键是数据，所以不登记为控件。
        //   为什么用折叠：账簿是「按需翻」的东西，常开会把世界页的主线挤下去。
        if (!WA.schemaView || typeof WA.schemaView.render !== 'function') {
          return '<div class="wa-dim">视图层缺席（ui/schema-view.js 未装载）</div>';
        }
        const rows = [];
        Object.keys(s).sort().forEach(function (k) {
          const v = s[k];
          let val = '';
          if (Array.isArray(v)) { if (!v.length) return; val = v.length + ' 条'; }
          else if (v && typeof v === 'object') {
            const n = Object.keys(v).length;
            if (!n) return;
            val = n + ' 项';
          } else {
            if (v === '' || v === null || v === undefined) return;
            val = String(v).slice(0, 24);
          }
          rows.push({ k: k, v: val });
        });
        return WA.schemaView.render({
          blocks: [{
            type: 'collapse',
            title: '世界账本（这台世界现在有 ' + rows.length + ' 类账）',
            children: [{ type: 'kv', rows: rows.slice(0, 40), empty: '这台世界还是空的：去开局页立骨架' }]
          }]
        });
      })()}
      <div class="wa-sec">世界钟 <button class="wa-btn wa-mini" id="wa-set-clock">设定</button> <button class="wa-btn wa-mini" id="wa-next-day" title="推进一天（保留时段由引擎单一实现决定）">下一日</button></div>
      <div class="wa-kv"><span>当前</span><b>${esc(s.clock.label || '未设定')}</b></div>
      ${(() => {
        // v2.1.0: 自动推进可见（此前 suggestAdvance 零消费，时间只能手动设）
        if (!WA.calendar || typeof WA.calendar.stat !== 'function') return '<div class="wa-dim">自动推进不可用（世界钟模块缺失）</div>';
        const cs = WA.calendar.stat();
        return `<label class="wa-node"><input type="checkbox" id="wa-cal-auto" ${cs.auto ? 'checked' : ''}/><span class="wa-node-label">正文时间词自动推进</span></label>
          <div class="wa-dim">已推进 ${cs.advanced} 次 / 检查 ${cs.runs} 次 · 去重跳过 ${cs.deduped} · 无时间词 ${cs.noSignal}${cs.lastLabel ? ' · 最近：' + esc(cs.lastKind) + ' → ' + esc(cs.lastLabel) : ''}</div>`;
      })()}
      <div class="wa-sec">世界背景设定</div>
      <textarea id="wa-bg" class="wa-ta" placeholder="填写世界背景/基调/规则（纯框架，不预设内容）…">${esc(s.background.text)}</textarea>
      <button class="wa-btn" id="wa-save-bg" title="保存世界背景/基调/规则（纯框架，不预设内容）">保存背景</button>
       <div class="wa-sec">权威世界事实（${s.worldFacts.length}）</div>
       <div class="wa-list">${s.worldFacts.slice(-15).reverse().map(f => `<div class="wa-item"><b>${esc(f.key)}</b> = ${esc(f.value)}</div>`).join('') || '<div class="wa-empty">尚无已结算事实</div>'}</div>
       ${(() => {
         // v2.96.0（X3）：传播链**只读**概览。放在事实列表正下方——因为「起一条链」的入参
         //   就是这上面列出的 fact key，两者必须看得到彼此（否则用户得去人物页猜 key）。
         //   这里不引入任何控件（纯文本）：控件一律登记在人物页那一组，避免同一出口两处渲染。
         const cfg = (WA.rumor && WA.rumor.getSettings) ? WA.rumor.getSettings() : null;
         if (!cfg) return '<div class="wa-sec">传播与辟谣</div><div class="wa-dim">模块未装载</div>';
         if (!cfg.enabled) return '<div class="wa-sec">传播与辟谣</div><div class="wa-dim">关闭（未记录、未注入；在人物页打开）</div>';
         const fv = (typeof WA.rumor.fullView === 'function') ? WA.rumor.fullView() : null;
         const rows = (fv && fv.ok && Array.isArray(fv.chains)) ? fv.chains : [];
         if (!rows.length) return '<div class="wa-sec">传播与辟谣</div><div class="wa-dim">尚无传播链（起链后此处显示每条链停在哪一层）</div>';
         return '<div class="wa-sec">传播与辟谣（' + rows.length + '）</div>'
           + '<div class="wa-list">' + rows.slice(-8).map(function (c) {
               return '<div class="wa-item"><b>' + esc(c.factKey) + '</b> <span class="wa-dim">@' + esc(c.layer)
                 + ' · ' + esc(String(c.hopCount)) + ' 跳 · 隐瞒 ' + esc(String(c.suppressed))
                 + (c.intact ? '' : ' · <b>已被改写</b>') + '</span></div>';
             }).join('') + '</div>';
       })()}
      <div class="wa-sec">暗流（${s.currents.length}）</div>
      ${WA.storylineAdvance ? `<div class="wa-row"><label><input id="wa-current-auto-on" type="checkbox" ${WA.storylineAdvance.getSettings().enabled?'checked':''}/>启用显式托管暗流推进</label><label>每阶段轮数 <input id="wa-current-auto-turns" type="number" min="1" max="30" value="${WA.storylineAdvance.getSettings().turnsPerStage}"/></label></div><div class="wa-dim">仅五段暗流可单独托管；估算日历不作为事实期限，不重写剧情正文。</div>` : ''}
      <div class="wa-list">${s.currents.slice(-10).reverse().map(c => `<div class="wa-item"><span class="wa-badge wa-vis-${c.visibility}">${c.visibility}</span> <b>${esc(c.title)}</b> <span class="wa-dim">${esc(c.stage)}</span>${['起线','延展','成形','收束','淡出'].includes(c.stage)?` <button class="wa-btn wa-mini" data-current-auto="${esc(c.id)}" aria-label="${esc(c.title)}：${c.autoAdvance?'停止':'启用'}自动阶段推进">${c.autoAdvance?'停止托管':'托管推进'}</button>`:''}<div class="wa-dim">${esc(c.summary || '').slice(0, 120)}</div></div>`).join('') || '<div class="wa-empty">暂无暗流</div>'}</div>
      <div class="wa-sec">纪事（${s.chronicle.length}）</div>
      <div class="wa-list">${s.chronicle.slice(-10).reverse().map(c => `<div class="wa-item wa-dim">${esc(c.title)} — ${esc((c.summary || '').slice(0, 80))}</div>`).join('') || '<div class="wa-empty">暂无纪事</div>'}</div>
      ${(() => {
        // v2.35.0: 世界书蓝绿灯选择/覆写/触发预览（此前引擎有、面板零入口）
        if (!WA.worldbook) return '<div class="wa-sec">世界书</div><div class="wa-dim">世界书模块未加载</div>';
        const trig = (typeof WA.worldbook.triggerEnabled === 'function') ? WA.worldbook.triggerEnabled() : false;
        // v2.568.0（引擎深度第二主线收口）：常驻条目的关键词闸开关。
        //   此前这开关位只有 API、没有渲染面 —— 产品里根本打不开，等于能力未接线。
        //   默认关（关闭时 activationOf 行为逐字不变），打开后常驻条目本轮无绿灯命中就不注。
        const autoGreen = (typeof WA.worldbook.getAutoGreen === 'function') ? WA.worldbook.getAutoGreen() === true : false;
        if (typeof WA.worldbook.peekEntries === 'function') WA.worldbook.peekEntries();
        const rows = (typeof WA.worldbook.previewActivation === 'function') ? WA.worldbook.previewActivation(__wbScan) : [];
        const ovOpts = (WA.worldbook.OVERRIDE_VALUES || ['const', 'key', 'off']);
        const list = rows.length ? rows.map(function (r) {
          const ov = r.override || 'auto';
          const sel = ovOpts.map(function (v) { return '<option value="' + v + '"' + (ov === v ? ' selected' : '') + '>' + (v === 'const' ? '常驻' : v === 'key' ? '关键词' : '关闭') + '</option>'; }).join('');
          return '<div class="wa-item"><label class="wa-node"><input type="checkbox" data-wb-sel="' + esc(r.id) + '" ' + (r.selected ? 'checked' : '') + '/><span class="wa-node-label"><b>' + esc(r.title) + '</b></span></label>'
            + ' <select class="wa-input wa-w60" data-wb-ov="' + esc(r.id) + '"><option value="auto"' + (ov === 'auto' ? ' selected' : '') + '>自动</option>' + sel + '</select>'
            + ' <span class="wa-badge' + (r.active ? ' wa-on' : '') + '">' + (r.active ? '注入' : '跳过') + '</span>'
            + '<div class="wa-dim">' + esc(r.world || '') + ' · ' + esc(r.reason || '') + ((r.keys && r.keys.length) ? ' · 键 ' + esc(r.keys.slice(0, 4).join('/')) : '') + '</div></div>';
        }).join('') : '<div class="wa-empty">当前没有已载入的世界书条目。</div>';
        return '<div class="wa-sec">世界书蓝绿灯（' + rows.length + '）</div>'
          + '<label class="wa-node"><input type="checkbox" id="wa-wb-trigger" ' + (trig ? 'checked' : '') + '/><span class="wa-node-label">关键词触发（关=已选全量注入）</span></label>'
          + '<label class="wa-node"><input type="checkbox" id="wa-wb-autogreen" ' + (autoGreen ? 'checked' : '') + '/><span class="wa-node-label">常驻条目先过关键词闸（关=常驻一律注入）</span></label>'
          + '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-wb-refresh" title="从酒馆当前世界书载入条目（失败则保留缓存）">刷新条目</button>'
          + '<button class="wa-btn wa-mini" id="wa-wb-preview" title="用扫描文本预览蓝绿灯命中">预览触发</button></div>'
          + '<textarea id="wa-wb-scan" class="wa-ta" placeholder="扫描文本（预览关键词命中，可空）">' + esc(__wbScan) + '</textarea>'
          + '<div class="wa-list" id="wa-wb-list">' + list + '</div>'
          + '<div id="wa-wb-out" class="wa-out"></div>';
      })()}
      ${(() => {
         // v2.151.0（RX3）：远方世界脉搏（只读概览）。控件一律登记在「会话」页，本块**不引入任何控件**
         //   （纯文本），避免同一出口两处渲染（同 v2.96.0 传播链只读块挂在世界页的惯例）。
         if (!WA.farfield || typeof WA.farfield.stat !== 'function') return '<div class="wa-sec">远方世界脉搏</div><div class="wa-dim">模块未装载</div>';
         const fcfg = (typeof WA.farfield.getSettings === 'function') ? WA.farfield.getSettings() : null;
         if (!fcfg) return '<div class="wa-sec">远方世界脉搏</div><div class="wa-dim">模块未装载</div>';
         if (!fcfg.enabled) return '<div class="wa-sec">远方世界脉搏</div><div class="wa-dim">关闭（远场不推进，也不注入；在会话页打开）</div>';
         const st = WA.farfield.stat();
         const pend = (typeof WA.farfield.pending === 'function') ? WA.farfield.pending() : null;
         const prows = (pend && Array.isArray(pend.rows)) ? pend.rows : [];
         return '<div class="wa-sec">远方世界脉搏（近场 ' + st.nearCount + ' 处 / 远场 ' + st.farCount + ' 处）</div>'
           + '<div class="wa-dim">近场由眼前的世界自行呈现，本块只报远场。划分线以 region.places() 的距离为原始记录（本模块不另存一份地区表）。</div>'
           + '<div class="wa-dim">远方大事记 ' + st.pulses + ' · 在途传闻 ' + st.pendingInFlight + ' · 已传到近场 ' + st.heard + ' · 已失真 ' + st.distorted + '</div>'
           + (prows.length ? '<div class="wa-list">' + prows.slice(-8).map(function (m) {
               return '<div class="wa-item"><b>' + esc(m.place) + '</b> <span class="wa-dim">' + esc(String(m.trend))
                 + ' · 距离延迟 ' + esc(String(m.delayDays)) + ' 天</span></div>';
             }).join('') + '</div>'
              : '<div class="wa-dim">无在途传闻（远场还静着，或已全部落地）</div>');
        })()}
      ${(() => {
         // v2.187.0（E6）：统一世界地图与关系视图。**只读**——本块不改世界：
         //   它把 region（坐标）/ economy+freight（道路与在途）/ faction-graph + diplomacy（关系两层）
         //   / sediment（痕迹）/ farfield（远近分域）摆进同一屏。
         const acfg = (WA.atlas && WA.atlas.getSettings) ? WA.atlas.getSettings() : null;
         const atOn = !!(acfg && acfg.enabled);
         return '<div class="wa-sec">统一地图与关系视图</div><div class="wa-dim">（地点坐标 / 道路端点与在途货物 / 关系视图）</div>'
           + '<div class="wa-dim">坐标原始记录是 <code>region.places()</code>，分域原始记录是 <code>farfield.partition()</code>，关系拆<b>两层永不合并</b>：'
           + '<b>推导边</b>（由两势力态度档位算出，每条带 basis）与<b>已确立事实</b>（成对谈成的结果）。'
           + '只在推导层出现、外交表里没有成对条目的一对报 <b>未知</b>（<b>「未知」≠ 中立</b>）。'
           + '端点没有坐标就如实记进「未落位」，<b>不补一份坐标</b>。本块<b>只读</b>，不改世界。'
           + '此刻：<b>' + (atOn ? '开' : '关') + '</b>。</div>'
           + '<label class="wa-row"><input id="wa-at-enabled" type="checkbox" ' + (atOn ? 'checked' : '') + '/> 启用统一地图与关系视图</label>'
           + '<div class="wa-row">'
           + '<button class="wa-btn" id="wa-at-view" title="一次取全：地点 / 道路 / 在途 / 推导边 / 事实边 / 未落位">读地图</button>'
           + '<button class="wa-btn" id="wa-at-places" title="地点坐标系：距离、渠道、受阻、远近分域与本地痕迹">地点表</button>'
           + '<button class="wa-btn" id="wa-at-routes" title="道路端点与在途货物（已到 / 已取消的不再画在路上）">道路与在途</button>'
           + '<button class="wa-btn" id="wa-at-rel" title="关系两层分列 + 仅派生无事实的未知对 + 派生边截断提示">关系两层</button>'
           + '<button class="wa-btn" id="wa-at-unplaced" title="出现在端点里却没有坐标的名字 —— 如实报出，不补坐标">未落位</button>'
           + '<button class="wa-btn" id="wa-at-diag" title="自证面：七处来源是否齐备、快照可读、两层各有多少、源缺席与源抛错分列">诊断</button>'
           + '</div>'
           + '<div id="wa-at-out" class="wa-out"></div>'
           + '<div class="wa-sec" style="margin-top:10px">空间位置感知与视口控制</div>'
           + '<div class="wa-dim">基于物理坐标系、多级消歧与 App 级视口漫游。正文末尾写 <code>&lt;位置 人物="角色名"&gt;街区·具体地点&lt;/位置&gt;</code> 即刻自动解析落位，并以 <code>【空间常识与位移透镜】</code> 实时反哺相对距离与生活圈。</div>'
           + '<div class="wa-row">'
           + '<button class="wa-btn" id="wa-geo-locs" title="查看当前在场各角色最新空间坐标与实测落位">角色落位表</button>'
           + '<button class="wa-btn" id="wa-geo-feed" title="构建正文注入块预览（相对物理距离与周边 800m 生活圈）">正文透镜预览</button>'
           + '<button class="wa-btn" id="wa-geo-sample" title="注入东京大舞台基准坐标样例库（新宿/涩谷/秋叶原/初星学园等）">载入基准坐标库</button>'
           + '<button class="wa-btn" id="wa-geo-diag" title="空间位置追踪引擎状态诊断">空间诊断</button>'
           + '<button class="wa-btn" id="wa-geo-svg" title="渲染 SVG 画布与同地点角色聚类视图">SVG漫游画布</button>'
           + '</div>'
           + '<details class="wa-details" style="margin-top:6px;">'
           + '<summary style="cursor:pointer;opacity:0.75;font-size:12px;">🌐 微观物理与高级拓扑感知（展开专家操作）</summary>'
           + '<div class="wa-row" style="margin-top:6px;">'
           + '<button class="wa-btn wa-mini" id="wa-geo-adv-topo" title="查看微观分形拓扑：区-街-店-室四级树与营业/门禁状态">拓扑层级与门禁</button>'
           + '<button class="wa-btn wa-mini" id="wa-geo-adv-transit" title="测算多模态通勤代价与深夜滞留仲裁">通勤与滞留推演</button>'
           + '<button class="wa-btn wa-mini" id="wa-geo-adv-occl" title="测算视线物理遮蔽与声学信噪比分贝衰减">视听遮蔽与耳语</button>'
           + '<button class="wa-btn wa-mini" id="wa-geo-adv-trace" title="查看当前地点物理残留物证与半衰期衰减">物证与感官痕迹</button>'
           + '<button class="wa-btn wa-mini" id="wa-geo-adv-hud" title="微观物理环境与生理体征 HUD 胶囊">微观物理HUD</button>'
           + '<button class="wa-btn wa-mini" id="wa-phys-v16-dash" title="沙盘动态微气候与机能体征全局监控大盘">物理大盘</button>'
           + '</div></details>'
           + '<div id="wa-geo-out" class="wa-out"></div>';
       })()}`;

  }
  function renderMemory() {
    const s = WA.store.get();
    const mem = s.memory || {};
    const L0 = mem.l0 || [], L1 = mem.l1 || [], L2 = mem.l2 || [], L3 = mem.l3 || [];
    const facts = mem.facts || [];
    const fsArr = mem.foreshadows || [];
    const pf = mem.pmem || [];
    const chron = s.chronicle || [];
    const q = __memQ.trim();
    const hit = function (t) { return !q || String(t == null ? '' : t).indexOf(q) >= 0; };
    let st = null; try { st = (WA.memory && WA.memory.stats) ? WA.memory.stats() : null; } catch (e) {}
    const factsOn = facts.filter(function (f) { return f && f.active !== false; }).length;
    let out = '';
    // OPV39-01: aggregate-only. decay() advances and persists a memory stage.
    out += (function () {
      if (!WA.memoryEntropy || typeof WA.memoryEntropy.view !== 'function')
        return '<div class="wa-item wa-dim" id="wa-v39-mem-absent">记忆变质：引擎缺席（engines/memory-entropy.js）</div>';
      let v;
      try { v = WA.memoryEntropy.view(); }
      catch (e) { return '<div class="wa-item wa-log-warn" id="wa-v39-mem-unreadable">记忆变质：读不出（读数时抛错）</div>'; }
      if (!v || v.shapeOk !== true)
        return '<div class="wa-item wa-log-warn" id="wa-v39-mem-unreadable">记忆变质：读不出（' + esc((v && v.shapeNote) || 'shape-bad') + '）</div>';
      if (v.enabled !== true)
        return '<div class="wa-item wa-dim" id="wa-v39-mem-refused">记忆变质：这一轴已关闭，不是「记忆清楚」</div>';
      const words = v.stageWord || {};
      const counts = (v.stages || []).map(function (stage) {
        return (words[stage] || stage) + ' ' + Number((v.byStage || {})[stage] || 0);
      }).join(' · ');
      return '<div class="wa-item" id="wa-v39-mem-present"><b>记忆变质</b>：在账 ' + Number(v.count || 0)
        + ' / ' + Number(v.cap || 0) + ' · ' + esc(counts || '暂无阶段读数')
        + '<div class="wa-dim">只读聚合；原话是否仍在，以记忆账本为准。</div></div>';
    })();

    out += '<div class="wa-stat-grid">'
      + '<div class="wa-stat"><div class="wa-stat-v">' + L0.length + '</div><div class="wa-stat-k">L0 单轮</div></div>'
      + '<div class="wa-stat"><div class="wa-stat-v">' + L1.length + '</div><div class="wa-stat-k">L1 阶段</div></div>'
      + '<div class="wa-stat"><div class="wa-stat-v">' + L2.length + '</div><div class="wa-stat-k">L2 章节</div></div>'
      + '<div class="wa-stat"><div class="wa-stat-v">' + L3.length + '</div><div class="wa-stat-k">L3 长线</div></div>'
      + '<div class="wa-stat"><div class="wa-stat-v">' + factsOn + '/' + facts.length + '</div><div class="wa-stat-k">事实 活跃/总</div></div>'
      + '<div class="wa-stat"><div class="wa-stat-v">' + fsArr.length + '</div><div class="wa-stat-k">伏笔</div></div>'
      + '</div>';
    // ── v2.537.0（C 项 · 记忆分层时间轴）────────────────────────────────────
    //  问题（现场）：四层记的是**同一段剧情的不同压缩度**，但页面上它们是四个互不相干
    //   的列表堆叠。玩家看不出「这条 L3 是从哪几条 L1 压出来的」，也看不出时间先后 ——
    //   于是「记忆分层」这条机制在玩家端等于不存在（只有开发者知道 L0→L1→L2→L3）。
    //  处置：四层合成**一条**时间轴（按各条自己的落点时间排），轴上方给一行压缩漏斗读数。
    //  机制仍是数据：块结构交给 WA.schemaView，本函数只做「取数 + 排期」两件事。
    //  降级：视图层缺席（无头/旧宿主）时整块不渲染 —— 它是**增强面**，不是承载面；
    //   但绝不静默变成半截：缺席时连标题都不出现（半截比没有更难查）。
    if (WA.schemaView && typeof WA.schemaView.render === 'function') {
      const tItems = [];
      [['L0', L0], ['L1', L1], ['L2', L2], ['L3', L3]].forEach(function (pair) {
        pair[1].forEach(function (x) {
          if (!x) return;
          const body = String((x.s != null ? x.s : x.text) || '');
          if (!body) return;
          tItems.push({
            at: Number(x.t) || 0,
            title: body.slice(0, 80),
            badge: pair[0],
            detail: (x.refs && x.refs.length) ? ('链 ' + x.refs.length + ' 条') : ''
          });
        });
      });
      // 排序**在 UI 侧**做，不交给渲染器的 sortBy：那边按字段字符串比较，而 `at` 是数字
      //   （'10' < '9'）—— 交出去会静默排错序，且错得看不出来。渲染器只负责出结构。
      tItems.sort(function (a, b) { return a.at - b.at; });
      const shownTl = tItems.slice(-24).map(function (x) {
        return { at: _msTs(x.at), title: x.title, badge: x.badge, detail: x.detail };
      });
      const funnel = 'L0 ' + L0.length + ' → L1 ' + L1.length + ' → L2 ' + L2.length + ' → L3 ' + L3.length;
      out += WA.schemaView.render({ blocks: [{
        type: 'collapse', open: true,
        title: '记忆分层时间轴（' + tItems.length + ' 条 · 图上最近 ' + shownTl.length + ' 条）',
        children: [
          { type: 'text', dim: true, text: '四层是同一段剧情的不同压缩度；轴上的点是各条自己的落点时间，按先后排，徽章是该条所在的层。' },
          { type: 'kv', rows: [
            { k: '压缩漏斗', v: funnel },
            { k: '巩固轮次', v: st ? (st.rounds + ' 轮') : '引擎读数缺席（不是 0 轮）' }
          ] },
          { type: 'timeline', items: shownTl, empty: '还没有记忆条目 —— 它们会随推演自动生成' }
        ]
      }] }, {});
    }
    out += '<div class="wa-sec">检索<span class="wa-dim">（过滤下方全部记忆条目）</span></div>'
      + '<div class="wa-row"><input id="wa-mem-q" class="wa-input" placeholder="搜记忆/facts/伏笔/编年…" value="' + esc(__memQ) + '"/>'
      + '<button class="wa-btn" id="wa-mem-q-go" title="按关键词过滤下方记忆条目（空则显示全部）">搜</button></div>';
    if (st) out += '<div class="wa-dim">巩固链：' + st.rounds + ' 轮，最近 ' + st.lastMs + 'ms／均 ' + st.avgMs + 'ms</div>';
    const LAYER_DEF = [['L0 单轮摘要', L0], ['L1 阶段回顾', L1], ['L2 章节回顾', L2], ['L3 长线沉淀', L3]];
    LAYER_DEF.forEach(function (pair, li) {
      const name = pair[0], arr = pair[1];
      const rows = [];
      arr.forEach(function (x, i) {
        const txt = (x && (x.s != null ? x.s : x.text)) || '';
        if (!hit(txt)) return;
        const key = 'L' + li + '#' + i;
        rows.push('<div class="wa-item">' + esc(String(txt)) + ' <span class="wa-dim">' + esc(_msTs(x && x.t)) + '</span> ' + _msRefBadge(x && x.refs)
          + ' ' + _msRefToggle(key, (x && x.refs) || []) + '</div>');
      });
      out += '<div class="wa-sec">' + esc(name) + '（' + arr.length + '）</div>'
        + '<div class="wa-list">' + (rows.join('') || '<div class="wa-empty">' + (arr.length ? '无匹配' : '尚未生成（随推演自动巩固）') + '</div>') + '</div>';
    });
    const fRows = [];
    facts.forEach(function (f, i) {
      if (!f) return;
      if (!hit(f.key) && !hit(f.value)) return;
      fRows.push('<div class="wa-item"><b>' + esc(f.key) + '</b> = ' + esc(f.value)
        + ' <span class="wa-badge' + (f.active === false ? '' : ' wa-on') + '">v' + esc(String(f.version || 1)) + (f.active === false ? '停' : '') + '</span>'
        + ' <span class="wa-dim">' + esc(_msTs(f.at)) + (f.reason ? '｜' + esc(String(f.reason).slice(0, 40)) : '') + '</span>'
        + ' <button class="wa-btn wa-mini" data-facttoggle="' + i + '" title="启/停用该事实（停用后不再注入正文）">' + (f.active === false ? '启用' : '停用') + '</button>'
        + '<button class="wa-btn wa-mini" data-factdel="' + i + '" title="删除该事实（可经撤销编辑回滚）">删除</button></div>');
    });
    out += '<div class="wa-sec">长期事实（' + factsOn + ' 活跃 / ' + facts.length + ' 总）</div>'
      + '<div class="wa-list">' + (fRows.join('') || '<div class="wa-empty">' + (facts.length ? '无匹配' : '尚无长期事实') + '</div>') + '</div>'
      + '<div class="wa-row"><input id="wa-mem-fact-k" class="wa-input" placeholder="事实名（如 王都守卫人数）"/>'
      + '<input id="wa-mem-fact-v" class="wa-input" placeholder="内容"/></div>'
      + '<button class="wa-btn" id="wa-mem-fact-add" title="新增一条长期事实（走受控写入，可撤销）">新增事实</button>'
      + '<button class="wa-btn wa-mini" id="wa-mem-facts-clear" title="清空全部长期事实（入撤销栈，可回滚）" ' + (facts.length ? '' : 'disabled') + '>清空</button>';
    const FS_ST = { waiting: ['等待', 'wa-vis-hidden'], developing: ['发展中', 'wa-vis-trace'], triggered: ['已触发', 'wa-vis-public'], recycled: ['已回收', 'wa-vis-public'], dropped: ['已放弃', ''] };
    const sRows = [];
    fsArr.forEach(function (f, i) {
      if (!f) return;
      if (!hit(f.content)) return;
      const meta = FS_ST[f.status] || [f.status || '?', ''];
      sRows.push('<div class="wa-item">' + esc(f.content) + ' <span class="wa-badge ' + meta[1] + '">' + esc(meta[0]) + '</span>'
        + ' <span class="wa-dim">链' + ((f.links || []).length) + '｜' + esc(_msTs(f.at)) + '</span> ' + _msRefBadge(f.refs)
        + ' <button class="wa-btn wa-mini" data-fsst="' + i + '" title="推进伏笔状态：等待→发展中→已触发→已回收">⏩' + esc(meta[0]) + '</button>'
        + ' <button class="wa-btn wa-mini" data-fsdrop="' + i + '" title="放弃该伏笔（标记为已放弃，不再参与注入）">弃</button>'
        + ' <button class="wa-btn wa-mini" data-fsdel="' + i + '" title="删除该伏笔（可经撤销编辑回滚）">删除</button></div>');
    });
    out += '<div class="wa-sec">伏笔生命周期（' + fsArr.length + '）</div>'
      + '<div class="wa-list">' + (sRows.join('') || '<div class="wa-empty">' + (fsArr.length ? '无匹配' : '尚无伏笔') + '</div>') + '</div>';
    if (pf.length) {
      const pRows = pf.filter(function (x) { return hit(x && (x.memory || x.text)); }).slice(-20).map(function (x) {
        return '<div class="wa-item"><b>' + esc((x && x.name) || '?') + '</b> <span class="wa-dim">' + esc(_msTs(x && x.at)) + '</span><div class="wa-dim">' + esc(String((x && (x.memory || x.text)) || '').slice(0, 160)) + '</div></div>';
      });
      out += '<div class="wa-sec">个人主观记忆（' + pf.length + '）</div><div class="wa-list">' + (pRows.join('') || '<div class="wa-empty">无匹配</div>') + '</div>';
    }
    // v2.209.0（优化 6）：编年史行带**记录锚点** —— 键 `chronicle:<条 id>` 必须与
    //   chronicle-view 的行身份同源：那边 `ref = clean(c.id, 40) || ('chr:' + rows.length)`
    //   （没有 id 的老纪事按序号兜底）。这里逐字照抄同一判据，于是「检索跳过来要停的那一条」
    //   与「本页这一条」是同一个串；对不上时定位如实报 rec-not-rendered，不假装停准了。
    const cRows = chron.map(function (c, ci) {
      const ref = String((c && c.id) || '') || ('chr:' + ci);
      return { c: c, ref: ref };
    }).filter(function (x) { return hit(x.c && x.c.title) || hit(x.c && x.c.summary); })
      .slice(-40).reverse().map(function (x) {
        const c = x.c;
        return '<div class="wa-item wa-dim"><span data-rec="' + esc('chronicle:' + x.ref) + '">'
          + esc(c.title || '') + ' — ' + esc(String(c.summary || '').slice(0, 100))
          + '</span> <span class="wa-dim">' + esc(_msTs(c.at)) + '</span> ' + _msRefBadge(c.refs) + '</div>';
      });
    out += '<div class="wa-sec">编年史（' + chron.length + '，示最近 40）</div><div class="wa-list">' + (cRows.join('') || '<div class="wa-empty">' + (chron.length ? '无匹配' : '暂无纪事') + '</div>') + '</div>';
    out += '<div class="wa-sec">溯源审计<span class="wa-dim">（记忆条目 <-> 原始楼层，现算现验）</span></div>';
    out += (function () {
      try {
        if (!WA.timeline || !WA.timeline.unionRefs || !WA.timeline.auditRefs) return '<div class="wa-empty">溯源引擎未加载</div>';
        const groups = [];
        L0.concat(L1, L2, L3).forEach(function (x) { if (x && x.refs) groups.push(x.refs); });
        fsArr.forEach(function (x) { if (x && x.refs) groups.push(x.refs); });
        pf.forEach(function (x) { if (x && x.refs) groups.push(x.refs); });
        chron.forEach(function (x) { if (x && x.refs) groups.push(x.refs); });
        const merged = WA.timeline.unionRefs(groups);
        const a = WA.timeline.auditRefs(merged);
        const n = (a.refs || []).length;
        if (!n) return '<div class="wa-item wa-dim">全部记忆条目均无溯源引用（尚未记录来源楼层）</div>';
        return '<div class="wa-item"><b>' + (a.valid ? '全部有效' : '存在失效引用') + '</b>'
          + '<div class="wa-dim">覆盖楼层 ' + a.startLayer + '-' + a.endLayer + '｜引用 ' + n + ' 处'
          + (a.changed && a.changed.length ? '｜<span class="wa-log-warn">正文已变 ' + a.changed.length + '</span>' : '')
          + (a.missing && a.missing.length ? '｜<span class="wa-log-error">楼层缺失 ' + a.missing.length + '</span>' : '') + '</div>'
          + '<div class="wa-dim">「正文已变」= 记忆入库后该楼层被编辑/重掷，记忆已与正文不同源；「楼层缺失」= 引用指向的楼层已不存在。</div>'
          + _msRefToggle('ALL', merged) + '</div>';
      } catch (e) { return '<div class="wa-empty">溯源审计失败（' + esc(e && e.message) + '）</div>'; }
    })();
    out += '<div id="wa-mem-out" class="wa-out"></div>';
    return out;
  }
  // ══ 段体结束 ══
  function __wrap(f) { return function () { __apply(); return f.apply(null, arguments); }; }
  WA.panelSegPages2 = {
    VERSION: VERSION,
    bind: bind,
    renderPeople: __wrap(renderPeople),
    renderWorld: __wrap(renderWorld),
    renderMemory: __wrap(renderMemory)
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('ui/pages/panel-seg-pages2', VERSION);
})();
