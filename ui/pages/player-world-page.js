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
    if (miss.length) return '`' + file + '` 在场但缺少 ' + miss.join(' / ') + '（功能加载不完整）';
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
    if (a) return paint(ctx, '伤亡与善后', ctx.empty('此功能不可用：' + a + ' —— 不是没出过事，是这项功能暂不可用。'));
    let rows = null, err = '';
    try { rows = WA.aftermathImpact.listIncidents(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, '伤亡与善后', ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没出过事。'));
    if (!Array.isArray(rows)) return paint(ctx, '伤亡与善后', ctx.empty('这一面没返回清单 —— 这是读不出来，不是没出过事。'));
    if (!rows.length) return paint(ctx, '伤亡与善后', ctx.empty('的确还没记下过祸事。'));
    const body = listOf(ctx, rows.slice(0, 5), function (r) {
      return r.title || r.kind || r.id || r.placeId;
    }, function (r) {
      return [r.placeId, r.status, r.severity != null ? '重 ' + r.severity : '', r.faultParty ? '归咎 ' + r.faultParty : ''];
    }, { total: rows.length });
    return paint(ctx, '伤亡与善后（' + rows.length + '）', body);
  }
  function blockFolklore(ctx) {
    const a = absenceOf('cityFolklore', 'engines/city-folklore.js', ['getTaboo']);
    if (a) return paint(ctx, '城里的忌讳', ctx.empty('此功能不可用：' + a + ' —— 不是没忌讳，是这项功能暂不可用。'));
    // 唯一一处「读 store 快照」：引擎没有「列全部禁忌」的导出，只有 getTaboo(id)。
    let bag = null;
    try {
      const st = WA.store && typeof WA.store.get === 'function' ? (WA.store.get() || {}) : {};
      bag = st && st.cityFolklore && Array.isArray(st.cityFolklore.taboos) ? st.cityFolklore.taboos : null;
    } catch (e) { bag = null; }
    if (!bag) return paint(ctx, '城里的忌讳', ctx.empty('读不到方言簿（store 取不到或还没建过这一层）—— 这是读不出来，不是没有忌讳。'));
    if (!bag.length) return paint(ctx, '城里的忌讳', ctx.empty('城里还没立过忌讳。'));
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
    if (a) return paint(ctx, '公议', ctx.empty('此功能不可用：' + a + ' —— 不是没有议题，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.publicAgenda.viewAgenda(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, '公议', ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没有议题。'));
    if (!v || typeof v !== 'object' || v.ok !== true) {
      const why = v && v.reason ? String(v.reason) : 'no-return';
      return paint(ctx, '公议', ctx.empty('公议没有给出清单（reason: ' + ctx.esc(why) + '）—— 这条拒绝原因说的是「没读到」，不是「没人提过」。'));
    }
    const rows = Array.isArray(v.visibleProposals) ? v.visibleProposals : [];
    const redacted = Number(v.redactedCount || 0);
    if (!rows.length && !redacted) return paint(ctx, '公议', ctx.empty('这会儿没人提过事。'));
    const body = listOf(ctx, rows.slice(0, 5), function (r) { return r.title || r.id; }, function (r) {
      return [r.placeId, r.state || r.status, r.groupName || r.byGroup || ''];
    }, { total: rows.length, hint: redacted ? '另有 ' + redacted + ' 件密议：你不在允许旁听的圈子里（看不全，不是没有）。' : '' });
    return paint(ctx, '公议（' + rows.length + '）', body);
  }
  function blockCustom(ctx) {
    const a = absenceOf('customLax', 'engines/custom-lax.js', ['listPrecedents', 'listPromises']);
    if (a) return paint(ctx, '惯例与承诺', ctx.empty('此功能不可用：' + a + ' —— 不是没成过惯例，是这项功能暂不可用。'));
    let pres = null, prom = null, err = '';
    try { pres = WA.customLax.listPrecedents(); prom = WA.customLax.listPromises(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, '惯例与承诺', ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没成过惯例。'));
    const p1 = Array.isArray(pres) ? pres : [];
    const p2 = Array.isArray(prom) ? prom : [];
    if (!p1.length && !p2.length) return paint(ctx, '惯例与承诺', ctx.empty('乡里还没成过惯例、也没人放过话。'));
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
    if (a) return paint(ctx, '各人在做什么', ctx.empty('此功能不可用：' + a + ' —— 不是没有动静，是这项功能暂不可用。'));
    let rows = null, err = '';
    try { rows = WA.routinePacing.listActors(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, '各人在做什么', ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没有动静。'));
    if (!Array.isArray(rows)) return paint(ctx, '各人在做什么', ctx.empty('这一面没返回清单 —— 这是读不出来。'));
    if (!rows.length) return paint(ctx, '各人在做什么', ctx.empty('还没有人的作息被记下。'));
    const body = listOf(ctx, rows.slice(0, 5), function (r) { return r.name || r.id; }, function (r) {
      return [r.role, r.disposition || r.state, r.preset || ''];
    }, { total: rows.length });
    return paint(ctx, '各人在做什么（' + rows.length + '）', body);
  }

  /**
   * v2.647.0（V37 OPV37-03）：势力席位。
   *   接的是 EXV37-04（`schismSeats`）——「裂完之后席位归谁」的那本账。
   *   三条判据写在这里而不是引擎里：**两派同屏可比**、**席位数之和守恒**、**合派后回到原数**。
   *   守恒不是替玩家算一遍：引擎已经把 keep/split/total 三个数都给出来了，本块只做**核对**
   *   （三个数自己打自己的脸时，页面必须把「对不上」写在脸上，而不是照抄 total）。
   */
  function blockSeats(ctx) {
    const a = absenceOf('schismSeats', 'engines/schism-seats.js', ['read']);
    if (a) return paint(ctx, '势力席位', ctx.empty('此功能不可用：' + a + ' —— 不是没分过席，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.schismSeats.read(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, '势力席位', ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没分过席。'));
    if (!v || typeof v !== 'object') return paint(ctx, '势力席位', ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没分过席。'));
    if (v.ok !== true) {
      const why = v.reason || 'no-return';
      return paint(ctx, '势力席位', ctx.empty('这一面没读到（' + ctx.esc(String(why)) + '）—— 这条拒绝原因说的是「没读到」，不是没分过席。'));
    }
    const rows = Array.isArray(v.rows) ? v.rows : [];
    const tail = (function () {
      // 另外两台在这条链上各管一段，各自如实交代（有读口就读，没读口就说明没有）。
      const out = [];
      if (WA.factionSchism && typeof WA.factionSchism.triggerSchism === 'function') {
        out.push('裂不裂由 `engines/faction-schism.js` 判（它只判裂，不判怎么分）');
      } else {
        out.push('`engines/faction-schism.js` 未装载：这一页看不到「会不会裂」，只看得到「已经裂了怎么分」');
      }
      if (WA.shadowCouncil && typeof WA.shadowCouncil.view === 'function') {
        // v2.650.0（R244 收口）：读口补齐后这一层不再是「接线缺口」—— 改念现场读数。
        //   念不出来（抛错 / 非 ok）就明说念不出来，不拿零冒充「还没有密议」。
        const scv = (function () { try { return WA.shadowCouncil.view(); } catch (e) { return null; } })();
        if (scv && scv.ok) {
          out.push('密议：代理 ' + scv.agents + ' 名（越线 ' + scv.exposed + ' / 阈 ' + scv.exposureThreshold + '）'
            + ' · 死信箱 ' + scv.deadDrops + ' 处 · 待取密信 ' + scv.pendingLetters + ' 封'
            + '（累计投递 ' + scv.lettersDropped + ' / 收取 ' + scv.lettersRetrieved + '）');
        } else {
          out.push('`engines/shadow-council.js` 的这一面念不出数（这一层现在没有读数，不是「还没有密议」）');
        }
      } else if (WA.shadowCouncil) {
        out.push('`engines/shadow-council.js` 在场但**没有这一面**（只有写入操作与设置）—— 所以密议席次这一层仍是这项功能暂不可用');
      }
      return out.join('；');
    })();
    if (!rows.length) {
      return paint(ctx, '势力席位', ctx.empty('还没有哪一派分过席 —— 裂开之后才会有席位账。')
        + hint(ctx, tail));
    }
    const items = rows.slice(0, 5).map(function (r) {
      const s = r.seats || {};
      const keep = Number(s.keep || 0), split = Number(s.split || 0), total = Number(s.total || 0);
      const sumOk = (keep + split) === total;
      const kWho = (r.sects && r.sects.keep) ? r.sects.keep : '原派';
      const sWho = (r.sects && r.sects.split) ? r.sects.split : '新派';
      return '<li><b>' + ctx.esc(String(r.faction || r.id || '（没名字）')) + '</b>'
        + '<span>' + ctx.esc([
          kWho + ' ' + keep + ' 席',
          sWho + ' ' + split + ' 席',
          '原 ' + total + ' 席',
          r.state === 'rejoined' ? '已合派' : (sumOk ? '数目对得上' : '两派相加 ≠ 原席位数（对不上）'),
        ].join(' · ')) + '</span></li>';
    }).join('');
    return paint(ctx, '势力席位（' + rows.length + ' 派' + (v.split != null ? ' · 分家中 ' + v.split : '') + '）',
      '<ul class="wj-list wj-world">' + items + '</ul>'
      + hint(ctx, (rows.length > 5 ? '另有 ' + (rows.length - 5) + ' 派没列出来（一共 ' + rows.length + ' 派）。' : '') + tail));
  }

  /**
   * v2.647.0（V37 · B2 残项收口）：制度坏了要花什么修 —— EXV37-05（institutionRepair）。
   *
   * ── 为什么补这一块（不是「顺手加一块」）──────────────────────────────
   *   `engines/institution-repair.js` 是 EXV37-05 的落地：`cost()` 算钱/人望/天，
   *   `repair()` 消耗后回一档，`decayIfUnrepaired()` 每 4 回合掉一档。B2 收口时
   *   它**一台都没有玩家面引用**（`node tools/face-coverage.js --grep institution-repair`
   *   报 1 台不可见）—— 也就是「制度会烂、也能修」这件事玩家永远读不到。
   *   本块把它接上：坏到第几档、修它要多少，一行一行摆出来。
   *
   * ── 三条口径 ──────────────────────────────────────────────────────
   *   ① **档位上限只认引擎导出的 MAX_DAMAGE**（本页不写死 5）：引擎改了上限，
   *      页面跟着改，否则「5/5」会变成一个撒谎的分母。
   *   ② **代价原样搬 `need`**（钱/人望/天三个数都是引擎算的），本页不做任何加成 ——
   *      页面自己乘一遍品级，就是第二个定价真源。
   *   ③ **没登记 ≠ 都好着**：空表时明说「还没任何制度被登记」，不许写成「制度都好」。
   */
  function blockRepair(ctx) {
    const a = absenceOf('institutionRepair', 'engines/institution-repair.js', ['read']);
    if (a) return paint(ctx, '制度与修复', ctx.empty('此功能不可用：' + a + ' —— 不是制度都好着，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.institutionRepair.read(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, '制度与修复', ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是制度都好着。'));
    if (!v || typeof v !== 'object') return paint(ctx, '制度与修复', ctx.empty('这一面没有返回内容 —— 这是读不出来，不是制度都好着。'));
    if (v.ok !== true) {
      const why = v.reason || 'no-return';
      return paint(ctx, '制度与修复', ctx.empty('这一面没读到（' + ctx.esc(String(why)) + '）—— 这条拒绝原因说的是「没读到」，不是制度都好着。'));
    }
    const rows = Array.isArray(v.rows) ? v.rows : [];
    if (!rows.length) {
      return paint(ctx, '制度与修复', ctx.empty('还没有任何制度被登记 —— 这是没登记，不是「制度都好着」。'));
    }
    // 上限只认引擎导出的那一个（①）：导出面缺字段才退到 5，并把退让写在字面上。
    const maxDmg = (typeof WA.institutionRepair.MAX_DAMAGE === 'number' && WA.institutionRepair.MAX_DAMAGE > 0)
      ? WA.institutionRepair.MAX_DAMAGE : 5;
    const broken = rows.filter(function (r) { return Number(r && r.damage) > 0; });
    const items = rows.slice(0, 5).map(function (r) {
      const need = (r && r.need) || {};
      const dmg = Number(r && r.damage);
      const meta = [
        '坏到 ' + (isFinite(dmg) ? dmg : '读不出') + '/' + maxDmg + ' 档',
        '品级 ' + (r && r.tier != null ? r.tier : '读不出'),
        // 代价原样搬（②）：三个数都是引擎算的，本页不乘不加。
        '修它要 钱 ' + (need.money != null ? need.money : '读不出')
          + ' · 人望 ' + (need.favor != null ? need.favor : '读不出')
          + ' · 天 ' + (need.days != null ? need.days : '读不出'),
        dmg > 0
          ? (r && r.round != null ? '已 ' + r.round + ' 回合没人修' : '还没人修')
          : '还好着'
      ];
      return '<li><b>' + ctx.esc(String((r && r.inst) || '（没名字）')) + '</b>'
        + '<span>' + ctx.esc(meta.join(' · ')) + '</span></li>';
    }).join('');
    return paint(ctx, '制度与修复（' + broken.length + ' 个坏着 / 在册 ' + rows.length + '）',
      '<ul class="wj-list wj-world">' + items + '</ul>'
      + hint(ctx, rows.length > 5 ? '另有 ' + (rows.length - 5) + ' 个制度没列出来（一共 ' + rows.length + ' 个）。' : ''));
  }
  /**
   * v2.651.0（V38-B1）：形象与观感 —— 接 EXV38-01 形象合读 / EXV38-02 观感名声 / EXV38-03 易容现行。
   *   三台此前在 ui/ 的引用数都是 0（K1「读不到」）：玩家看得到零散属性，看不到「我此刻在别人眼里什么样」。
   *   本块把三台的只读 view() 摆成一屏；每一台各判「缺席 / 读不出 / 拒收 / 在场」，四句各不相同。
   *   这三行字面读点就是 module-cycle 的消费点（`WA.<ns>.view()`），也是 face-coverage 由「不可见」转「可见」的依据。
   *   本块只「看一眼」：零控件、零 store 写（同本页三铁律）。
   */
  function blockV38Faces(ctx) {
    const parts = [];
    // ① 形象合读（EXV38-01）
    (function () {
      const a = absenceOf('identityRead', 'engines/identity-read.js', ['view']);
      if (a) { parts.push(ctx.empty('形象合读缺席：' + a + ' —— 这是这项功能暂不可用，不是没有人立像。')); return; }
      let v = null, err = '';
      try { v = WA.identityRead.view(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
      if (err) { parts.push(ctx.empty('形象合读读取失败（' + ctx.esc(err) + '）—— 不是没有人立像。')); return; }
      if (!v || v.ok !== true) { parts.push(ctx.empty('形象合读拒收（' + ctx.esc(String((v && v.reason) || 'no-return')) + '）')); return; }
      parts.push(hint(ctx, '形象合读：' + (v.text || ('共 ' + (v.total || 0) + ' 项可合读'))));
    })();
    // ② 观感 / 名声（EXV38-02）
    (function () {
      const a = absenceOf('standing', 'engines/standing.js', ['view']);
      if (a) { parts.push(ctx.empty('观感缺席：' + a + ' —— 这是这项功能暂不可用，不是没有人有分量。')); return; }
      let v = null, err = '';
      try { v = WA.standing.view(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
      if (err) { parts.push(ctx.empty('观感读取失败（' + ctx.esc(err) + '）—— 不是没有人有分量。')); return; }
      if (!v || v.ok !== true) { parts.push(ctx.empty('观感拒收（' + ctx.esc(String((v && v.reason) || 'no-return')) + '）')); return; }
      parts.push(hint(ctx, '观感：' + (v.text || ('共 ' + (v.total || 0) + ' 项')) + '（由分量派生的观感，非背后议论）'));
    })();
    // ③ 易容现行（EXV38-03 的只读面；写入口在行动桌）
    (function () {
      const a = absenceOf('disguiseWrite', 'engines/disguise-write.js', ['view']);
      if (a) { parts.push(ctx.empty('易容缺席：' + a + ' —— 这是这项功能暂不可用，不是没人易过容。')); return; }
      let v = null, err = '';
      try { v = WA.disguiseWrite.view(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
      if (err) { parts.push(ctx.empty('易容读取失败（' + ctx.esc(err) + '）—— 不是没人易过容。')); return; }
      if (!v || v.ok !== true) { parts.push(ctx.empty('易容拒收（' + ctx.esc(String((v && v.reason) || 'no-return')) + '）')); return; }
      parts.push(hint(ctx, '易容现状：' + (v.text || '（无面具/无衣着登记）')));
    })();
    // ③ 谁眼里的我（OPV38-03 · 「找得到」）：名单上逐人给出他那一档。
    //   为什么不是「点一个人再出」：这一页是只读页，点击要另开一支分派；
    //   而「找得到」的真需求是**不用点也能看见每个人怎么看你**。逐人一行足够，
    //   点击展开留真宿主验收（已写进计划书的留面）。
    (function () {
      if (!WA.standing || typeof WA.standing.view !== 'function') {
        parts.push(ctx.empty('谁眼里的我缺席：观感这一面不在场（engines/standing.js）—— 这是这项功能暂不可用。'));
        return;
      }
      let list = [];
      try {
        list = (WA.powerAnchor && typeof WA.powerAnchor.list === 'function') ? (WA.powerAnchor.list() || []) : [];
      } catch (e) { list = []; }
      if (!Array.isArray(list) || !list.length) {
        parts.push(hint(ctx, '谁眼里的我：分量锚上还是空的 —— 先有人立了分量，才谈「他眼里的我」。'));
        return;
      }
      const rows = list.slice(0, 3).map(function (x) {
        const name = String((x && x.who) || '');
        if (!name) return '';
        let st = null;
        try { st = WA.standing.view(name); } catch (e) { st = null; }
        const t = (st && st.ok === true && st.text) ? String(st.text) : '这一位读不出来';
        return name + '：' + t;
      }).filter(function (x) { return !!x; });
      parts.push(hint(ctx, '谁眼里的我（' + rows.length + '/' + list.length + ' 人）—— ' + rows.join(' · ')));
    })();
    return paint(ctx, '形象与观感', parts.join(''));
  }
  function stdBlock(cfg, ctx) {
    const a = absenceOf(cfg.ns, cfg.file, ['view']);
    if (a) return paint(ctx, cfg.title, ctx.empty('此功能不可用：' + a + ' —— 不是「' + cfg.nothing + '」，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = cfg.read(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, cfg.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是「' + cfg.nothing + '」。'));
    if (!v || typeof v !== 'object') return paint(ctx, cfg.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是「' + cfg.nothing + '」。'));
    if (v.ok !== true) {
      const why = v.reason || v.hint || 'no-return';
      return paint(ctx, cfg.title, ctx.empty('这一面没读到（' + ctx.esc(String(why)) + '）—— 这条拒绝原因说的是「没读到」，不是「' + cfg.nothing + '」。'));
    }
    const counts = cfg.counts ? cfg.counts(v) : null;
    const rows = cfg.rows ? cfg.rows(v) : null;
    if (!counts && !rows) return paint(ctx, cfg.title, ctx.empty('这个这一面没有可显示的字段 —— 这是这项功能暂不可用。'));
    let body = '';
    if (counts) body += hint(ctx, counts.map(function (c) { return c[0] + ' ' + c[1]; }).join(' · '));
    if (Array.isArray(rows)) {
      if (!rows.length) body += ctx.empty(cfg.nothing + '。');
      else body += listOf(ctx, rows.slice(0, 5), cfg.rowTitle, cfg.rowMeta, { total: rows.length });
    }
    return paint(ctx, counts ? cfg.title + '（' + counts.map(function (c) { return c[1]; }).join(' / ') + '）' : cfg.title, body);
  }

  /**
   * 人群态势（v2.651.0 · OPV38-07，接 EXV38-07 crowd-flow）。
   *   它治的缺口：`mob-stampede` 把 crowdCount / panicLevel / isRioting 记在 store 里，
   *   **但玩家只在踩踏发生之后从叙事里读到结果**。这一块把「现在挤不挤、还差多少溃决」
   *   摆到世界页上，四句话分开说：读口缺席 / 一处都没记过 / 记过但没人 / 有人且分档。
   */
  function blockV38Crowd(ctx) {
    const esc = ctx.esc;
    const TITLE = '此刻的人群';
    if (!WA.crowdFlow || typeof WA.crowdFlow.view !== 'function') {
      return ctx.sec(TITLE, ctx.empty('人群这一面缺席（engines/crowd-flow.js 未装载）—— 这不是「街上没人」，是这项功能暂不可用。'));
    }
    let v = null;
    try { v = WA.crowdFlow.view(); } catch (e) { v = null; }
    if (!v || typeof v !== 'object') {
      return ctx.sec(TITLE, ctx.empty('人群这一面没有返回内容 —— 这是读不出来，不是没有人。'));
    }
    if (v.enabled === false) {
      return ctx.sec(TITLE, ctx.empty('人群这一层在设置里被关掉了—— 关掉不等于没人。'));
    }
    const rows = Array.isArray(v.rows) ? v.rows : [];
    if (!rows.length) {
      const t = String(v.text || '');
      return ctx.sec(TITLE, ctx.empty(t.indexOf('这项功能暂不可用') >= 0 ? t
        : '还没有一处地方记过人群 —— 人聚起来，才有得看。'));
    }
    const items = rows.slice(0, 5).map(function (r) {
      const bits = [];
      bits.push(String(r.crowd) + ' 人');
      bits.push('恐慌 ' + String(r.panic));
      if (r.toRiot === null || r.toRiot === undefined) bits.push('溃决阈值读不到');
      else if (r.riot) bits.push('已溃决');
      else bits.push('还差 ' + String(r.toRiot) + ' 点溃决（档 ' + String(r.risk) + '）');
      if (r.barricaded) bits.push('闭锁');
      return '<li><b>' + esc(String(r.placeId)) + '</b><span>' + esc(bits.join(' · ')) + '</span></li>';
    }).join('');
    return ctx.sec(TITLE + '（' + rows.length + ' 处）',
      '<ul class="wj-list">' + items + '</ul>'
      + '<p class="wj-hint">' + esc('这五行来自 mob-stampede 记的现场；「会不会溃决」由它判，本页只念「还差多少」。'
        + (rows.length > 5 ? '（只列前 5 处，共 ' + rows.length + ' 处）' : '')) + '</p>');
  }

  /** 本页自己的 safe（抛错就回落 —— 不把异常当读数）。world-page 原先没有这个工具。 */
  function safe(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }
  /** 玩家名：与 people-page 的 renderClues 同一口径（宿主上下文 name1）。 */
  function playerName() {
    return safe(function () {
      const host = WA.mainWin || window;
      const c = host.SillyTavern && typeof host.SillyTavern.getContext === 'function'
        ? host.SillyTavern.getContext() : null;
      return c && c.name1 ? String(c.name1).trim() : '';
    }, '');
  }
  /** 玩家此刻在哪：只认 whereabouts.of() 里**真有的**地点字段，不猜、不换算。 */
  function playerPlace() {
    const nm = playerName();
    if (!nm || !WA.whereabouts || typeof WA.whereabouts.of !== 'function') return '';
    const w = safe(function () { return WA.whereabouts.of(nm); }, null);
    if (!w || typeof w !== 'object') return '';
    const cands = ['place', 'where', 'location', 'at', 'site'];
    for (let i = 0; i < cands.length; i++) {
      const v = w[cands[i]];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return '';
  }
  /**
   * 第十八段（OPV40-08，v2.654.0 追加）：本地的线 —— **不进 IDS**。
   *
   *   IDS 是「十七块引擎读口」的锚点清单（既有锁 `player-world-v2631` 钉着 17）；
   *   本段读的是 `thread-trace.byPlace()` 的按地点反查，与那十七块**不同族**，
   *   故只追加到页面输出 —— 混进 IDS 会让「十七块」那句断言变成假话。
   *
   *   四态各有各的话，且**都不许说成「本地没有线」**：
   *     · 引擎缺席 → 点名 `engines/thread-trace.js`；
   *     · 不知道你是谁 / 你在哪 → 报 `unknown`（地点缺失是「没判」，不是「这里没事」）；
   *     · 四本账都没记「线在哪」→ 明说这一栏空着，且说明不是本地没有线；
   *     · 有记但没落在你脚下 → 说「N 条线记了地点，没有一条在你脚下」。
   */
  function blockLocalLines(ctx) {
    const TITLE = '本地的线';
    if (!WA.threadTrace || typeof WA.threadTrace.byPlace !== 'function') {
      return paint(ctx, TITLE, ctx.empty('无法读取：`engines/thread-trace.js` 未装载 —— 不是「本地没有线」，是这项功能暂不可用。'));
    }
    if (!playerName()) {
      return paint(ctx, TITLE, ctx.empty('不知道你是谁（宿主上下文里没有玩家名）—— 地点缺失，这一面没判：unknown。'));
    }
    const where = playerPlace();
    if (!where) {
      return paint(ctx, TITLE, ctx.empty('不知道你在哪（行踪账里没记下地点）—— 按地点筛不了，这一面没判：unknown。'));
    }
    let r = null, err = '';
    try { r = WA.threadTrace.byPlace(where); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return paint(ctx, TITLE, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是「本地没有线」。'));
    if (!r || typeof r !== 'object') return paint(ctx, TITLE, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是本地没有线。'));
    if (r.ok !== true) {
      return paint(ctx, TITLE, ctx.empty('按地点查不成（' + ctx.esc(String(r.reason || '未知')) + '）—— 这一面没判，不是本地没有线。'));
    }
    const here = '你在「' + where + '」。';
    if (!r.matched.length) {
      if (!r.withKey) {
        return paint(ctx, TITLE, hint(ctx, here + '四本账（伏笔 / 悬案 / 市井怪谈 / 支线）都没记「线在哪」——'
          + '这一栏空着，不是本地没有线。'));
      }
      return paint(ctx, TITLE, hint(ctx, here + '有 ' + r.withKey + ' 条线记了地点，没有一条落在你脚下'
        + '（另有 ' + r.unjudged + ' 条连地点都没记）。'));
    }
    const body = hint(ctx, here + '这里挂着 ' + r.scanned + ' 条线里的 ' + r.matched.length + ' 条'
      + (r.withKey < r.scanned ? '（另有 ' + r.unjudged + ' 条连地点都没记，不在这一眼里）' : ''))
      + listOf(ctx, r.matched.slice(0, 3), function (x) { return x.title || x.lineKey; },
        function (x) { return [x.owner, x.stageWord]; },
        { total: r.matched.length });
    // 窄屏（OPV40-17）：线面统一挂标记，折行规则全仓只有一处（ui/cyberpunk-responsive.js 的 ≤380 块）。
    return paint(ctx, TITLE, '<div class="wa-line-surface">' + body + '</div>');
  }
  function page(s, ctx) {
    ctx = ctx || {};
    if (typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<div class="wj-empty">「世间」这一页页面未能加载（esc / sec / empty 由 ui/journal.js 提供）'
        + ' —— 这是这项功能暂不可用，不是城里没事。</div>';
    }
    let html = '';
    BLOCKS.forEach(function (cfg) { html += stdBlock(cfg, ctx); });
    html += blockAftermath(ctx);
    html += blockFolklore(ctx);
    html += blockAgenda(ctx);
    html += blockCustom(ctx);
    html += blockRoutine(ctx);
    html += blockSeats(ctx);
    html += blockRepair(ctx);
    html += blockV38Faces(ctx);
    html += blockV38Crowd(ctx);
    html += blockLocalLines(ctx);
    html += '<p class="wj-hint">这一页把城里正在发生、而玩家一直看不到的事摆出来，'
      + '每一块只读一条这一面：不替你算、不替你选、不写世界。</p>';
    return html;
  }

  /** 十四块的 id 清单（判据面点名的锚点，加块必先加这里）。 */
  //  v2.647.0（V37 OPV37-03）：'seats' 是第十四块（势力席位，接 EXV37-04）。
  //  它的判据与其余十三块同款：缺席点名文件 + 说接线缺口、拒收码原样念、零写、零控件。
  //  v2.647.0（V37 B2 残项收口）：'repair' 是第十五块（制度与修复，接 EXV37-05）。
  //  它补的是 B2 收口时留下的那一处：institution-repair 有读口、有写口、真在跑，
  //  但玩家面零引用 —— 也就是「制度会烂、也能修」这件事在界面上不存在。
  const IDS = BLOCKS.map(function (b) { return b.id; }).concat(['aftermath', 'folklore', 'agenda', 'custom', 'routine', 'seats', 'repair', 'faces38', 'crowd38']);
  WA.playerWorldPage = { VERSION: VERSION, page: page, BLOCKS: BLOCKS, IDS: IDS };
})();
