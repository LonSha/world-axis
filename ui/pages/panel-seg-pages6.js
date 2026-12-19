'use strict';
/**
 * ui/pages/panel-seg-pages6.js — 面板页面渲染段体（v2.670.0 · A 方案第二阶段）
 *
 * 拆的是什么：ui/panel.js 里 renderWriteDesk / renderBranchDiff / renderBootDesk / renderDriveDesk / renderProfileEditor / renderSediment / renderDeskOut 的函数体搬到本文件，**逐字未改**，
 *   面板侧只留一段转发（`// <<<OPV2670-PAGES6 ...>>>` 标记包住）。重组机制见 tests/panel-source.js：
 *   把标记块整段换回段体，于是引用面门禁 / 死子面读数 / 文本锚点在重组面上逐字可见 ——
 *   拆文件不该让任何判据的可见面变窄。
 *
 * 为什么拆：A 方案第二阶段（不引框架的组件化）。拆的是文件边界，不是行为：
 *   渲染结果逐字节相同，控件 id 一个没改，按钮行为仍由面板的 bindBody 统一处理。
 *
 * 依赖注入（为什么不是复制）：段体引用的 esc 是面板闭包里的东西。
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
  let esc = null;
  let __v38TW = null;
  function __apply() {
    esc = __d.esc;
    __v38TW = __d.__v38TW;
  }
  // ══ 段体开始（原 ui/panel.js 3832–5178 行，逐字搬迁，一个字符未改）══
  function renderWriteDesk() {
    const D = WA.writeDesk;
    if (!D || typeof D.catalog !== 'function') return '<div class="wa-empty">手动操作暂不可用</div>';
    const cat = D.catalog();
    if (!cat || cat.ok !== true) {
      return '<div class="wa-empty">暂时读不到操作清单（writeDesk.catalog ' + esc(cat && cat.reason || 'unavailable') + '）</div>';
    }
    const rows = cat.rows || [];
    const byNs = {};
    rows.forEach(function (r) { (byNs[r.ns] = byNs[r.ns] || []).push(r); });
    const st = (typeof D.stat === 'function') ? D.stat() : {};
    const nsOpts = Object.keys(byNs).sort().map(function (ns) {
      return '<option value="' + esc(ns) + '">' + esc(ns) + '（' + byNs[ns].length + ' 项）</option>';
    }).join('');
    return `
      <div class="wa-sec">手动操作</div>
      <div class="wa-dim">可用操作 <b>${rows.length}</b> 项 · 已执行 <b>${st.calls || 0}</b> 次 · 成功 <b>${st.ok || 0}</b> 次</div>
      <div class="wa-row">
        功能：<select id="wa-wdesk-ns" class="wa-inp" aria-label="选择功能">${nsOpts}</select>
        <button class="wa-btn" id="wa-wdesk-load" title="查看此功能的操作和所需参数">查看操作</button>
        <button class="wa-btn" id="wa-wdesk-stat" title="查看执行次数和最近一次失败原因">执行记录</button>
      </div>
      <div id="wa-wdesk-ports" class="wa-out"></div>
      <div id="wa-wdesk-out" class="wa-out"></div>`;
  }
  function renderBranchDiff() {
    const bdcfg = (WA.branchDiff && WA.branchDiff.getSettings) ? WA.branchDiff.getSettings() : null;
    return `
      <div class="wa-sec">分支语义比较与选择性移植(N8)<span class="wa-dim">(只读：不改世界、不改分支)</span></div>
      <div class="wa-dim">行身份取自 world-snapshot 的 IDENTITY_REFS；缺身份键的行如实落 noIdentity，不按位置配对。历史项默认不可重放。</div>
      <label class="wa-row"><input id="wa-bd-enabled" type="checkbox" ${(bdcfg && bdcfg.enabled) ? 'checked' : ''}/> 启用分支语义比较</label>
      <label class="wa-row"><input id="wa-bd-history" type="checkbox" ${(bdcfg && bdcfg.includeHistory) ? 'checked' : ''}/> 放行历史项(逐行标 history)</label>
      <div class="wa-row">
        <input id="wa-bd-a" class="wa-input" placeholder="A 存档 id"/>
        <input id="wa-bd-b" class="wa-input" placeholder="B 存档 id"/>
        <button class="wa-btn" id="wa-bd-diff">语义比较</button>
      </div>
      <div class="wa-row">
        <input id="wa-bd-base" class="wa-input" placeholder="基点存档 id"/>
        <button class="wa-btn" id="wa-bd-tri">三方比较</button>
        <button class="wa-btn" id="wa-bd-cat">面清单</button>
      </div>
      <div class="wa-row">
        <input id="wa-bd-src" class="wa-input" placeholder="移植源 id"/>
        <input id="wa-bd-dst" class="wa-input" placeholder="目标 id"/>
        <input id="wa-bd-classes" class="wa-input" placeholder="限定类(留空=四类全)"/>
        <button class="wa-btn" id="wa-bd-plan">移植计划</button>
        <button class="wa-btn" id="wa-bd-stat">诊断</button>
      </div>
      <div id="wa-bd-out" class="wa-out"></div>${__v38TW()}`;
  }
  function renderBootDesk() {
    const bp = (WA.playableBlueprint && typeof WA.playableBlueprint.listSamples === 'function')
      ? WA.playableBlueprint.listSamples() : null;
    if (!bp || bp.ok !== true) {
      return '<div class="wa-sec">开局工作台</div>'
        + '<div class="wa-item wa-log-warn">no-blueprint：候选蓝图读不出（playableBlueprint ' + esc((bp && bp.reason) || 'unavailable') + '）。</div>'
        + '<div class="wa-dim">怎么导入蓝图：到「工具」页的存档槽 / 配置包出口导入，或经 actionDesk 调 <code>playableBlueprint.installSample</code>。</div>';
    }
    const samples = bp.samples || [];
    const seed = (WA.playableSeed && typeof WA.playableSeed.view === 'function')
      ? (function () { try { return WA.playableSeed.view(); } catch (e) { return null; } })() : null;
    const seedLine = seed
      ? ('开局将添加 <b>' + esc(String(seed.planned || 0)) + '</b> 行'
        + '（目标 ' + (seed.counts && seed.counts.goal || 0) + ' · 日程 ' + (seed.counts && seed.counts.schedule || 0)
        + ' · 羁绊 ' + (seed.counts && seed.counts.bond || 0) + ' · 名册 ' + (seed.counts && seed.counts.roster || 0) + '）'
        + ((seed.noSource && seed.noSource.length) ? ' · 无源跳过 ' + seed.noSource.length + ' 行' : ''))
      : '暂时无法预览开局内容。';
    return `
      <div class="wa-sec">选择开局方案</div>
      <div class="wa-dim">已有世界内容时不能重新开局，以免覆盖现有进度。</div>
      <div class="wa-item">${seedLine}</div>
      <div class="wa-row">${samples.map(function (s) {
        return '<button class="wa-btn" data-boot-sample="' + esc(s.id) + '" title="蓝图：' + esc(s.label) + '（' + esc(s.theme || '') + '）">开局：' + esc(s.label) + '</button>';
      }).join('') || '<span class="wa-dim">（无候选蓝图）</span>'}</div>
      <div id="wa-boot-out" class="wa-out"></div>`;
  }
  function renderDriveDesk() {
    const R = WA.l3Registry;
    const RD = WA.roundDrivers;
    if (!R || !RD) return '<div class="wa-empty">暂时无法读取每轮运行记录。</div>';
    const driverRows = RD.DRIVERS || [];
    const drivers = driverRows.map(function (d) { return d.engine; });
    const roundAttemptCount = driverRows.filter(function (d) { return !d.needsDays; }).length;
    const st = (typeof RD.stat === 'function') ? RD.stat() : {};
    return `
      <div class="wa-sec">每轮运行情况</div>
      <div class="wa-dim">
        累计轮次 <b>${st.runs || 0}</b> · 成功运行 <b>${st.ok || 0}</b> · 驱动名单 ${drivers.length} 项 · 每轮零参尝试 ${roundAttemptCount} 项。</div>
      <div class="wa-row"><button class="wa-btn" id="wa-drive-view" title="查看各项功能是否参与本轮，以及无法运行的原因">刷新运行状态</button></div>
      <div id="wa-drive-out" class="wa-out"></div>
      <div class="wa-sec">推进功能使用情况</div>
      ${(function () {
        try {
          const P = WA.pushApiRegistry;
          if (!P || !Array.isArray(P.ENTRIES)) return '<div class="wa-dim">暂时读不到功能清单。</div>';
          const pst = (typeof P.stat === 'function') ? P.stat() : null;
          const rows = P.ENTRIES.map(function (e) {
            return '<div class="wa-kv"><span>' + esc(e.api) + '</span><b>' + esc(e.cls) + '</b></div>'
              + '<div class="wa-dim">　' + esc(String(e.reason || '')) + '</div>';
          });
          return (pst ? '<div class="wa-dim">已检查 ' + esc(String(pst.total)) + ' 条</div>' : '') + rows.join('');
        } catch (e) { return '<div class="wa-dim">读取失败（' + esc(String(e && e.message || e).slice(0, 60)) + '）</div>'; }
      })()}`;
  }
  function renderProfileEditor(name) {
    const p = WA.registry.getProfile(name);
    const vals = {
      personality: (p.personality || []).map(x => x.text || x).join('\n'),
      worldview: (p.worldview || []).map(x => x.text || x).join('\n'),
      family: (p.family || []).map(x => x.text || x).join('\n'),
      memory: (p.memory || []).map(x => x.text || x).join('\n'),
      relationships: (p.relationships || []).map(x => [x.target, x.relation, x.dynamic].join(' | ')).join('\n')
    };
    const ta = (id, label, hint, v) => `<div class="wa-sec">${label} <span class="wa-dim">${hint}</span></div><textarea id="${id}" class="wa-ta" placeholder="${hint}">${esc(v)}</textarea>`;
    return `<div class="wa-item"><b>「${esc(name)}」人物档案</b><div class="wa-dim">每行一条。保存后作为该 NPC 的认知边界与性格锚点（独白推演/观测切片共同消费）。</div></div>`
      + ta('wa-prof-personality', '性格', '每行一条性格锚点', vals.personality)
      + ta('wa-prof-worldview', '观念', '每行一条价值取向', vals.worldview)
      + ta('wa-prof-family', '家庭', '每行一条家庭关系', vals.family)
      + ta('wa-prof-memory', '经历', '每行一条关键经历', vals.memory)
      + ta('wa-prof-relationships', '关系动态', '每行：对象 | 关系 | 最新动态', vals.relationships)
      + `<div class="wa-row"><button class="wa-btn wa-mini" id="wa-prof-save">保存档案（整节替换）</button>`
      + `<button class="wa-btn wa-mini" id="wa-prof-clear">清空档案</button></div>`
      + `<div id="wa-prof-msg" class="wa-dim"></div>`;
  }
  function renderSediment() {
    const cfg = (WA.sediment && WA.sediment.getSettings) ? WA.sediment.getSettings() : null;
    const en = !!(cfg && cfg.enabled);
    const traces = (WA.sediment && WA.sediment.TRACES) || ['minor', 'marked', 'scar'];
    const labels = (WA.sediment && WA.sediment.LABEL) || {};
    const opt = function (t) {
      return '<option value="' + t + '"' + (t === 'marked' ? ' selected' : '') + '>' + esc(labels[t] || t) + '</option>';
    };
    return `
      <div class="wa-sec">世界沉积层（此地的历史痕迹）</div>
      <div class="wa-dim">痕迹是「这个地方发生过什么」，不是「谁此刻在场」。三档 <b>隐约可见 / 清晰可辨 / 遍地残骸</b>，
        随时间只降档、<b>不消失</b>（降到传说档即永驻）——「这里曾经遍地残骸」是事实，不因为后来有人扫了地就假装没发生过。</div>
      <label class="wa-row"><input id="wa-sed-enabled" type="checkbox" ${en ? 'checked' : ''}/> 启用世界沉积层</label>
      <div class="wa-row"><input id="wa-sed-place" class="wa-input" placeholder="地点（不填 = 此刻所在的场景）"/><select id="wa-sed-trace" class="wa-input wa-w60" aria-label="痕迹档（隐约可见/清晰可辨/遍地残骸）">${traces.map(opt).join('')}</select></div>
      <div class="wa-row"><input id="wa-sed-key" class="wa-input" placeholder="事实键（同一地点同一键只记一次）"/><input id="wa-sed-text" class="wa-input" placeholder="痕迹描述（如「墙根下还留着弹孔」）"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-sed-settle" title="登记一条痕迹。**这是本模块唯一的写入操作** —— 痕迹只能被登记，不能被推断。同一地点同一键重复登记只刷新痕迹与时间，且痕迹**只升不降**（后来者不许把「遍地残骸」降回「隐约可见」）">登记痕迹</button><button class="wa-btn" id="wa-sed-feel" title="读此地（只读）：列出此处全部痕迹与**当前**档位。衰减是现算的、不写回字段 —— 写回即第二原始记录。查不到就说查不到，不回落成「这里什么都没有发生过」">读此地</button></div>
      <div class="wa-row"><button class="wa-btn" id="wa-sed-block" title="注入块预览（只读）：把此刻会递进正文的那一段原样打出来。传说档不进块（它已是最久远的底噪，再占预算就挤掉了近事）">注入块预览</button><button class="wa-btn" id="wa-sed-stat" title="沉积台账（几处地方 / 几条痕迹 / 几条已降到传说档 / 三容器上限）。空集如实报 0，不编造">台账读数</button><button class="wa-btn" id="wa-sed-places" title="地点沉积台账（只读）：一屏列出**哪些地方还留着事**、各自当前最强档与有几条仍可辨。与「台账读数」的区别：那个报总数，这个报**分布**。只列已沉积过的地点 —— world 里有但没沉积过的地方不进表（「这里什么都没发生」与「这里是一处空地点」是两句话）">地点沉积台账</button></div>
      <div id="wa-sed-out" class="wa-out"></div>`;
}
  function renderDeskOut(b) {
    if (!b || !b.ok) return '读不到行动桌：' + esc(String((b && b.reason) || 'unknown'));
    let html = '<div class="wa-dim">视角人物 <b>' + esc(b.person) + '</b>　'
      + '可执行 <b>' + b.counts.ready + '</b>／需准备 <b>' + b.counts.prepare + '</b>／不可执行 <b>' + b.counts.blocked + '</b></div>';
    (b.groups || []).forEach(function (g) {
      if (!g.on) { html += '<div class="wa-sec">' + esc(g.kind) + '</div><div class="wa-dim">已关闭或不可用（' + esc(g.note || 'off') + '）—— 本组不提供操作</div>'; return; }
      if (!g.rows.length) { html += '<div class="wa-sec">' + esc(g.kind) + '</div><div class="wa-dim">此刻没有可安排的事</div>'; return; }
      html += '<div class="wa-sec">' + esc(g.kind) + '</div>';
      g.rows.forEach(function (r) {
        const tag = r.state === 'ready' ? '可执行' : (r.state === 'prepare' ? '需准备' : '不可执行');
        html += '<div class="wa-row"><span class="wa-dim">[' + tag + ']</span> ' + esc(r.label)
          + ' <span class="wa-dim">' + esc(r.why || '') + '</span>'
          + (r.state === 'blocked' ? '' : ' <button class="wa-btn" data-desk-act="' + esc(r.id) + '">执行</button>')
          + '</div>';
      });
    });
    return html;
  }
  // ══ 段体结束 ══
  function __wrap(f) { return function () { __apply(); return f.apply(null, arguments); }; }
  WA.panelSegPages6 = {
    VERSION: VERSION,
    bind: bind,
    renderWriteDesk: __wrap(renderWriteDesk),
    renderBranchDiff: __wrap(renderBranchDiff),
    renderBootDesk: __wrap(renderBootDesk),
    renderDriveDesk: __wrap(renderDriveDesk),
    renderProfileEditor: __wrap(renderProfileEditor),
    renderSediment: __wrap(renderSediment),
    renderDeskOut: __wrap(renderDeskOut)
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('ui/pages/panel-seg-pages6', VERSION);
})();
