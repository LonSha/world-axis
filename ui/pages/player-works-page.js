/**
 * WorldAxis ui/pages/player-works-page.js — 玩家「运转」页（v2.632.0，R317）
 *
 * ── 它治什么 ────────────────────────────────────────────────────
 *   R316 把「城里正在发生的事」接上了；剩下这一层是**这城靠什么在转**：
 *   时辰信谁、从哪道门进、谁在两处之间牵线、这一卷写到第几章、
 *   叙述与既成事实对不对得上、分叉后的现场还算不算同一支、设置面收没收拾干净、
 *   存档长得快不快、文明纪元压到几成张力、这一轮为何停下、叙事预设还剩几条、这一轮花了多少。
 *   十二台引擎全都建好了、开发者面看得到，而 `ui/` 对它们的引用数都是 0。
 *
 * ── 一句话：一页十二块，每块只读一条读口 ─────────────────────────
 *   不聚合、不换算、不排序、不猜语义。每块只有四句话可选：
 *   引擎不在场 / 被关掉 / 读不出来 / 在场但没有 —— 四句必须长得不一样。
 *
 * ── 四条硬契约 ────────────────────────────────────────────────
 *   ① **缺席即点名**：引擎不在场时报 `engines/*.js` 文件名并说「接线缺口」，
 *      绝不渲染成 0 或「暂无」；
 *   ② **零写世界**：只调读口（view / stat / coverage / report / getSingularityState），
 *      不碰 store 写面、不发事务、零控件；
 *   ③ **拒收码原样念**：`ok !== true` 时念 `reason` / `refusal`，
 *      绝不翻译成好消息（worldSingularity 走 ownerCall，宿主没接时就会返回拒收码）；
 *   ④ **`esc/sec/empty` 由 `ui/journal.js` 注入**，本页不自带兜底（转义单一真源）。
 *
 * ── 刻意不做 ──────────────────────────────────────────────────
 *   · 不把 `enabled === false` 说成「没有」：关掉是选择，没有是状态；
 *   · 不把 `stat` 里的计数换成比率（读者要的是原数，比率是另一页的事）；
 *   · 不加任何一个会动世界的按钮（这一页全是「看一眼」）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.632.0';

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
    return (items ? '<ul class="wj-list wj-works">' + items + '</ul>' : '') + hint(ctx, more);
  }
  function bullets(ctx, arr, note) {
    const items = (Array.isArray(arr) ? arr : []).map(function (x) {
      return '<li>' + ctx.esc(String(x == null ? '—' : x)) + '</li>';
    }).join('');
    return (items ? '<ul class="wj-list wj-works">' + items + '</ul>' : '') + hint(ctx, note || '');
  }
  function nz(v) { return v == null ? '—' : String(v); }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }

  // ── 译名表（v2.669.0）：玩家面不念英文代码 ───────────────────────────
  //   为什么要有它：这一页早先把引擎 view()/report() 里的英文键名与代码直接念出来
  //   （`sdc > book > body`、`屏障 true`、`submitted 0 · sent 0`、`explicit：6 canon：5`、
  //   `ok false · reason too-few-samples`）。名字翻中文、固定代码翻中文，数值仍取引擎原值；
  //   表里没有的全小写代码统一念「其他」——一个英文字都不甩给玩家。
  function yn(v) { return v === true ? '是' : (v === false ? '否' : (v == null ? '—' : String(v))); }
  const CN = {
    // 分支优先级（branch-continuity 的 priority 键）
    explicit: '明说', canon: '正典', context: '上下文', designed: '设定', entailed: '必然', unknown: '未知',
    // 桥梁阶段（liaison 的 byStage 键；引擎自带 STAGE_CN，缺它时用这份）
    submitted: '已提交到桥', sent: '已发送', delivered: '已送达', known: '对方已知晓', settled: '已产生后果',
    // 叙事预设的十四件（narrative-preset 的 NARRATIVE 键）
    offstageQueue: '场外排队', actStep: '行动步', tracePost: '痕迹帖', misbelief: '误信', threadSprout: '支线萌芽',
    dormantLadder: '蛰伏阶梯', consequenceSchedule: '后果排期', appointment: '约期', timeLedger: '时辰账',
    hearsayLedger: '传闻账', farAccount: '远处账', interlude: '幕间', letterPost: '书信往来', worldBrief: '世界简报',
    // 花费账本的计数键（cost-guard 的 stat 键）
    costs: '记账', routes: '路由', batches: '分批', debounced: '合并', recycles: '回收', warned: '警示',
    refused: '拒收', lastReason: '上次原因',
    // 纪元名（world-singularity 的 epoch）
    'classical-era': '古典纪元', 'post-cataclysm-epoch': '劫后纪元',
    // 拒绝原因
    'too-few-samples': '样本太少', ok: '正常', 'bad-channel': '通道没登记', 'unknown-stage': '不认识的阶段',
    'settle-not-here': '终档只能由结算给出', 'missing-deal': '没这笔约定', conflict: '与别的设定相冲'
  };
  function cn(k) { const t = String(k == null ? '' : k); if (!t) return '—'; return CN[t] || '其他'; }

  /** 十二块：每块一条读口，各自形状按真返回体写。 */
  const BLOCKS = [
    { id: 'clock', ns: 'worldClock', file: 'engines/world-clock.js', need: ['view'], title: '时辰信谁' },
    { id: 'portal', ns: 'portal', file: 'engines/portal.js', need: ['view'], title: '从哪道门进' },
    { id: 'liaison', ns: 'liaison', file: 'engines/liaison.js', need: ['view'], title: '谁在两处之间牵线' },
    { id: 'chapter', ns: 'arcPhase', file: 'engines/arc-phase.js', need: ['view'], title: '这一卷写到第几章' },
    { id: 'fact', ns: 'factContinuity', file: 'engines/fact-continuity.js', need: ['view'], title: '叙述与既成事实' },
    { id: 'branch', ns: 'branchContinuity', file: 'engines/branch-continuity.js', need: ['view'], title: '分叉后还算不算同一支' },
    { id: 'index', ns: 'settingsIndex', file: 'engines/settings-index.js', need: ['coverage', 'groups'], title: '设置面收没收干净' },
    { id: 'curve', ns: 'saveCurve', file: 'engines/save-curve.js', need: ['report'], title: '存档长得快不快' },
    { id: 'epoch', ns: 'worldSingularity', file: 'engines/world-singularity.js', need: ['getSingularityState'], title: '文明纪元压到几成' },
    { id: 'loop', ns: 'worldLoopLog', file: 'engines/world-loop-log.js', need: ['view'], title: '这一轮为何停下' },
    { id: 'preset', ns: 'narrativePreset', file: 'engines/narrative-preset.js', need: ['view'], title: '叙事预设剩几条' },
    { id: 'cost', ns: 'costGuard', file: 'engines/cost-guard.js', need: ['view'], title: '这一轮花了多少' }
  ];

  function blockClock(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没有时辰来源，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.worldClock.view(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没有时辰来源。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没有时辰来源。'));
    const order = Array.isArray(v.authorityOrder) ? v.authorityOrder : [];
    let body = '';
    if (v.enabled === false) body += hint(ctx, '这一层被关掉（settings 里关的）—— 关掉是选择，不是没有。');
    const sl = v.sourceLabel && typeof v.sourceLabel === 'object' ? v.sourceLabel : {};
    const srcName = function (id) { return sl[id] || '另一来源'; };
    if (order.length) body += hint(ctx, '先信谁：' + order.map(srcName).join(' > ')) + bullets(ctx, order.map(srcName));
    else body += ctx.empty('还没有记下任何时辰来源。');
    if (v.semantics) body += hint(ctx, String(v.semantics));
    return paint(ctx, cf.title + '（' + order.length + ' 处）', body);
  }

  function blockPortal(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没有门，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.portal.view(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没有门。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没有门。'));
    const ch = Array.isArray(v.channels) ? v.channels : [];
    const labelOf = v.channelLabel && typeof v.channelLabel === 'object' ? v.channelLabel : {};
    let body = '';
    if (v.enabled === false) body += hint(ctx, '这一层被关掉（settings 里关的）—— 关掉是选择，不是没有。');
    body += hint(ctx, '屏障 ' + yn(v.barrier) + ' · 在途上限 ' + nz(v.maxInflight) + ' · 日志上限 ' + nz(v.maxLog));
    if (ch.length) body += bullets(ctx, ch.map(function (id) { return labelOf[id] || '另一通道'; }));
    else body += ctx.empty('还没有登记任何通道。');
    return paint(ctx, cf.title + '（' + ch.length + ' 道）', body);
  }

  function blockLiaison(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没人牵线，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.liaison.view({ limit: 5 }); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没人牵线。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没人牵线。'));
    if (v.ok !== true) return paint(ctx, cf.title, ctx.empty('这一面没读到（' + ctx.esc(cn(v.reason || v.refusal)) + '）—— 这条拒绝原因说的是「没读到」，不是没人牵线。'));
    const recent = Array.isArray(v.recent) ? v.recent : [];
    const byStage = v.byStage && typeof v.byStage === 'object' ? v.byStage : {};
    const STAGE = (WA.liaison && WA.liaison.STAGE_CN) || {};
    const stageName = function (k) { return STAGE[k] || CN[k] || '其他'; };
    const stageLine = Object.keys(byStage).map(function (k) { return stageName(k) + ' ' + byStage[k]; }).join(' · ');
    let body = hint(ctx, '牵成 ' + nz(v.deals) + ' · 凭据 ' + nz(v.evidence) + ' · 待重试 ' + nz(v.pendingRetry)
      + (stageLine ? ' · 阶段：' + stageLine : ''));
    if (v.enabled === false) body += hint(ctx, '这一层被关掉（settings 里关的）—— 关掉是选择，不是没人牵线。');
    if (recent.length) {
      body += listOf(ctx, recent, function (r) { return r.act || r.opId || r.id; }, function (r) {
        return [r.from && r.to ? r.from + ' → ' + r.to : '', r.stageLabel || stageName(r.stage), r.bridged ? '搭过桥' : '', r.dealId || ''];
      }, { total: recent.length });
    } else body += ctx.empty('这会儿没人在两处之间牵线。');
    return paint(ctx, cf.title + '（近 ' + recent.length + ' 条）', body);
  }

  function blockChapter(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没有章回，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.arcPhase.view(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没有章回。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没有章回。'));
    const recs = Array.isArray(v.records) ? v.records : [];
    let body = hint(ctx, '章：' + (v.chapter ? String(v.chapter) : '（还没定）') + ' · 悬着的债 ' + nz(v.debt)
      + ' · 峰值 ' + (v.peak ? nz(v.peak.score) + '（第 ' + nz(v.peak.round) + ' 轮）' : '（还没测过）'));
    if (recs.length) {
      body += listOf(ctx, recs.slice(-5), function (r) { return r.label || r.title || r.id || r.kind; }, function (r) {
        return [r.round != null ? '第 ' + r.round + ' 轮' : '', r.score != null ? '分 ' + r.score : '', r.note || ''];
      }, { total: recs.length });
    } else body += ctx.empty('这一卷还没记过章回。');
    return paint(ctx, cf.title + (v.chapter ? '（' + String(v.chapter) + '）' : ''), body);
  }

  function blockFact(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没对过账，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.factContinuity.view(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没对过账。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没对过账。'));
    const rules = Array.isArray(v.proseRules) ? v.proseRules : [];
    const stat = v.stat && typeof v.stat === 'object' ? v.stat : {};
    const faults = stat.faults && typeof stat.faults === 'object' ? Object.keys(stat.faults).length : 0;
    let body = hint(ctx, '记账 ' + nz(stat.checked != null ? stat.checked : stat.judged) + ' · 故障类 ' + faults
      + ' · 上回记号 ' + (v.lastSignature ? String(v.lastSignature) : '（还没算过）'));
    if (rules.length) body += bullets(ctx, rules);
    else body += ctx.empty('还没有登记任何文风规则。');
    return paint(ctx, cf.title + '（' + rules.length + ' 条规则）', body);
  }

  function blockBranch(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没有分叉，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.branchContinuity.view(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没有分叉。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没有分叉。'));
    const pri = v.priority && typeof v.priority === 'object' ? v.priority : {};
    const keys = Object.keys(pri);
    const stat = v.stat && typeof v.stat === 'object' ? v.stat : {};
    let body = hint(ctx, '判过 ' + nz(stat.judged != null ? stat.judged : stat.checked) + ' · 优先项 ' + keys.length);
    if (keys.length) body += bullets(ctx, keys.map(function (k) { return cn(k) + '：' + nz(pri[k]); }));
    else body += ctx.empty('还没有登记任何优先级。');
    return paint(ctx, cf.title + '（' + keys.length + ' 项优先）', body);
  }

  function blockIndex(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没有设置，是这项功能暂不可用。'));
    let cov = null, grp = null, err = '';
    try { cov = WA.settingsIndex.coverage(); grp = WA.settingsIndex.groups(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没有设置。'));
    if (!cov || typeof cov !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没有设置。'));
    let body = hint(ctx, '条目 ' + nz(cov.total) + ' · 有名字 ' + nz(cov.named) + ' · 缺名 ' + nz(cov.nameMissing));
    const groups = Array.isArray(grp) ? grp : (grp && typeof grp === 'object' ? Object.keys(grp).map(function (k) { return k + '：' + (Array.isArray(grp[k]) ? grp[k].length : grp[k]); }) : []);
    if (groups.length) body += bullets(ctx, groups);
    else body += ctx.empty('还没有分过组。');
    return paint(ctx, cf.title + '（' + nz(cov.total) + ' 条）', body);
  }

  function blockCurve(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没量过，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.saveCurve.report(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没量过。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没量过。'));
    if (v.ok !== true) return paint(ctx, cf.title, ctx.empty('这一面没读到（' + ctx.esc(cn(v.reason)) + '）—— 这条拒绝原因说的是「没量到」，不是没量过。'));
    const samples = Array.isArray(v.samples) ? v.samples : [];
    let body = hint(ctx, (v.text ? String(v.text) : ''));
    const growth = v.growth;
    if (growth && typeof growth === 'object') {
      body += hint(ctx, growth.ok === true
        ? (growth.text ? String(growth.text) : '增长已算出')
        : ('增长还算不出来（' + cn(growth.reason) + '）' + (growth.text ? ' —— ' + String(growth.text) : '')));
    } else if (growth != null) body += hint(ctx, '增长 ' + nz(growth));
    if (samples.length) {
      body += listOf(ctx, samples.slice(-5), function (r) { return r.label || r.path || r.id; }, function (r) {
        return [r.bytes != null ? '字节 ' + r.bytes : '', r.delta != null ? '差 ' + r.delta : '', r.memTotal != null ? '内存 ' + r.memTotal : ''];
      }, { total: samples.length });
    } else body += ctx.empty('还没采到样本。');
    return paint(ctx, cf.title + '（' + samples.length + ' 次采样）', body);
  }

  function blockEpoch(ctx) {
    const cf = BLOCKS[8];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没有纪元，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.worldSingularity.getSingularityState(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没有纪元。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没有纪元。'));
    if (v.ok === false) return paint(ctx, cf.title, ctx.empty('这一面没读到（' + ctx.esc(cn(v.reason || v.refusal)) + '）—— 这条拒绝原因说的是「没读到」，不是没有纪元。'));
    const ep = cn(v.epoch);
    const body = hint(ctx, '纪元 ' + ep + ' · 张力 ' + nz(v.tension)
      + ' · 汇流已触发：' + (v.convergenceTriggered ? '是' : '否') + ' · 史章 ' + nz(v.historyCount));
    return paint(ctx, cf.title + '（' + ep + '）', body);
  }

  function blockLoop(ctx) {
    const cf = BLOCKS[9];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没记过，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.worldLoopLog.view(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没记过。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没记过。'));
    let body = '';
    if (v.enabled === false) body += hint(ctx, '这一层被关掉（settings 里关的）—— 关掉是选择，不是没记过。');
    body += hint(ctx, '轮次记录 ' + nz(v.rows) + ' · 票 ' + nz(v.tickets));
    if (!nz(v.rows) || v.rows === 0) body += ctx.empty('还没记下任何一轮。');
    return paint(ctx, cf.title + '（' + nz(v.rows) + ' 条）', body);
  }

  function blockPreset(ctx) {
    const cf = BLOCKS[10];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没有预设，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.narrativePreset.view(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没有预设。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没有预设。'));
    const narr = Array.isArray(v.narrative) ? v.narrative : [];
    let body = '';
    if (v.enabled === false) body += hint(ctx, '这一层被关掉（settings 里关的）—— 关掉是选择，不是没有预设。');
    body += hint(ctx, '快照 ' + (v.snapshot ? '在' : '不在'));
    if (narr.length) body += bullets(ctx, narr.map(cn));
    else body += ctx.empty('还没有登记任何预设。');
    return paint(ctx, cf.title + '（' + narr.length + ' 条）', body);
  }

  function blockCost(ctx) {
    const cf = BLOCKS[11];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('此功能不可用：' + a + ' —— 不是没花过，是这项功能暂不可用。'));
    let v = null, err = '';
    try { v = WA.costGuard.view(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没花过。'));
    if (!v || typeof v !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没花过。'));
    const stat = v.stat && typeof v.stat === 'object' ? v.stat : {};
    let body = '';
    if (v.enabled === false) body += hint(ctx, '这一层被关掉（settings 里关的）—— 关掉是选择，不是没花过。');
    body += hint(ctx, '这一轮选的是：' + (v.choice ? cn(v.choice) : '（还没选）'));
    const ks = Object.keys(stat);
    if (ks.length) body += bullets(ctx, ks.map(function (k) { return cn(k) + '：' + (k === 'lastReason' ? cn(stat[k]) : nz(stat[k])); }));
    else body += ctx.empty('还没有任何计数。');
    return paint(ctx, cf.title + (v.choice ? '（' + cn(v.choice) + '）' : ''), body);
  }

  const PAINTERS = [blockClock, blockPortal, blockLiaison, blockChapter, blockFact, blockBranch,
    blockIndex, blockCurve, blockEpoch, blockLoop, blockPreset, blockCost];

  function page(s, ctx) {
    ctx = ctx || {};
    if (typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<div class="wj-empty">「运转」这一页页面未能加载（esc / sec / empty 由 ui/journal.js 提供）'
        + ' —— 这是这项功能暂不可用，不是这城不转。</div>';
    }
    let html = '';
    PAINTERS.forEach(function (fn) { html += fn(ctx); });
    html += '<p class="wj-hint">这一页把「这城靠什么在转」的十二项读数摆出来：时辰信谁、门怎么走、'
      + '谁在牵线、写到第几章、叙述与事实对不对得上、分叉后还算不算同一支、设置收没收干净、'
      + '存档长得快不快、纪元压到几成、这一轮为何停下、预设剩几条、花了多少。'
      + '每块只读一条这一面：不替你算、不替你选、不写世界。</p>';
    return html;
  }

  /** 十二块的 id 清单（判据面点名的锚点，加块必先加这里）。 */
  const IDS = BLOCKS.map(function (b) { return b.id; });
  const FILES = BLOCKS.map(function (b) { return b.file; });
  WA.playerWorksPage = { VERSION: VERSION, page: page, BLOCKS: BLOCKS, IDS: IDS, FILES: FILES };
})();
