/**
 * WorldAxis ui/pages/player-ledger-page.js — 玩家「底账」页（v2.634.0，R319）
 *
 * ── 它治什么 ───────────────────────────────────────────────────────
 *   「运转」页接的是「这城靠什么在转」，「世道」页接的是「人怎么活得下去」；
 *   这一页接的是**宿主自己那八条管道**：历史怎么批读、存档怎么节流、历史戳怎么验、
 *   模型回执怎么对账、模型怎么钉住、一轮调用怎么计、降级怎么审、来源提示怎么给。
 *   八台引擎全都建好了、开发者面看得到，而 ui/ 对它们的引用数都是 0。
 *   对玩家它不是「世界内视角」，是**这一局跑得稳不稳的底账** —— 名字就是老实叫法。
 *
 * ── 一句话：一页八块，每块只读一条 stat() ─────────────────────────
 *   八条读口形状**完全同族**（这是本批最省力的一处）：
 *   stat() 返回 Object.assign({<容量读数>}, stat)，**不带 ok 字段**，
 *   带 refused 与 lastReason；getSettings() 只读、返回带 enabled 的设置体。
 *   故八块共用同一套渲染：容量行 + 计数行 + 「拒收过没有」一行。
 *
 * ── 四条硬契约（与「运转」/「世道」两页同款）──────────────────────
 *   ① **缺席即点名**：引擎不在场时报 engines/*.js 文件名并说「接线缺口」，绝不渲染成 0；
 *   ② **零写世界**：只调 stat() / getSettings()，不碰 store 写面、不发事务、零控件；
 *   ③ **被关掉就说被关掉**：enabled === false 时明说「这条管道被关掉了」，
 *      不说「没跑过」—— 这两件事在账面上完全不同（本页八台都有总开关，与「世道」页正相反）；
 *   ④ **esc/sec/empty 由 ui/journal.js 注入**，本页不自带兜底。
 *
 * ── 第九段（v2.654.0 追加 · OPV40-13）──────────────────────────────
 *   上面八块读的是**宿主管道**（各自 stat()），第九段「线账健康」读的是
 *   **世界里的线**（`engines/thread-health.js` 的 `scan()`）。两者刻意**不同族**：
 *   本段不进 BLOCKS / IDS / FILES —— 那三样是「八条宿主管道」的锚点清单，
 *   混进去会让那份清单变成假话。本段也不折算健康分，只逐类点名五类账面缺陷
 *   （重复 lineKey / 没编号 / 阶段词表外 / 超上限 / 缺席源），并单列
 *   `unjudged[]`（哪几本账本口不替它判阶段）。
 *   判不出来时它说「这一面没判」，**绝不说「线都健康」**（没判 ≠ 没病）。
 *   自述 VERSION 仍写 2.634.0：那是 R319 立页时钉住的戳，功能追加不改这枚戳。
 *
 * ── 刻意不做 ───────────────────────────────────────────────────────
 *   · 不把计数换算成「健康分」：分数会掩盖是哪一条管道在拒收；
 *   · 不把 lastReason 翻译成人话：拒收码原样念，念不懂比念错好；
 *   · 不加任何一个会动世界的按钮（这一页全是「看一眼」）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.634.0';
  /** 引擎缺席判定：只认「命名空间在不在 / 读口是不是函数」，不猜内部状态。 */
  function absenceOf(nsName, file, needFns) {
    const ns = WA[nsName];
    if (!ns) return '`' + file + '` 未装载';
    const miss = (needFns || ['stat']).filter(function (f) { return typeof ns[f] !== 'function'; });
    if (miss.length) return '`' + file + '` 在场但缺少 ' + miss.join(' / ') + '（功能加载不完整）';
    return null;
  }
  function paint(ctx, title, body) { return ctx.sec(title, body); }
  function hint(ctx, t) { return t ? '<p class="wj-hint">' + ctx.esc(t) + '</p>' : ''; }
  function nz(v) { return v == null ? '—' : String(v); }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }
  /** 一行一个读数：`标签 值` 用中点隔开，空值念 —，不念 0。 */
  function nums(ctx, pairs) {
    const parts = pairs.map(function (p) { return p[0] + ' ' + nz(p[1]); });
    return hint(ctx, parts.join(' · '));
  }
  /** 拒收行：拒收过就念次数与原样的 reason，没拒收过就明说没拒收过。 */
  function refusedLine(ctx, st) {
    const n = Number(st && st.refused);
    if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');
    return hint(ctx, '拒收过 ' + n + ' 次，最近一次：' + nz(st.lastReason));
  }
  /** 八块：每块一条 stat() 读口，形状按真返回体写。 */
  const BLOCKS = [
    { id: 'batch', ns: 'historyBatch', file: 'engines/history-batch-read.js', need: ['stat', 'getSettings'], title: '历史批读', port: 'historyBatch.stat()' },
    { id: 'throttle', ns: 'saveThrottle', file: 'engines/save-throttle.js', need: ['stat', 'getSettings'], title: '存档节流', port: 'saveThrottle.stat()' },
    { id: 'prov', ns: 'historyProv', file: 'engines/history-provenance.js', need: ['stat', 'getSettings'], title: '历史戳记', port: 'historyProv.stat()' },
    { id: 'receipt', ns: 'modelReceipt', file: 'engines/model-receipt.js', need: ['stat', 'getSettings'], title: '模型回执', port: 'modelReceipt.stat()' },
    { id: 'pin', ns: 'modelPin', file: 'engines/model-pin.js', need: ['stat', 'getSettings'], title: '模型钉住', port: 'modelPin.stat()' },
    { id: 'timeline', ns: 'callTimeline', file: 'engines/call-timeline.js', need: ['stat', 'getSettings'], title: '调用时间线', port: 'callTimeline.stat()' },
    { id: 'degrade', ns: 'degradeAudit', file: 'engines/degrade-audit.js', need: ['stat', 'getSettings'], title: '降级审计', port: 'degradeAudit.stat()' },
    { id: 'hints', ns: 'sourceHints', file: 'engines/source-hints.js', need: ['stat', 'getSettings'], title: '来源提示', port: 'sourceHints.stat()' }
  ];
  function blockBatch(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + ' —— 不是没跑过，是这项功能暂不可用。'));
    let st = null, set = null, err = '';
    try { set = WA.historyBatch.getSettings(); st = WA.historyBatch.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没跑过。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没跑过。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '此项已关闭—— 关掉了，不是没跑过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['在账的批读计划', st.plans], ['真读过的段', st.reads],
      ['跳过的段', st.skippedSegs], ['跳过的层', st.skippedLayers]
    ]) + refusedLine(ctx, st));
  }
  function blockThrottle(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + ' —— 不是没存过，是这项功能暂不可用。'));
    let st = null, set = null, err = '';
    try { set = WA.saveThrottle.getSettings(); st = WA.saveThrottle.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没存过。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没存过。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '此项已关闭—— 关掉了，不是没存过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记过的脏键', st.noted], ['并掉的写', st.merged], ['真落盘次数', st.flushes],
      ['落盘的键', st.flushedKeys], ['收尾补落盘', st.trailingFlushes]
    ]) + refusedLine(ctx, st));
  }
  function blockProv(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + ' —— 不是没戳过，是这项功能暂不可用。'));
    let st = null, set = null, err = '';
    try { set = WA.historyProv.getSettings(); st = WA.historyProv.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没戳过。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没戳过。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '此项已关闭—— 关掉了，不是没戳过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['盖过的戳', st.stamped], ['验过的戳', st.verified],
      ['漂过的', st.drifted], ['补过的', st.patched]
    ]) + refusedLine(ctx, st));
  }
  function blockReceipt(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + ' —— 不是没回过执，是这项功能暂不可用。'));
    let st = null, set = null, err = '';
    try { set = WA.modelReceipt.getSettings(); st = WA.modelReceipt.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没回过执。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没回过执。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '此项已关闭—— 关掉了，不是没回过执。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记下的回执', st.records], ['对不上的', st.drifts], ['没带模型名的', st.respModelAbsent]
    ]) + refusedLine(ctx, st));
  }
  function blockPin(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + ' —— 不是没钉过，是这项功能暂不可用。'));
    let st = null, set = null, err = '';
    try { set = WA.modelPin.getSettings(); st = WA.modelPin.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没钉过。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没钉过。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '此项已关闭—— 关掉了，不是没钉过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['钉住过', st.pins], ['解开过', st.unpins], ['核过', st.checks],
      ['对上的', st.matches], ['漂了的', st.drifts], ['没法比的', st.incomparable]
    ]) + refusedLine(ctx, st));
  }
  function blockTimeline(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + ' —— 不是没计过，是这项功能暂不可用。'));
    let st = null, set = null, err = '';
    try { set = WA.callTimeline.getSettings(); st = WA.callTimeline.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没计过。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没计过。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '此项已关闭—— 关掉了，不是没计过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['在账的轮次', st.rounds], ['记的跨度', st.spans],
      ['收过口的', st.closed], ['裁掉的', st.trimmed]
    ]) + refusedLine(ctx, st));
  }
  function blockDegrade(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + ' —— 不是没审过，是这项功能暂不可用。'));
    let st = null, set = null, err = '';
    try { set = WA.degradeAudit.getSettings(); st = WA.degradeAudit.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没审过。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没审过。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '此项已关闭—— 关掉了，不是没审过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['基线', st.baselines], ['审过', st.audits], ['掉速的', st.tpsDrops],
      ['掉词的', st.tokenDrops], ['换模型的', st.modelDrifts], ['样本不够的', st.insufficient]
    ]) + refusedLine(ctx, st));
  }
  function blockHints(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + ' —— 不是没给过提示，是这项功能暂不可用。'));
    let st = null, set = null, err = '';
    try { set = WA.sourceHints.getSettings(); st = WA.sourceHints.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没给过提示。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没给过提示。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '此项已关闭—— 关掉了，不是没给过提示。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['扫过', st.scans], ['命中的', st.hits], ['上屏的', st.rendered]
    ]) + refusedLine(ctx, st));
  }
  /**
   * 第九段（OPV40-13，v2.654.0 追加）：线账健康 —— **与上面八块不同族**。
   *
   *   上面八块各读一条宿主管道的 `stat()`；本段读的是 `engines/thread-health.js`
   *   的 `scan()`，判的是**世界里的线**（不是宿主管道）。
   *   刻意**不进 BLOCKS / IDS / FILES**：那三样是「八条宿主管道」的锚点清单，
   *   本段混进去会让那份清单变成假话（读的不是同一类东西）。
   *
   *   四态与八块同款，但判据不同：
   *     · 引擎缺席 → 点名 `engines/thread-health.js`，说这项功能暂不可用；
   *     · `ok:false` → 说「这一面没判」，**绝不说「线都健康」**（没判 ≠ 没病）；
   *     · 干净 → 明说「五类缺陷一条都没有」（这是判过之后的证词）；
   *     · 有病 → 逐类念数量 + 点名头几条，**不折算分数**。
   *   另有 `unjudged[]`：那几本账一行都认不出阶段词，本段明说「不归本口判」，
   *   并说明本口不造第二份阶段表 —— 这是「没判」，不是「都对」。
   */
  function blockLineHealth(ctx) {
    const TITLE = '线账健康';
    if (!WA.threadHealth || typeof WA.threadHealth.scan !== 'function') {
      return paint(ctx, TITLE, ctx.empty('无法读取：`engines/thread-health.js` 未装载 —— 不是线都健康，是这项功能暂不可用。'));
    }
    let r = null, err = '';
    try { r = WA.threadHealth.scan({ cap: 200 }); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, TITLE, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是线都健康。'));
    if (!r || typeof r !== 'object') return paint(ctx, TITLE, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是线都健康。'));
    if (r.ok !== true) {
      return paint(ctx, TITLE, ctx.empty('线轴读不出来（' + ctx.esc(nz(r.reason)) + '）—— 这一面没判，不是没病。'));
    }
    const c = r.counts || {};
    let body = nums(ctx, [
      ['扫过的线', r.scanned],
      ['重复的', c.dupLine],
      ['没编号的', c.noRef],
      ['阶段词表外的', c.stageOut],
      ['超上限的', c.capHit],
      ['缺席的源', c.absent]
    ]);
    if (r.clean === true) {
      body += hint(ctx, '五类缺陷一条都没有。');
    } else {
      const head = (Array.isArray(r.faults) ? r.faults : []).slice(0, 3).map(function (f) {
        return nz(f.lineKey || f.owner) + '（' + nz(f.code) + '）';
      });
      body += hint(ctx, '五类缺陷合计 ' + nz(r.total) + ' 条。头几条：' + (head.length ? head.join(' / ') : '（没有可点名的）'));
    }
    const uj = Array.isArray(r.unjudged) ? r.unjudged : [];
    if (uj.length) {
      body += hint(ctx, '这几本账的阶段不归本口判：' + uj.join(' / ') + ' —— 本口不造第二份阶段表。');
    }
    return paint(ctx, TITLE, '<div class="wa-line-surface">' + body + '</div>');
  }
  const PAINTERS = [blockBatch, blockThrottle, blockProv, blockReceipt, blockPin, blockTimeline, blockDegrade, blockHints];
  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「底账」这一页缺席</h3><p>页面未能加载（esc / sec / empty）—— 这不是底账不存在，是页面未能加载完整。</p></section>';
    }
    return PAINTERS.map(function (p) { return p(ctx); }).join('') + blockLineHealth(ctx);
  }
  WA.playerLedgerPage = {
    VERSION: VERSION,
    page: page,
    BLOCKS: BLOCKS,
    IDS: BLOCKS.map(function (b) { return b.id; }),
    FILES: BLOCKS.map(function (b) { return b.file; })
  };
})();
