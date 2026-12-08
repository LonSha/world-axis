/**
 * WorldAxis ui/pages/player-civic-page.js — 玩家「世道」页（v2.633.0，R318）
 *
 * ── 它治什么 ──────────────────────────────────────────────────
 *   「运转」页接的是「这城靠什么在转」的**读口层**（时辰/门径/章回/曲线…）；
 *   这一页接的是「人在这里怎么活得下去」的**社会层**：
 *   人口与劳力够不够、公产共管到不到位、手艺与凭证立不立得住、
 *   互助能不能兑付、一个人身上两重身份会不会打起来、章程与交接断不断。
 *   六台引擎全都建好了、开发者面看得到，而 `ui/` 对它们的引用数都是 0。
 *
 * ── 一句话：一页六块，每块只读一条投影口 ────────────────────────
 *   六条读口全是 `*Projection()`（仓库里写作「纯读投影零副作用」，六个文件头都声明零写），
 *   返回体统一以 `ok: true` 开头。不聚合、不换算、不排序、不猜语义。
 *
 * ── 四条硬契约（与「运转」页同款）──────────────────────────────
 *   ① **缺席即点名**：引擎不在场时报 `engines/*.js` 文件名并说「接线缺口」，绝不渲染成 0；
 *   ② **零写世界**：只调投影口，不碰 store 写面、不发事务、零控件；
 *   ③ **拒收码原样念**：`ok !== true` 时念 `reason`，绝不翻译成好消息；
 *   ④ **`esc/sec/empty` 由 `ui/journal.js` 注入**，本页不自带兜底。
 *
 * ── 刻意不做 ──────────────────────────────────────────────────
 *   · 不把 `enabled === false` 说成「没有」：这一页六台引擎都没有总开关，故无此分支；
 *   · 不把比率换成百分数以外的形态（`passRate` / `dependencyRatio` 原样念，带三位小数）；
 *   · 不加任何一个会动世界的按钮（这一页全是「看一眼」）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.633.0';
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
  function bullets(ctx, arr, note) {
    const items = (Array.isArray(arr) ? arr : []).map(function (x) {
      return '<li>' + ctx.esc(String(x == null ? '—' : x)) + '</li>';
    }).join('');
    return (items ? '<ul class="wj-list wj-civic">' + items + '</ul>' : '') + hint(ctx, note || '');
  }
  function nz(v) { return v == null ? '—' : String(v); }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }
  /** 一行一个读数：`标签 值` 用中点隔开，空值念 —，不念 0。 */
  function nums(ctx, pairs) {
    const parts = pairs.map(function (p) { return p[0] + ' ' + nz(p[1]); });
    return hint(ctx, parts.join(' · '));
  }
  /** 六块：每块一条投影口，形状按真返回体写。 */
  const BLOCKS = [
    { id: 'people', ns: 'demographicFlow', file: 'engines/demographic-flow.js', need: ['demographicProjection'], title: '人口与劳力', port: 'demographicProjection' },
    { id: 'commons', ns: 'commonsGovernance', file: 'engines/commons-governance.js', need: ['commonsProjection'], title: '公产与共管', port: 'commonsProjection' },
    { id: 'craft', ns: 'knowledgePractice', file: 'engines/knowledge-practice.js', need: ['knowledgePracticeProjection'], title: '手艺与凭证', port: 'knowledgePracticeProjection' },
    { id: 'mutual', ns: 'riskPooling', file: 'engines/risk-pooling.js', need: ['riskPoolingProjection'], title: '互助与共担', port: 'riskPoolingProjection' },
    { id: 'split', ns: 'roleConflict', file: 'engines/role-conflict.js', need: ['roleConflictProjection'], title: '一身两役', port: 'roleConflictProjection' },
    { id: 'charter', ns: 'institutionalInertia', file: 'engines/institutional-inertia.js', need: ['institutionalInertiaProjection'], title: '章程与交接', port: 'institutionalInertiaProjection' }
  ];

  function blockPeople(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是城里没人，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.demographicFlow.demographicProjection(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是城里没人。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是城里没人。'));
    if (v.ok !== true) return paint(ctx, cf.title, ctx.empty('这一面没读到（' + ctx.esc(nz(v.reason)) + '）—— 这条拒绝原因说的是「没读到」，不是城里没人。'));
    const body = nums(ctx, [
      ['在册人口', v.residentCount], ['季工', v.seasonalWorkerCount], ['现时在场', v.totalPresent],
      ['劳力', v.totalWorkforce], ['受养', v.dependentCount], ['抚养比', v.dependencyRatio], ['承载比', v.capacityFactor]
    ]) + hint(ctx, v.isCongested === true ? '已经挤了（承载比 ≥ 1）。' : '还没挤（承载比 < 1）。');
    return paint(ctx, cf.title, body);
  }
  function blockCommons(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没有公产，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.commonsGovernance.commonsProjection(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没有公产。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没有公产。'));
    if (v.ok !== true) return paint(ctx, cf.title, ctx.empty('这一面没读到（' + ctx.esc(nz(v.reason)) + '）—— 这条拒绝原因说的是「没量到」，不是没有公产。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['公产', v.totalAssets], ['可用位', v.totalSlots], ['已占位', v.activeReservedSlots],
      ['用了多少', v.utilizationRatio], ['失养', v.degradedCount], ['已坏', v.failingCount],
      ['派工', v.totalDuties], ['争执', v.totalDisputes]
    ]));
  }
  function blockCraft(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没人会手艺，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.knowledgePractice.knowledgePracticeProjection(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没人会手艺。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没人会手艺。'));
    if (v.ok !== true) return paint(ctx, cf.title, ctx.empty('这一面没读到（' + ctx.esc(nz(v.reason)) + '）—— 这条拒绝原因说的是「没量到」，不是没人会手艺。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['动过几次手', v.totalRuns], ['成了', v.successCount], ['砸了', v.failureCount],
      ['成功率', v.passRate], ['在手凭证', v.activeLicenses], ['精进次数', v.totalRefinements]
    ]) + hint(ctx, '计数是原数，比率是原比率 —— 换算是另一页的事。'));
  }
  function blockMutual(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没人互助，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.riskPooling.riskPoolingProjection(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没人互助。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没人互助。'));
    if (v.ok !== true) return paint(ctx, cf.title, ctx.empty('这一面没读到（' + ctx.esc(nz(v.reason)) + '）—— 这条拒绝原因说的是「没量到」，不是没人互助。'));
    const rows = (Array.isArray(v.pools) ? v.pools : []).map(function (p) {
      return nz(p && p.name) + '（' + nz(p && p.riskKind) + '）：本 ' + nz(p && p.capital) + ' / 已赔 ' + nz(p && p.paidOut);
    });
    return paint(ctx, cf.title, nums(ctx, [
      ['互助会', v.poolCount], ['本金', v.totalCapital], ['已赔', v.totalPaidOut]
    ]) + bullets(ctx, rows, rows.length ? '' : '还没有一处互助会立起来。'));
  }
  function blockSplit(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没人一身两役，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.roleConflict.roleConflictProjection(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没人一身两役。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没人一身两役。'));
    if (v.ok !== true) return paint(ctx, cf.title, ctx.empty('这一面没读到（' + ctx.esc(nz(v.reason)) + '）—— 这条拒绝原因说的是「没量到」，不是没人一身两役。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['挂靠', v.totalAffiliations], ['撞上的', v.totalConflicts], ['悬着的', v.pendingConflicts],
      ['已定调', v.resolvedConflicts], ['失约', v.breachRecords]
    ]));
  }
  function blockCharter(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没有章程，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.institutionalInertia.institutionalInertiaProjection(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没有章程。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没有章程。'));
    if (v.ok !== true) return paint(ctx, cf.title, ctx.empty('这一面没读到（' + ctx.esc(nz(v.reason)) + '）—— 这条拒绝原因说的是「没读到」，不是没有章程。'));
    const rows = (Array.isArray(v.charters) ? v.charters : []).map(function (c) {
      return nz(c && c.title) + '（第 ' + nz(c && c.generation) + ' 代 · ' + nz(c && c.currentLeader) + '）：' + nz(c && c.status) + ' · 效力 ' + nz(c && c.efficiency);
    });
    return paint(ctx, cf.title, nums(ctx, [
      ['章程', v.totalCharters], ['待交接', v.pendingHandovers]
    ]) + bullets(ctx, rows, rows.length ? '' : '还没有一部章程立起来。'));
  }

  const PAINTERS = [blockPeople, blockCommons, blockCraft, blockMutual, blockSplit, blockCharter];

  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「世道」这一页缺席</h3><p>页面未能加载（esc / sec / empty）—— 这不是世道不存，是这项功能暂不可用。</p></section>';
    }
    return PAINTERS.map(function (p) { return p(ctx); }).join('');
  }

  WA.playerCivicPage = {
    VERSION: VERSION,
    page: page,
    BLOCKS: BLOCKS,
    IDS: BLOCKS.map(function (b) { return b.id; }),
    FILES: BLOCKS.map(function (b) { return b.file; })
  };
})();
