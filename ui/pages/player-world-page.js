/**
 * WorldAxis ui/pages/player-world-page.js — 玩家「世间」页（v2.631.0，R316）
 *
 * ── 它治什么 ────────────────────────────────────────────────────
 *   前五项（R310 身家 / R311 行动 / R312 待办 / R313 存档 / R314 所知）都是「一台引擎一个页面」的形态；
 *   但盘点剩下的缺口，是一整层「城市里正在发生的事」—— 集市开没开、夜巡走到哪、哪里在烧、
 *   谁在两头撮合、谁去问了卦、街坊立了什么契、盐引发了几张、城里忌讳什么、
 *   近来出了哪几场祸、公议上有什么、乡里成了什么惯例、谁答应了什么、各人此刻在做什么。
 *   这十三件事全都已经建好了引擎、开发者面看得到，而 `ui/` 对它们的引用数**都是 0**。
 *
 * ── 一句话：一页装十三块，每块只读一条读口 ─────────────────────────
 *   不聚合、不换算、不排序（引擎给什么顺序就是什么顺序）、不猜语义。
 *   每块只有四句话可选：引擎不在场 / 被关掉 / 读不出来 / 在场但没有。
 *   四句话必须长得不一样 —— 这是全仓反复治过的那类谎：把「服务没开」写成「你没有」。
 *
 * ── 三条硬契约 ────────────────────────────────────────────────
 *   ① **缺席即点名**：引擎不在场时报 `engines/*.js` 文件名并说「接线缺口」，
 *      绝不渲染成 0 或「暂无」；
 *   ② **零写世界**：只调读口（view / stat / list*），不碰 store 写面、不发事务、零控件；
 *      （`cityFolklore` 的禁忌清单没有「列全部」导出，本页按 `WA.store.get()` 的
 *      **只读快照**取 id 再调 `getTaboo(id)`——这是一处**如实登记的例外**，它仍然零写。）
 *   ③ **`esc/sec/empty` 由 `ui/journal.js` 注入**，本页不自带兜底（转义单一真源）。
 *
 * ── 刻意不做 ──────────────────────────────────────────────────
 *   · 不把 `enabled === false` 说成「没有」：关掉是**选择**，没有是**状态**；
 *   · 不把引擎的拒收码翻译成好消息：`ok !== true` 时原样念 `reason`；
 *   · 不加任何一个会写世界的按钮（这一页全部是「看一眼」，不是「动一下」）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.631.0';

  /** 引擎缺席判定：只认「命名空间在不在 / 读口是不是函数」，不猜内部状态。 */
  function absenceOf(nsName, file, needFns) {
    const ns = WA[nsName];
    if (!ns) return '`' + file + '` 未装载';
    const miss = (needFns || ['view']).filter(function (f) { return typeof ns[f] !== 'function'; });
    if (miss.length) return '`' + file + '` 在场但缺少 ' + miss.join(' / ') + '（装载面残缺）';
    return null;
  }
  function paint(ctx, title, body) { return ctx.sec(title, body); }
  function hint(ctx, t) { return t ? '<p class="wj-hint">' + ctx.esc(t) + '</p>' : ''; }
  function listOf(ctx, rows, titleOf, metaOf, tail) {
    const esc = ctx.esc;
    const items = rows.map(function (r) {
      if (!r || typeof r !== 'object') return '';
      const t = titleOf(r);
      const m = (metaOf(r) || []).filter(function (x) { return x !== '' && x !== null && x !== undefined; });
      return '<li><b>' + esc(String(t == null ? '（没名字）' : t)) + '</b>'
        + '<span>' + esc(m.join(' · ')) + '</span></li>';
    }).join('');
    const more = tail && tail.total > rows.length
      ? '还有 ' + (tail.total - rows.length) + ' 条没列（一共 ' + tail.total + ' 条）。' : (tail && tail.hint) || '';
    return (items ? '<ul class="wj-list wj-world">' + items + '</ul>' : '')
      + hint(ctx, more);
  }

  /** 十三块：每块一条读口。`rows` 缺省时用 `counts` 只说数。 */
  const BLOCKS = [
    { id: 'festival', title: '节庆与集市', ns: 'festivalFair', file: 'engines/festival-fair.js',
      nothing: '这城里没摆过摊',
      read: function () { return WA.festivalFair.view(); },
      counts: function (v) { return [['摊位', v.stalls], ['在摆', v.open]]; },
      rows: function (v) { return v.rows; },
      rowTitle: function (r) { return r.name || r.id || r.kind; },
      rowMeta: function (r) { return ['摊 ' + (r.id || '?'), r.status, r.sold != null ? '卖出 ' + r.sold : '', r.traffic != null ? '客流 ' + r.traffic : '']; } },
    { id: 'watch', title: '夜间巡守', ns: 'nightWatch', file: 'engines/night-watch.js',
      nothing: '夜里没人巡过',
      read: function () { return WA.nightWatch.view(); },
      counts: function (v) { return [['更次', v.beats], ['违规', v.violations], ['回报', v.reports]]; },
      rows: function (v) { return v.rows; },
      rowTitle: function (r) { return r.where || r.place || r.id || r.watchId; },
      rowMeta: function (r) { return [r.id, r.state || r.status, r.at != null ? '第 ' + r.at + ' 更' : '']; } },
    { id: 'fire', title: '火情', ns: 'fireWatch', file: 'engines/fire-watch.js',
      nothing: '没走水',
      read: function () { return WA.fireWatch.view(); },
      counts: function (v) { return [['在烧', v.burning]]; },
      rows: function (v) { return v.rows; },
      rowTitle: function (r) { return r.place || r.where || r.id; },
      rowMeta: function (r) { return [r.id, r.status, r.loss != null ? '损失 ' + r.loss : '']; } },
    { id: 'broker', title: '中间人', ns: 'brokerHouse', file: 'engines/broker-house.js',
      nothing: '没人两头撮合',
      read: function () { return WA.brokerHouse.view(); },
      counts: function (v) { return [['中间人', v.brokers], ['牵成的线', v.deals], ['被说坏的', v.defamedRows]]; },
      rows: function (v) { return v.rows; },
      rowTitle: function (r) { return r.title || r.id || r.kind; },
      rowMeta: function (r) { return [r.id, r.status, r.broker || r.brokerId || '']; } },
    { id: 'divination', title: '问卦记录', ns: 'divinationCraft', file: 'engines/divination-craft.js',
      nothing: '没人问过卦',
      read: function () { return WA.divinationCraft.view(); },
      counts: function (v) { return [['卦', v.casts]]; },
      rows: function (v) { return v.rows; },
      rowTitle: function (r) { return r.question || r.topic || r.id; },
      rowMeta: function (r) { return [r.id, r.kind || r.method, r.fulfilled === true ? '应了' : (r.fulfilled === false ? '没应' : '')]; } },
    { id: 'ward', title: '街坊契约', ns: 'wardCompact', file: 'engines/ward-compact.js',
      nothing: '街坊没立过契',
      read: function () { return WA.wardCompact.view(); },
      counts: function (v) { return [['街坊', v.wards], ['案子', v.cases], ['义仓', v.granaryRows]]; },
      rows: function (v) { return v.rows; },
      rowTitle: function (r) { return r.name || r.ward || r.id; },
      rowMeta: function (r) { return [r.id, r.state || r.status, r.members != null ? r.members + ' 户' : '']; } },
    { id: 'salt', title: '盐引', ns: 'saltFranchise', file: 'engines/salt-franchise.js',
      nothing: '没发过盐引',
      read: function () { return WA.saltFranchise.view(); },
      counts: function (v) { return [['盐引', v.charters], ['案子', v.cases]]; },
      rows: function (v) { return v.rows; },
      rowTitle: function (r) { return r.merchant || r.id; },
      rowMeta: function (r) { return [r.id, r.status || r.state, r.quota != null ? '引额 ' + r.quota : '']; } },
    { id: 'identity', title: '身份册', ns: 'identityLedger', file: 'engines/identity-ledger.js',
      nothing: '身份册里没记过人',
      read: function () { return WA.identityLedger.view(); },
      counts: function (v) { return [['在册', v.total], ['上限', v.cap]]; },
      rows: function (v) { return v.people; },
      rowTitle: function (r) { return r.name || r.id || r.who; },
      rowMeta: function (r) { return [r.role || r.kind || '', r.status || '']; } }
  ];

  /** 四个定制块：读口形状与上面不同，各自如实处理。 */
  function blockAftermath(ctx) {
    const a = absenceOf('aftermathImpact', 'engines/aftermath-impact.js', ['listIncidents']);
    if (a) return paint(ctx, '伤亡与善后', ctx.empty('这一层缺席：' + a + ' —— 不是没出过事，是接线缺口。'));
    let rows = null, err = '';
    try { rows = WA.aftermathImpact.listIncidents(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, '伤亡与善后', ctx.empty('读不出来（' + ctx.esc(err) + '）—— 不是没出过事。'));
    if (!Array.isArray(rows)) return paint(ctx, '伤亡与善后', ctx.empty('读口没返回清单 —— 这是读不出来，不是没出过事。'));
    if (!rows.length) return paint(ctx, '伤亡与善后', ctx.empty('引擎在场，也的确没记下过祸事。'));
    const body = listOf(ctx, rows.slice(0, 5), function (r) {
      return r.title || r.kind || r.id || r.placeId;
    }, function (r) {
      return [r.placeId, r.status, r.severity != null ? '重 ' + r.severity : '', r.faultParty ? '归咎 ' + r.faultParty : ''];
    }, { total: rows.length });
    return paint(ctx, '伤亡与善后（' + rows.length + '）', body);
  }
  function blockFolklore(ctx) {
    const a = absenceOf('cityFolklore', 'engines/city-folklore.js', ['getTaboo']);
    if (a) return paint(ctx, '城里的忌讳', ctx.empty('这一层缺席：' + a + ' —— 不是没忌讳，是接线缺口。'));
    // 唯一一处「读 store 快照」：引擎没有「列全部禁忌」的导出，只有 getTaboo(id)。
    let bag = null;
    try {
      const st = WA.store && typeof WA.store.get === 'function' ? (WA.store.get() || {}) : {};
      bag = st && st.cityFolklore && Array.isArray(st.cityFolklore.taboos) ? st.cityFolklore.taboos : null;
    } catch (e) { bag = null; }
    if (!bag) return paint(ctx, '城里的忌讳', ctx.empty('读不到方言簿（store 取不到或还没建过这一层）—— 这是读不出来，不是没有忌讳。'));
    if (!bag.length) return paint(ctx, '城里的忌讳', ctx.empty('引擎在场，城里没立过忌讳。'));
    const rows = [];
    bag.slice(0, 5).forEach(function (t) {
      if (!t) return;
      let full = null;
      try { full = WA.cityFolklore.getTaboo(t.tabooId || t.id); } catch (e) { full = null; }
      rows.push(full || t);
    });
    const body = listOf(ctx, rows, function (r) { return r.title || r.tabooId || r.id; }, function (r) {
      return [r.tabooId || r.id, r.state || r.status, r.reason || ''];
    }, { total: bag.length });
    return paint(ctx, '城里的忌讳（' + bag.length + '）', body);
  }
  function blockAgenda(ctx) {
    const a = absenceOf('publicAgenda', 'engines/public-agenda.js', ['viewAgenda']);
    if (a) return paint(ctx, '公议', ctx.empty('这一层缺席：' + a + ' —— 不是没有议题，是接线缺口。'));
    let v = null, err = '';
    try { v = WA.publicAgenda.viewAgenda(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, '公议', ctx.empty('读不出来（' + ctx.esc(err) + '）—— 不是没有议题。'));
    if (!v || typeof v !== 'object' || v.ok !== true) {
      const why = v && v.reason ? String(v.reason) : 'no-return';
      return paint(ctx, '公议', ctx.empty('公议没有给出清单（reason: ' + ctx.esc(why) + '）—— 这条拒收码说的是「没读到」，不是「没人提过」。'));
    }
    const rows = Array.isArray(v.visibleProposals) ? v.visibleProposals : [];
    const redacted = Number(v.redactedCount || 0);
    if (!rows.length && !redacted) return paint(ctx, '公议', ctx.empty('引擎在场，这会儿没人提过事。'));
    const body = listOf(ctx, rows.slice(0, 5), function (r) { return r.title || r.id; }, function (r) {
      return [r.placeId, r.state || r.status, r.groupName || r.byGroup || ''];
    }, { total: rows.length, hint: redacted ? '另有 ' + redacted + ' 件密议：你不在允许旁听的圈子里（看不全，不是没有）。' : '' });
    return paint(ctx, '公议（' + rows.length + '）', body);
  }
  function blockCustom(ctx) {
    const a = absenceOf('customLax', 'engines/custom-lax.js', ['listPrecedents', 'listPromises']);
    if (a) return paint(ctx, '惯例与承诺', ctx.empty('这一层缺席：' + a + ' —— 不是没成过惯例，是接线缺口。'));
    let pres = null, prom = null, err = '';
    try { pres = WA.customLax.listPrecedents(); prom = WA.customLax.listPromises(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, '惯例与承诺', ctx.empty('读不出来（' + ctx.esc(err) + '）—— 不是没成过惯例。'));
    const p1 = Array.isArray(pres) ? pres : [];
    const p2 = Array.isArray(prom) ? prom : [];
    if (!p1.length && !p2.length) return paint(ctx, '惯例与承诺', ctx.empty('引擎在场，乡里还没成过惯例、也没人放过话。'));
    let html = '';
    if (p1.length) {
      html += '<p class="wj-hint">惯例（' + p1.length + '）</p>' + listOf(ctx, p1.slice(0, 3), function (r) {
        return r.title || r.name || r.rule || r.id;
      }, function (r) { return [r.placeId || r.orgId, r.status]; }, { total: p1.length });
    }
    if (p2.length) {
      html += '<p class="wj-hint">放过的说辞（' + p2.length + '）</p>' + listOf(ctx, p2.slice(0, 3), function (r) {
        return r.content || r.text || r.title || r.id;
      }, function (r) { return [r.promiser ? '许给 ' + r.promiser : '', r.status]; }, { total: p2.length });
    }
    return paint(ctx, '惯例与承诺', html);
  }
  function blockRoutine(ctx) {
    const a = absenceOf('routinePacing', 'engines/routine-pacing.js', ['listActors']);
    if (a) return paint(ctx, '各人在做什么', ctx.empty('这一层缺席：' + a + ' —— 不是没有动静，是接线缺口。'));
    let rows = null, err = '';
    try { rows = WA.routinePacing.listActors(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, '各人在做什么', ctx.empty('读不出来（' + ctx.esc(err) + '）—— 不是没有动静。'));
    if (!Array.isArray(rows)) return paint(ctx, '各人在做什么', ctx.empty('读口没返回清单 —— 这是读不出来。'));
    if (!rows.length) return paint(ctx, '各人在做什么', ctx.empty('引擎在场，还没有人的作息被记下。'));
    const body = listOf(ctx, rows.slice(0, 5), function (r) { return r.name || r.id; }, function (r) {
      return [r.role, r.disposition || r.state, r.preset || ''];
    }, { total: rows.length });
    return paint(ctx, '各人在做什么（' + rows.length + '）', body);
  }

  function stdBlock(cfg, ctx) {
    const a = absenceOf(cfg.ns, cfg.file, ['view']);
    if (a) return paint(ctx, cfg.title, ctx.empty('这一层缺席：' + a + ' —— 不是' + cfg.nothing + '，是接线缺口。'));
    let v = null, err = '';
    try { v = cfg.read(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, cfg.title, ctx.empty('读不出来（' + ctx.esc(err) + '）—— 不是' + cfg.nothing + '。'));
    if (!v || typeof v !== 'object') return paint(ctx, cfg.title, ctx.empty('读口没有返回值 —— 这是读不出来，不是' + cfg.nothing + '。'));
    if (v.ok !== true) {
      const why = v.reason || v.hint || 'no-return';
      return paint(ctx, cfg.title, ctx.empty('读口拒收（' + ctx.esc(String(why)) + '）—— 这条拒收码说的是「没读到」，不是' + cfg.nothing + '。'));
    }
    const counts = cfg.counts ? cfg.counts(v) : null;
    const rows = cfg.rows ? cfg.rows(v) : null;
    if (!counts && !rows) return paint(ctx, cfg.title, ctx.empty('这个读口没有可显示的字段 —— 这是接线缺口。'));
    let body = '';
    if (counts) body += hint(ctx, counts.map(function (c) { return c[0] + ' ' + c[1]; }).join(' · '));
    if (Array.isArray(rows)) {
      if (!rows.length) body += ctx.empty('引擎在场，' + cfg.nothing + '。');
      else body += listOf(ctx, rows.slice(0, 5), cfg.rowTitle, cfg.rowMeta, { total: rows.length });
    }
    return paint(ctx, counts ? cfg.title + '（' + counts.map(function (c) { return c[1]; }).join(' / ') + '）' : cfg.title, body);
  }

  function page(s, ctx) {
    ctx = ctx || {};
    if (typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<div class="wj-empty">「世间」这一页缺注入符号（esc / sec / empty 由 ui/journal.js 提供）'
        + ' —— 这是接线缺口，不是城里没事。</div>';
    }
    let html = '';
    BLOCKS.forEach(function (cfg) { html += stdBlock(cfg, ctx); });
    html += blockAftermath(ctx);
    html += blockFolklore(ctx);
    html += blockAgenda(ctx);
    html += blockCustom(ctx);
    html += blockRoutine(ctx);
    html += '<p class="wj-hint">这一页把城里正在发生、而玩家一直看不到的十三件事摆出来，'
      + '每一块只读一条读口：不替你算、不替你选、不写世界。</p>';
    return html;
  }

  /** 十三块的 id 清单（判据面点名的锚点，加块必先加这里）。 */
  const IDS = BLOCKS.map(function (b) { return b.id; }).concat(['aftermath', 'folklore', 'agenda', 'custom', 'routine']);
  WA.playerWorldPage = { VERSION: VERSION, page: page, BLOCKS: BLOCKS, IDS: IDS };
})();
