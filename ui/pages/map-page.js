/**
 * WorldAxis ui/pages/map-page.js (v2.588.0) — MAP-5：地图页（底图的生成、体检、检查与导出）
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   v2.587.0 有编辑模型（engines/map-editor.js）、有能按 doc 画五层的渲染分支
 *   （render/map-viewport.js 的 opts.doc）、v2.588.0 有了生成器（engines/map-generator.js），
 *   但**玩家/作者没有任何一页能把它们接起来**：此前地图只有一处调用（geo-tracker 的 locate），
 *   `ui/pages/` 七个文件里没有地图页。本页就是那一个入口。
 *
 * ── 本页的纪律（与前几页同一口径）────────────────────────────────
 *   1. **零业务逻辑**：抽地名、算几何、落地全部在引擎里；本页只调读口、拼 HTML、绑按钮。
 *   2. **缺席即报读数缺口**：模块没装载就说没装载，不画一张空图假装「这里本来就没东西」。
 *   3. **每个数都有出处**：页面上的计数直接取 `mapEditor.counts()` / `mapGenerator.diagnose()`，
 *      不自己累加、不自己猜。
 *   4. **一次操作的结果要留痕**：生成/体检/预演/校验/清空的结果写进 LAST，页面重绘后仍然可见
 *      ——「点完按钮界面刷新，结果没了」是本仓付过的价（v2.6.0 的 ✓ 已保存）。
 *   5. **只读操作不许有副作用**：「素材体检」与「预演」都不碰文档（引擎侧同一条纪律的调用侧）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  // V37 B5：本页新增「路网与断点」块（routeRecompute 的唯一产品读面）。
  const VER = '2.648.0';

  // 上一次操作的读数（模块级：面板重绘不丢，跨页切回来也还在，但**不进存档**——它是交互痕迹）
  const LAST = { kind: '', at: 0, ok: null, text: '' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) {
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '&') return '&amp;';
      // 引号用码点拼：文件层会把某些字面实体还原，属性值里还原成裸引号就会破结构。
      return String.fromCharCode(38) + 'quot;';
    });
  }
  function n(v) { return (typeof v === 'number' && isFinite(v)) ? v : 0; }
  function setLast(kind, r) {
    LAST.kind = kind;
    LAST.at = WA.clock?.wallNow?.() ?? null;
    LAST.ok = !!(r && r.ok);
    LAST.text = summarize(kind, r);
    return LAST;
  }
  /** 把引擎返回值压成一行人话。**只转述，不评价**：失败就贴原因与原样数值。 */
  function summarize(kind, r) {
    const x = r || {};
    if (kind === 'generate') {
      if (!x.ok) return '生成失败：' + (x.reason || '?') + (x.why ? ('（' + x.why + '）') : '') + (x.hint ? (' · ' + x.hint) : '');
      const c = x.counts || {};
      return '已生成：落地 ' + n(x.appliedCount) + ' 条 / 被拒 ' + n(x.rejectedCount) + ' 条'
        + ' · 素材 ' + n(x.entries) + ' 条（' + (x.sourceKind || '?') + '）抽到地名 ' + n(x.places)
        + (x.dropped ? ('（截断 ' + x.dropped + '）') : '')
        + ' · 图层 水' + n(c.terrains) + ' 区' + n(c.regions) + ' 街区' + n(c.subs) + ' 路' + n(c.roads) + ' 点' + n(c.pois)
        + ' · 指纹 ' + (x.fingerprint || '—');
    }
    if (kind === 'scan') {
      if (!x.ok && !n(x.entries)) return '素材体检：' + (x.reason || '?') + (x.why ? ('（' + x.why + '）') : '') + (x.hint ? (' · ' + x.hint) : '');
      if (!n(x.places)) return '素材体检：读 ' + n(x.entries) + ' 条（' + (x.kind || '?') + '）⇒ 一个地名都没抽到（' + (x.why || '素材里没有后缀词表能识别的名字') + '）';
      return '素材体检：读 ' + n(x.entries) + ' 条（' + (x.kind || '?') + '）⇒ 地名 ' + n(x.places) + ' 个'
        + (x.dropped ? ('（截断 ' + x.dropped + '）') : '') + ' · 共现 ' + n(x.edges) + ' 条 · 预演几何 ' + n(x.ops) + ' 条'
        + (x.sample ? (' · 例：' + x.sample) : '');
    }
    if (kind === 'plan') {
      if (!x.ok) return '预演失败：' + (x.reason || '?') + (x.hint ? (' · ' + x.hint) : '');
      const c = x.counts || {};
      return '预演：将落 ' + ((x.ops || []).length) + ' 条几何 · 水' + n(c.terrains) + ' 区' + n(c.regions)
        + ' 街区' + n(c.subs) + ' 路' + n(c.roads) + ' 点' + n(c.pois)
        + ' · 素材 ' + n(x.entries) + ' 条抽到地名 ' + n(x.places) + '（' + (x.note || '') + '）';
    }
    if (kind === 'check') {
      if (!x.ok && x.reason) return '校验未跑：' + x.reason;
      const v = x.violations || x.vio || [];
      return '校验：' + (v.length ? ('发现 ' + v.length + ' 处问题（' + v.slice(0, 4).map(function (q) { return q.kind + ':' + (q.name || q.id || '?'); }).join('、') + (v.length > 4 ? ' …' : '') + '）') : '无冲突');
    }
    if (kind === 'clear') {
      return x.ok ? ('已清空：文档回到空白（' + n(x.width) + '×' + n(x.height) + '），撤销栈同时清空') : ('清空失败：' + (x.reason || '?'));
    }
    if (kind === 'set') {
      return x.ok === false ? ('画布未改：' + (x.reason || '?')) : ('画布改为 ' + n(x.width) + '×' + n(x.height) + '（下一次生成生效）');
    }
    if (kind === 'export') {
      return x.ok ? ('已导出 ' + n(x.size) + ' 字符 JSON，见下方文本框（可复制）') : ('导出失败：' + (x.reason || '?'));
    }
    return '';
  }

  function localGazette() {
    const g = WA.atlas?.localGazette?.();
    if (!g?.ok) return '<p class="wa-dim">'+(g?.reason === 'disabled' ? '地方图志未启用。' : '地方记录暂时读不到。')+'</p>';
    if (!g.places.length) return '<p class="wa-dim">还没有登记公开地点。</p>';
    return '<div data-local-gazette>' + g.places.map(p => '<details' + (p.name === g.here ? ' open' : '') + '><summary>'
      + esc(p.name) + (p.name === g.here ? ' · 你在此处' : '') + '</summary>'
      + (p.layout ? '<p>固定位置：' + esc(p.layout) + '</p>' : '')
      + (p.roads.length ? '<p>相邻道路：' + p.roads.map(r => esc(r.to) + '（' + esc(r.minutes) + ' 分钟）' + (r.guide ? '：' + esc(r.guide) : '')).join('、') + '</p>' : '')
      + (p.items.length ? '<ul>' + p.items.map(i => '<li><b>' + esc(i.kind) + ' · ' + esc(i.title) + '</b>'
        + (i.text ? '：' + esc(i.text) : '') + '</li>').join('') + '</ul>' : '<p>暂无当地公开记录。</p>') + '</details>').join('') + '</div>';
  }

  // V33 EX3：人在哪 —— 按地点列出在此处的人、正在来此处的人（到站时间、下一站），位置不明的单列。
  //   只读 whereabouts.board()（world.where + dayRoute + calendar 合成的唯一读口），每条标来源。
  function peopleBoard() {
    const b = WA.whereabouts && typeof WA.whereabouts.board === 'function' ? (function () { try { return WA.whereabouts.board(); } catch (e) { return null; } })() : null;
    if (!b || !b.ok) return '<p class="wa-dim" data-wa-whereabouts="absent">人物位置读不到（engines/whereabouts.js 未装载）。</p>';
    if (!b.total) return '<p class="wa-dim" data-wa-whereabouts="empty">还没有登记过位置的人。</p>';
    const src = function (r) { return '<span class="wa-dim">（' + r.sources.map(esc).join(' + ') + '）</span>'; };
    const who = function (r, coming) {
      return '<li data-wa-person="' + esc(r.name) + '"><b>' + esc(r.name) + '</b> '
        + (coming ? '从' + esc(r.from) + '来，还剩 ' + esc(r.left) + ' 分钟' + (r.eta ? '，约 ' + esc(r.eta) + ' 到' : '') : esc(r.text))
        + (r.next ? ' · ' + esc(r.next) : r.nextState === 'outside-limit' ? ' · 下一站未读取（人数上限）' : ' · 下一站未知') + ' ' + src(r) + '</li>';
    };
    const arrivals = b.arrivals || [];
    const queue = arrivals.length ? '<details data-wa-arrivals><summary>即将到站（' + arrivals.length + '）</summary><ol>'
      + arrivals.map(r => '<li>' + esc(r.name) + ' → ' + esc(r.to) + ' · ' + esc(r.left) + ' 分钟' + (r.eta ? ' · ' + esc(r.eta) : '') + '</li>').join('') + '</ol></details>' : '';
    return '<div data-wa-whereabouts="board">' + queue + b.places.map(function (g) {
      return '<details open><summary>' + esc(g.place) + '（在此 ' + g.here.length + ' · 在来的路上 ' + g.coming.length + '）</summary><ul>'
        + g.here.map(function (r) { return who(r, false); }).join('')
        + g.coming.map(function (r) { return who(r, true); }).join('') + '</ul></details>';
    }).join('')
      + (b.unknown.length ? '<details><summary>位置不明（' + b.unknown.length + '）</summary><ul>' + b.unknown.map(function (r) { return who(r, false); }).join('') + '</ul></details>' : '')
      + '</div>';
  }

  // V37 B5（EXV37-14）：路网与断点 —— **routeRecompute 在产品源面的唯一读面**。
  //   为什么放在这一页：地图页已经是「按文档画五层」的入口，路网就是其中一层。
  //   为什么必须真读：引擎只在 ui/pages/ 子目录里有读者时，静态读面看不见 ⇒ 会被判「零读 ns」。
  //   读数纪律：路条数取 roads().count（已滤掉缺 from/to 的几何边，不自己数）、
  //   断点条数取 blocked().count；地貌引擎缺席时**判不了，不当作 0**。
  function roadBoard() {
    const rr = WA.routeRecompute;
    if (!rr || typeof rr.roads !== 'function') {
      return '<p class="wa-dim" data-wa-road="absent">路网读不到（engines/route-recompute.js 未装载）—— 这不是「没有路」，是未能读取的项目。</p>';
    }
    let rd = null, bl = null;
    try { rd = rr.roads(); } catch (e) { rd = { ok: false, reason: 'threw' }; }
    if (!rd || rd.ok !== true) {
      return '<p class="wa-dim" data-wa-road="noreads">路网读不到：' + esc((rd && rd.reason) || '?')
        + '（atlas 与地图文档里都没有带 from/to 的路）。</p>';
    }
    try { bl = (typeof rr.blocked === 'function') ? rr.blocked(rd.roads) : null; } catch (e) { bl = { ok: false, reason: 'threw' }; }
    const st = (typeof rr.stat === 'function') ? rr.stat() : null;
    const cuts = (bl && bl.ok === true) ? (bl.blocked || []) : null;
    const line = '<div class="wa-dim" data-wa-road="board">路网 <b>' + n(rd.count) + '</b> 条（来源 ' + esc(rd.source || '?') + '）'
      + (cuts === null
        ? (' · 断点判不了：' + esc((bl && bl.reason) || 'blocked-absent') + '（没有地貌重塑就读不出哪条路被掐断，<b>不当作 0</b>）')
        : (' · 断点 <b>' + cuts.length + '</b> 处'))
      + (st ? (' · 重算 <b>' + n(st.recomputes) + '</b> 次' + (st.lastReason ? ('（最近一次：' + esc(st.lastReason) + '）') : '')) : '')
      + '</div>';
    const list = (cuts && cuts.length)
      ? ('<details data-wa-road-cuts><summary>被掐断的路（' + cuts.length + '）</summary><ul>'
        + cuts.slice(0, 12).map(function (x) {
          const rup = x.rupture ? ('（' + esc(x.rupture.kind || '?') + '，严重度 ' + n(x.rupture.severity) + '）') : '';
          return '<li data-wa-cut="' + esc(x.id) + '"><b>' + esc(x.from) + ' → ' + esc(x.to) + '</b>' + rup + '</li>';
        }).join('')
        + (cuts.length > 12 ? ('<li class="wa-dim">…另有 ' + (cuts.length - 12) + ' 处</li>') : '')
        + '</ul></details>')
      : '';
    return line + list
      + '<div class="wa-dim">读法：断点是从最短路里**摘掉**的边 —— 摘掉之后还能不能到、要多走几跳、代价多少，由重算按起终点现算；不预存第二套路网。</div>';
  }

  function render() {
    const viewEditor = WA.mapEditor;
    const viewGenerator = WA.mapGenerator;
    const doc = (viewEditor && typeof viewEditor.doc === 'function') ? viewEditor.doc() : null;
    const counts = (viewEditor && typeof viewEditor.counts === 'function') ? viewEditor.counts() : null;
    const total = counts ? (n(counts.terrains) + n(counts.regions) + n(counts.subs) + n(counts.pois) + n(counts.roads)) : 0;
    const fp = (doc && viewEditor && typeof viewEditor.fingerprint === 'function') ? viewEditor.fingerprint() : null;
    const gs = (viewGenerator && typeof viewGenerator.getSettings === 'function') ? viewGenerator.getSettings() : null;
    const dg = (viewGenerator && typeof viewGenerator.diagnose === 'function') ? viewGenerator.diagnose() : null;

    let wbAll = 0, wbSel = 0;
    try {
      if (WA.worldbook && typeof WA.worldbook.peekEntries === 'function') {
        wbAll = (WA.worldbook.peekEntries() || []).length;
        wbSel = (typeof WA.worldbook.getSelectedIds === 'function') ? (WA.worldbook.getSelectedIds() || []).length : 0;
      }
    } catch (e) { wbAll = 0; wbSel = 0; }

    const head = '<div class="wa-sec">地图 —— 底图按卡内素材现场生成</div>'
      + '<div class="wa-dim">数据流：世界书条目 → 抽地名（后缀词表 + 边界扫描）→ 一批编辑操作 → map-editor 落地 → viewport 画五层。'
      + '生成不另造一份几何：整批之后 <b>revert</b> 逆序删回，编辑器自己的 undo 也照旧可用。</div>'
      + '<div class="wa-dim">素材：世界书缓存 <b>' + wbAll + '</b> 条'
      + (wbSel ? ('，已选 <b>' + wbSel + '</b> 条（只读已选）') : '（没勾选 ⇒ 读全量缓存）')
      + ' · 画布 ' + (gs ? (n(gs.width) + '×' + n(gs.height)) : '—') + ' 世界单位（未定标，米数为 null）'
      + '</div>';

    const bar = '<div class="wa-row">'
      + '<button class="wa-btn" id="wa-map-gen" title="按世界书素材生成一张底图（先清空再落）">生成底图</button>'
      + '<button class="wa-btn wa-mini" id="wa-map-scan" title="看这份卡里能抽出哪些地名，一个字节都不落">素材体检</button>'
      + '<button class="wa-btn wa-mini" id="wa-map-plan" title="只算不落：看会生成多少几何，文档不变">预演</button>'
      + '<button class="wa-btn wa-mini" id="wa-map-check" title="纯函数冲突检查（重名/退化/重叠），不改文档">校验</button>'
      + '<button class="wa-btn wa-mini" id="wa-map-clear" title="文档回到空白（撤销栈同时清空）">清空</button>'
      + '<button class="wa-btn wa-mini" id="wa-map-export" title="导出编辑器 JSON（可复制，作为底图存档）">导出 JSON</button>'
      + '</div>';

    const setBar = '<div class="wa-row">'
      + '<span class="wa-dim">画布</span>'
      + '<input id="wa-map-w" class="wa-input" type="number" title="底图宽度（像素）—— 生成器按此比例铺路网与街区" style="width:82px" value="' + (gs ? n(gs.width) : 1600) + '"/>'
      + '<span class="wa-dim">×</span>'
      + '<input id="wa-map-h" class="wa-input" type="number" title="底图高度（像素）—— 与宽度共同决定街区密度" style="width:82px" value="' + (gs ? n(gs.height) : 1200) + '"/>'
      + '<button class="wa-btn wa-mini" id="wa-map-set" title="写进生成器设置（走设置总线，带边界校验）">应用</button>'
      + '<span class="wa-dim">改动只影响下一次生成</span>'
      + '</div>';

    const last = LAST.kind
      ? ('<div id="wa-map-last" class="wa-dim">· 上一次（' + LAST.kind + '）：' + esc(LAST.text) + '</div>')
      : '';
    const out = '<div class="wa-out" id="wa-map-out">' + last + '</div>';

    let canvas;
    if (!viewEditor) {
      canvas = '<div class="wa-dim" id="wa-map-absent">地图编辑模块缺席（engines/map-editor.js 未装载）—— 这不是「没有地图」，是未能读取的项目</div>';
    } else if (!doc || !total) {
      canvas = '<div class="wa-dim" id="wa-map-empty">底图还是空的（世界坐标 ' + (doc ? (n(doc.width) + '×' + n(doc.height)) : '未建文档') + '）。'
        + '点「生成底图」按卡内素材落一张；也可以在编辑器 JSON 面板导入。</div>';
    } else if (WA.mapViewport && typeof WA.mapViewport.renderSvgScene === 'function') {
      try {
        canvas = WA.mapViewport.renderSvgScene({
          width: n(doc.width), height: n(doc.height),
          viewBox: '0 0 ' + n(doc.width) + ' ' + n(doc.height),
          doc: doc
        });
      } catch (e) {
        canvas = '<div class="wa-dim">渲染失败：' + esc(String((e && e.message) || e)) + '</div>';
      }
    } else {
      canvas = '<div class="wa-dim" id="wa-map-noviewport">渲染模块缺席（render/map-viewport.js 未装载）—— 几何在，画不出来是未能读取的项目</div>';
    }

    const stat = '<div class="wa-dim">当前文档：'
      + (doc
        ? ('水 <b>' + n(counts && counts.terrains) + '</b> · 区 <b>' + n(counts && counts.regions) + '</b> · 街区 <b>' + n(counts && counts.subs)
          + '</b> · 路 <b>' + n(counts && counts.roads) + '</b> · 点 <b>' + n(counts && counts.pois) + '</b>'
          + ' · version ' + n(doc.version) + ' · 指纹 ' + (fp || '—'))
        : '尚未建文档')
      + (dg ? (' · 生成器：跑 ' + n(dg.stat && dg.stat.runs) + ' 次 · 成图 ' + n(dg.stat && dg.stat.generated)
        + ' 张 · 拒收 ' + n(dg.stat && dg.stat.opsRejected) + ' 条 · 预演 ' + n(dg.stat && dg.stat.plans)
        + ' 次 · 词表 ' + n(dg.suffixes) + ' 项') : '')
      + '</div>';

    return '<section><h3>人在哪</h3>' + peopleBoard() + '</section>'
      + '<section><h3>这地方装得下什么</h3>' + capacityBoard() + '</section>'
      + '<section><h3>地方图志</h3>' + localGazette() + '</section>'
      + '<section><h3>路网与断点</h3>' + roadBoard() + '</section>' + head + bar + setBar + out + stat
      + '<div id="wa-map-canvas" class="wa-map-canvas" style="height:420px;overflow:auto;border:1px solid rgba(255,255,255,0.08);border-radius:6px;margin-top:8px">' + canvas + '</div>'
      + '<div class="wa-dim">读法：面（水/区/街区）在下、路（线）在中、点（POI）在上；每个面/点都带 data-name，可在控制台按名字查。</div>'
      + '<textarea id="wa-map-json" class="wa-input" title="生成结果原文（只读）—— 逐条 addPoly/addRect/addRoad/addPoi，点「导出」后可复制" style="display:none;width:100%;height:120px;margin-top:6px" readonly></textarea>';
  }

  /** 重绘本页（goPage 同页也会 renderBody，见 ui/panel.js 的 goPage）。 */
  function refresh() {
    try {
      if (WA.ui && typeof WA.ui.goPage === 'function') WA.ui.goPage('map');
    } catch (e) { /* 面板还没 mount：不刷也不报 */ }
  }
  function out(html) {
    const el = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('wa-map-out') : null;
    if (el) el.innerHTML = html;
  }
  function showLast() {
    if (!LAST.kind) return;
    out('<div class="wa-dim">· 上一次（' + LAST.kind + '）：' + esc(LAST.text) + '</div>');
  }

  function bind(root, onAfter) {
    if (!root || typeof root.querySelector !== 'function') return { ok: false, reason: 'no-root' };
    const q = function (s) { return root.querySelector(s); };
    const gen = WA.mapGenerator;
    const ed = WA.mapEditor;

    const bGen = q('#wa-map-gen');
    if (bGen && typeof bGen.onclick !== 'function') {
      bGen.onclick = function () {
        if (!gen || typeof gen.generate !== 'function') { LAST.kind = 'generate'; LAST.ok = false; LAST.text = '生成器未装载（engines/map-generator.js）'; showLast(); return; }
        const r = gen.generate({ mode: 'fresh' });
        setLast('generate', r);
        refresh();
        if (typeof onAfter === 'function') onAfter(r);
      };
    }

    // 素材体检：**只读**。让用户先看清「我的卡里到底能抽出什么名字」再决定要不要生成 ——
    //   否则「点了生成，出来一张不像我世界的图」只能靠猜原因。
    const bScan = q('#wa-map-scan');
    if (bScan && typeof bScan.onclick !== 'function') {
      bScan.onclick = function () {
        if (!gen || typeof gen.readSources !== 'function') { LAST.kind = 'scan'; LAST.ok = false; LAST.text = '生成器未装载'; showLast(); return; }
        const src = gen.readSources({});
        if (!src.ok) { setLast('scan', src); showLast(); return; }
        const hv = gen.harvest(src.texts);
        const g2 = (typeof gen.getSettings === 'function') ? gen.getSettings() : { width: 1600, height: 1200 };
        const pl = gen.plan(hv, { width: n(g2.width) || 1600, height: n(g2.height) || 1200 });
        setLast('scan', {
          ok: hv.places.length > 0, entries: src.entries, kind: src.kind,
          places: hv.places.length, dropped: hv.dropped, edges: hv.edges.length,
          ops: (pl && pl.ops) ? pl.ops.length : 0,
          sample: hv.places.slice(0, 12).map(function (p) { return p.name; }).join('、'),
          why: hv.places.length ? '' : '素材里没有后缀词表能识别的名字'
        });
        showLast();
      };
    }

    const bPlan = q('#wa-map-plan');
    if (bPlan && typeof bPlan.onclick !== 'function') {
      bPlan.onclick = function () {
        if (!gen || typeof gen.generate !== 'function') { LAST.kind = 'plan'; LAST.ok = false; LAST.text = '生成器未装载'; showLast(); return; }
        const r = gen.generate({ mode: 'fresh', dryRun: true });
        setLast('plan', r);
        showLast();
      };
    }

    const bCheck = q('#wa-map-check');
    if (bCheck && typeof bCheck.onclick !== 'function') {
      bCheck.onclick = function () {
        if (!ed || typeof ed.check !== 'function') { LAST.kind = 'check'; LAST.ok = false; LAST.text = '编辑器未装载'; showLast(); return; }
        const r = ed.check();
        setLast('check', r);
        showLast();
      };
    }

    const bClear = q('#wa-map-clear');
    if (bClear && typeof bClear.onclick !== 'function') {
      bClear.onclick = function () {
        if (!ed || typeof ed.newDoc !== 'function') { LAST.kind = 'clear'; LAST.ok = false; LAST.text = '编辑器未装载'; showLast(); return; }
        const g2 = (gen && typeof gen.getSettings === 'function') ? gen.getSettings() : { width: 1600, height: 1200 };
        const r = ed.newDoc(g2.width, g2.height);
        setLast('clear', Object.assign({ width: g2.width, height: g2.height }, r || {}));
        refresh();
      };
    }

    // 画布尺寸：走生成器设置（设置总线 + bounds 校验）。它是「有 bounds 的设置项必须能在面板上改」
    //   这条口径的一个最小示范 —— 不是只能改 localStorage。
    const bSet = q('#wa-map-set');
    if (bSet && typeof bSet.onclick !== 'function') {
      bSet.onclick = function () {
        const wEl = q('#wa-map-w'), hEl = q('#wa-map-h');
        if (!gen || typeof gen.setSettings !== 'function') { setLast('set', { ok: false, reason: '生成器未装载' }); showLast(); return; }
        const w = Number(wEl && wEl.value), h = Number(hEl && hEl.value);
        const r = gen.setSettings({ width: w, height: h });
        setLast('set', (r && r.ok === false) ? r : { ok: true, width: w, height: h });
        if (r && r.ok === false) { showLast(); return; }
        refresh();
      };
    }

    const bExport = q('#wa-map-export');
    if (bExport && typeof bExport.onclick !== 'function') {
      bExport.onclick = function () {
        const ta = q('#wa-map-json');
        if (!ed || typeof ed.exportJSON !== 'function') { setLast('export', { ok: false, reason: 'map-editor 未装载' }); showLast(); return; }
        const json = ed.exportJSON();
        if (!json) { setLast('export', { ok: false, reason: 'no-document' }); showLast(); return; }
        if (ta) {
          ta.style.display = '';
          ta.value = json;
          try { ta.select(); } catch (e) {}
        }
        setLast('export', { ok: true, size: json.length });
        showLast();
      };
    }
    return { ok: true, bound: { gen: !!bGen, scan: !!bScan, plan: !!bPlan, check: !!bCheck, clear: !!bClear, set: !!bSet, export: !!bExport } };
  }

  /** 这地方装得下什么（v2.651.0 · OPV38-09 接 EXV38-08 capacity-read）。
   *   为什么在这里：地图页已经有「人在哪 / 地方图志 / 路网与断点」，唯独没有「这处场所
   *   此刻缺什么服务」—— 而 `service-network` 与 `environmental-capacity` 早就在算。
   *   三条纪律：
   *     ① 只读：只调 capacityRead.view()，不碰 store、不落盘、不改任何设施；
   *     ② 名字从文档来：地名取自 map-editor 的文档（不自己拼一份「猜的地名」）；
   *     ③ cap/used 的语义照念引擎的注：**服务位**，不是人数上限。
   */
  function capacityBoard() {
    if (!WA.capacityRead || typeof WA.capacityRead.view !== 'function') {
      return '<div class="wa-dim" id="wa-cap-absent">承载读取方式缺席（engines/capacity-read.js 未装载）—— 这不是「这里不缺东西」，是未能读取的项目</div>';
    }
    let names = [];
    try {
      const d = (WA.mapEditor && typeof WA.mapEditor.doc === 'function') ? WA.mapEditor.doc() : null;
      const push = function (x) {
        const nm = x && x.name ? String(x.name).trim() : '';
        if (nm && names.indexOf(nm) < 0) names.push(nm);
      };
      ['regions', 'subs', 'pois'].forEach(function (k) {
        if (d && Array.isArray(d[k])) d[k].forEach(push);
      });
    } catch (e) { names = []; }
    if (!names.length) {
      return '<div class="wa-dim" id="wa-cap-empty">这张图上还没有带名字的地方 —— 先有地方，才谈「装得下什么」</div>';
    }
    const rows = names.slice(0, 5).map(function (nm) {
      let r = null;
      try { r = WA.capacityRead.view(nm); } catch (e) { r = null; }
      if (!r || typeof r !== 'object') return '<li><b>' + esc(nm) + '</b><span class="wa-dim">读取失败（不是空的）</span></li>';
      if (r.ok === false) return '<li><b>' + esc(nm) + '</b><span class="wa-dim">拒收：' + esc(String(r.reason || '?')) + '</span></li>';
      const bits = [];
      if (r.cap !== null && r.cap !== undefined) bits.push('服务位 ' + n(r.cap) + ' / 在运转 ' + n(r.used));
      if (Array.isArray(r.shortOf) && r.shortOf.length) bits.push('缺：' + r.shortOf.join('、'));
      if (Array.isArray(r.tight) && r.tight.length) bits.push('余量见底：' + r.tight.join('、'));
      return '<li><b>' + esc(nm) + '</b><span class="wa-dim">' + esc(bits.join(' · ') || '什么都还没立') + '</span></li>';
    }).join('');
    return '<div class="wa-dim">（数来自 <code>WA.capacityRead.view()</code>：cap / used 是**服务位**，不是人数上限；'
      + '压力档与缺口逐条念 owner 的读数，本页不自算阈值）</div>'
      + '<ul class="wa-list wa-cap-list">' + rows + '</ul>'
      + (names.length > 5 ? '<div class="wa-dim">只列前 5 处（这张图上一共 ' + names.length + ' 个带名字的地方）。</div>' : '');
  }

  WA.panelMapPage = {
    localGazette, peopleBoard, roadBoard,
    render: render,
    bind: bind,
    /** 只读快照（给锁与诊断用；不含 DOM）。 */
    snapshot: function () {
      return {
        last: { kind: LAST.kind, ok: LAST.ok, text: LAST.text, at: LAST.at },
        hasEditor: !!(WA.mapEditor && typeof WA.mapEditor.doc === 'function'),
        hasGenerator: !!(WA.mapGenerator && typeof WA.mapGenerator.generate === 'function'),
        // V37 B5：路网读面是否在线（缺它就说明 routeRecompute 没装载，页面会自己报读数缺口）。
        hasRoute: !!(WA.routeRecompute && typeof WA.routeRecompute.roads === 'function'),
        counts: (WA.mapEditor && typeof WA.mapEditor.counts === 'function') ? WA.mapEditor.counts() : null
      };
    },
    ver: VER
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/map-page.js', { kind: 'ui', ver: VER });
  }
})();
