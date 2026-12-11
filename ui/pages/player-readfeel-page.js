/**
 * WorldAxis ui/pages/player-readfeel-page.js — 玩家「读感」页（v2.641.0，R326；v2.654.0 OPV40-10 加「读者看见几条」）
 *
 * ── 它治什么 ──────────────────────────────────────────────
 *   前面几页接的是「世界」与「把关」；这一页接的是**读者这一侧**：
 *   注意力落在哪一段、读岔了几次、该召回时有没有召回、奖励拖了多久、
 *   线头看得见多少、行话欠了多少账、导演日志记了几条、旧档藏了多少。
 *   八台引擎都有 stat() 与 getSettings() 读口，ui/ 对它们的引用是 0。
 *
 * ── 本页最关键的一条：**「关着」≠「被关掉」**（本批第一次把措辞收紧）──
 *   七台 reader-* 引擎的 `DEF.enabled = **false**`（默认关闭，理由写在各文件头：
 *   「关闭时 score() 全零 ⇒ 无注入变化」）。只有 archiveHide 默认开。
 *   后果很具体：用户**什么都没改**，`getSettings().enabled` 也是 false。
 *   ⇒ 页面若写成因果句（「被…关…」那种），就是把「默认关」误报成「你关的」。
 *   本页因此**全页不用因果措辞**（不写「被…关…」那种句式），一律写「当前是关着的」；
 *   对七台默认关的再补一句「这台默认就关」。专锁 C14 钉这一条（措辞即判据）。
 *
 * ── 形状（与「文面」页同族但不完全同）──────────────────
 *   八台都是 `{ …计数器, refused, evicted, lastAt, faults: {} }` 这一族；
 *   `lastBand` / `lastGrade` / `lastDebt` / `lastCount` 是**标量快照**，不是计数；
 *   `lastAt` 是时间戳（0 表示还没动过），本页**不渲染**它（渲染时间戳需要格式化器，
 *   而本页没有 —— 宁可不说，也不把 0 说成「刚刚」）。
 *
 * ── 四条硬契约 ──────────────────────────────────────────
 *   ① 缺席即点名 engines/*.js 并说「接线缺口」；
 *   ② 零写世界：只调 stat() 与 getSettings()，不碰 score / note / compose / plan 这些写口；
 *   ③ 关着就说关着，且**不猜因果**；
 *   ④ esc/sec/empty 由 ui/journal.js 注入。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  function absenceOf(nsName, file) {
    const ns = WA[nsName];
    if (!ns) return '`' + file + '` 未装载';
    if (typeof ns.stat !== 'function') return '`' + file + '` 在场但缺少 stat（功能加载不完整）';
    return null;
  }
  function paint(ctx, title, body) { return ctx.sec(title, body); }
  function hint(ctx, t) { return t ? '<p class="wj-hint">' + ctx.esc(t) + '</p>' : ''; }
  function nz(v) { return v == null ? '—' : String(v); }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }
  function nums(ctx, pairs) {
    return hint(ctx, pairs.map(function (p) { return p[0] + ' ' + nz(p[1]); }).join(' · '));
  }
  /** 故障码：八台都有 faults，一律按「码 × 次数」摊开（不求和）。 */
  function faultsLine(ctx, st) {
    const f = st && st.faults;
    if (!f || typeof f !== 'object') return '';
    const ks = Object.keys(f).sort();
    if (!ks.length) return hint(ctx, '还没记过故障码。');
    return hint(ctx, '故障码：' + ks.map(function (k) { return k + ' × ' + nz(f[k]); }).join('；'));
  }
  /** 关着：中性措辞，且对默认关的台明说「默认就关」（不许用因果句式）。 */
  function offLine(ctx, defOff) {
    return hint(ctx, '当前是关着的' + (defOff ? '；这台默认就关，不是我关的，也不等于没跑过。' : '；关着不等于没跑过。'));
  }
  const BLOCKS = [
    { id: 'attention', ns: 'readerAttention', file: 'engines/reader-attention.js', title: '注意力', port: 'readerAttention.stat()', defOff: true },
    { id: 'confusion', ns: 'readerConfusion', file: 'engines/reader-confusion.js', title: '读岔', port: 'readerConfusion.stat()', defOff: true },
    { id: 'recall', ns: 'recallCue', file: 'engines/recall-cue.js', title: '召回提示', port: 'recallCue.stat()', defOff: true },
    { id: 'reward', ns: 'rewardLag', file: 'engines/reward-lag.js', title: '奖励延迟', port: 'rewardLag.stat()', defOff: true },
    { id: 'thread', ns: 'threadVisibility', file: 'engines/thread-visibility.js', title: '线头可见度', port: 'threadVisibility.stat()', defOff: true },
    { id: 'jargon', ns: 'jargonDebt', file: 'engines/jargon-debt.js', title: '行话欠账', port: 'jargonDebt.stat()', defOff: true },
    { id: 'director', ns: 'directorPlanLog', file: 'engines/director-plan-log.js', title: '导演日志', port: 'directorPlanLog.stat()', defOff: true },
    { id: 'archive', ns: 'archiveHide', file: 'engines/archive-hide.js', title: '旧档收纳', port: 'archiveHide.stat()', defOff: false }
  ];
  function blockAttention(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.readerAttention.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.readerAttention.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['算过', st.scored], ['挡下', st.refused], ['挤出去', st.evicted], ['最近档位', st.lastBand]
    ]) + faultsLine(ctx, st));
  }
  function blockConfusion(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.readerConfusion.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.readerConfusion.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['改过口', st.switched], ['重了', st.dup], ['挡下', st.refused], ['探过', st.probes], ['最近档位', st.lastBand]
    ]) + faultsLine(ctx, st));
  }
  function blockRecall(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.recallCue.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.recallCue.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['拼过', st.composed], ['挡下', st.refused], ['没盖到', st.uncovered], ['丢掉', st.dropped], ['最近条数', st.lastCount]
    ]) + faultsLine(ctx, st));
  }
  function blockReward(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.rewardLag.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.rewardLag.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记过', st.noted], ['重了', st.dup], ['挡下', st.refused], ['探过', st.probes], ['最近档位', st.lastBand]
    ]) + faultsLine(ctx, st));
  }
  /** 读者看见几条（OPV40-10）：把可见度四档挂到线轴的行上。
   *  两处读口都要在场：`threadIndex.build()` 给 lineKey，`threadVisibility.byLine()` 给四档。
   *  缺哪一处就点名哪一处——「挂不上」与「读者看不见」是两件事。
   *  排序口径：最看不见的在前（作者最该先知道哪条线读者根本没印象）。
   */
  function threadLines(ctx) {
    if (!WA.threadIndex || typeof WA.threadIndex.build !== 'function') {
      return hint(ctx, '线轴缺席（WA.threadIndex.build 未导出），这一格挂不上线。');
    }
    if (!WA.threadVisibility || typeof WA.threadVisibility.byLine !== 'function') {
      return hint(ctx, '线级可见度读口缺席（WA.threadVisibility.byLine 未导出）—— 上面的计数不是按线的读数。');
    }
    let b = null, err = '';
    try { b = WA.threadIndex.build({ cap: 200 }); } catch (e) { err = errOf(e); }
    if (err) return hint(ctx, '线轴读数失败（' + ctx.esc(err) + '）—— 不落成「一条线也没有」。');
    if (!b || b.ok !== true) {
      return hint(ctx, '线轴读数不可用（' + ctx.esc((b && b.reason) || '未知') + '）—— 不是「没有线」。');
    }
    let r = null, rerr = '';
    try { r = WA.threadVisibility.byLine({ lines: b.lines }); } catch (e) { rerr = errOf(e); }
    if (rerr) return hint(ctx, '按线可见度读数失败（' + ctx.esc(rerr) + '）—— 不落成空态。');
    if (!r || r.ok !== true) {
      return hint(ctx, '按线可见度读数不可用（' + ctx.esc((r && r.shapeNote) || (r && r.reason) || '未知') + '）—— 不是「没人看」。');
    }
    const c = r.counts || {};
    let html = hint(ctx, '线上共 ' + nz(r.total) + ' 条：读者很显眼 ' + nz(c.loud)
      + ' · 看得清 ' + nz(c.clear) + ' · 只有点影子 ' + nz(c.faint)
      + ' · 完全看不见 ' + nz(c.hidden) + ' · 没量过 ' + nz(c.unknown));
    const rank = { hidden: 0, faint: 1, unknown: 2, clear: 3, loud: 4 };
    const seen = (Array.isArray(r.lines) ? r.lines : []).filter(function (x) { return x && x.observed; })
      .slice().sort(function (x, y) {
        const rx = rank[x.grade] == null ? 9 : rank[x.grade];
        const ry = rank[y.grade] == null ? 9 : rank[y.grade];
        if (rx !== ry) return rx - ry;
        return String(x.lineKey) < String(y.lineKey) ? -1 : 1;
      });
    if (!seen.length) {
      html += hint(ctx, '还没有任何一条线量过可见度 —— 「没量过」不等于「读者看不见」。');
    } else {
      html += '<ul class="wj-list wa-line-surface">' + seen.slice(0, 5).map(function (x) {
        return '<li>' + ctx.esc(x.title || x.lineKey) + ' <span class="wa-dim">[' + ctx.esc(x.grade)
          + (x.idx == null ? '' : ' · ' + nz(x.idx)) + ']</span></li>';
      }).join('') + '</ul>';
      if (seen.length > 5) html += hint(ctx, '另有 ' + (seen.length - 5) + ' 条未列出（这一屏只列 5 条）。');
    }
    if (r.orphanTotal) {
      html += hint(ctx, '另有 ' + nz(r.orphanTotal) + ' 条可见度观测挂不上任何一条线'
        + '（key 与 lineKey 不同源），按边界只报数量。');
    }
    return html;
  }
  function blockThread(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.threadVisibility.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) {
      return paint(ctx, cf.title, offLine(ctx, cf.defOff)
        + hint(ctx, '可见度账当前是关着的，所以「读者看见几条」这一格没有读数 —— 没量过不是看不见。'));
    }
    let st = null, err = '';
    try { st = WA.threadVisibility.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['算过', st.scored], ['挡下', st.refused], ['探过', st.probes], ['最近等级', st.lastGrade]
    ]) + faultsLine(ctx, st) + threadLines(ctx));
  }
  function blockJargon(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.jargonDebt.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.jargonDebt.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记过', st.noted], ['重了', st.dup], ['挡下', st.refused], ['查过', st.queries], ['最近欠账', st.lastDebt]
    ]) + faultsLine(ctx, st));
  }
  function blockDirector(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.directorPlanLog.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.directorPlanLog.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记过', st.noted], ['重了', st.dup], ['挡下', st.refused], ['挤出去', st.evicted], ['读过楼层', st.readFloors]
    ]) + faultsLine(ctx, st));
  }
  function blockArchive(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.archiveHide.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.archiveHide.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['计划过', st.plans], ['能藏', st.hideable], ['留下了', st.kept], ['挡下', st.blocked]
    ]) + faultsLine(ctx, st));
  }
  /**
   * 第十段（v2.654.0 追加 · EXV40-13）：线这一块吃掉多少注入预算。
   *   ── 为什么放在「读感」页而不是新开一页 ───────────────────────────
   *   这一页已经在回答「读者看见什么」（注意力 / 读岔 / 召回 / 线头可见度）；
   *   「为了让他看见这些，预算花在哪」是同一个问题的另一半。单开一页会把
   *   「看见几条」与「为此花了多少」拆到两个屏上，玩家永远拼不起来。
   *   ── 为什么**不进** BLOCKS / IDS / FILES ────────────────────────
   *   这三张表与专锁 `tests/player-readfeel-v2641.js` 逐项对账（`IDS.length === 8`）。
   *   本段读的是**另一个 ns**（`threadInjectBudget`），与本页八块的「stat() 一行读数」不同族，
   *   硬塞进 BLOCKS 会让那三张表变成对不上的账。所以它像底账页第九段一样：
   *   **同页、不同族、挂在 PAINTERS 之后**，不改 VERSION、不改三张表。
   *   ── 四态 ───────────────────────────────────────────────────
   *   引擎缺席（点名文件，明说不是「线不占预算」）/ 算不出来（说「没判」）/
   *   没有线进注入（说清是「这一轮没有线」而不是「预算为零」）/ 有读数（占多少、折几条、挤掉几条）。
   */
  function blockThreadBudget(ctx) {
    const NS = 'threadInjectBudget';
    const FILE = 'engines/thread-inject-budget.js';
    const TITLE = '线占的注入预算';
    const a = absenceOf(NS, FILE);
    if (a) return paint(ctx, TITLE, ctx.empty('无法读取：' + a + ' —— 这不是「线不占预算」，是这一面算不出来。'));
    let r = null, err = '';
    try { r = WA.threadInjectBudget.budgetView(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, TITLE, ctx.empty('读的时候出错（' + ctx.esc(err) + '）—— 没判，不是没花预算。'));
    if (!r || typeof r !== 'object') return paint(ctx, TITLE, ctx.empty('暂时没有读到这项记录。'));
    if (r.ok !== true) {
      // 「算不出来」与「线一点预算都不占」必须长得不一样：前者点名原因码。
      return paint(ctx, TITLE, ctx.empty('这一面没判（' + ctx.esc(String(r.reason == null ? '未标注' : r.reason))
        + '）—— ' + ctx.esc(String(r.why || '算不出线占多少'))));
    }
    let html = nums(ctx, [
      ['预算', r.budget === Infinity ? '不限' : r.budget],
      ['线用了', r.used],
      ['省下', r.saved],
      ['线数', Array.isArray(r.lines) ? r.lines.length : 0]
    ]);
    const folded = Array.isArray(r.folded) ? r.folded.length : 0;
    const dropped = Array.isArray(r.dropped) ? r.dropped.length : 0;
    if (folded) html += hint(ctx, '预算不够，折了 ' + folded + ' 条：只折成「标题（阶段）」，线没有消失。');
    if (dropped) html += hint(ctx, '还有 ' + dropped + ' 条这一轮被挤出去（预算不够，不是线没了）。');
    if (r.clean === true) html += hint(ctx, '这一轮没有线进注入 —— 是账上没有线，不是预算为零。');
    // 紧迫度未知时**必须说出来**：否则「先折哪条」看起来像排过序。
    if (r.urgencyKnown !== true) {
      html += hint(ctx, '紧迫度未知（' + String(r.urgencyWhy || '到期面没给出读数') + '）—— 折叠顺序只是摘要原序，不是「哪条不急」。');
    }
    if (Array.isArray(r.unjudged) && r.unjudged.length) {
      html += hint(ctx, '另有 ' + r.unjudged.length + ' 条没判（摘要缺字段，这里不替它拼半句）。');
    }
    return paint(ctx, TITLE, '<div class="wa-line-surface">' + html + '</div>');
  }
  const PAINTERS = [blockAttention, blockConfusion, blockRecall, blockReward, blockThread, blockJargon, blockDirector, blockArchive];
  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「读感」这一页缺席</h3><p>页面未能加载（esc / sec / empty）；这不是读感不存在，是页面未能加载完整。</p></section>';
    }
    // 第九/十段：挂在 PAINTERS 之后，不进 BLOCKS（理由见 blockThreadBudget 头注释）。
    return PAINTERS.map(function (p) { return p(ctx); }).join('') + blockThreadBudget(ctx);
  }
  WA.playerReadfeelPage = {
    VERSION: VERSION,
    page: page,
    BLOCKS: BLOCKS,
    IDS: BLOCKS.map(function (b) { return b.id; }),
    FILES: BLOCKS.map(function (b) { return b.file; }),
    DEF_OFF: BLOCKS.filter(function (b) { return b.defOff; }).map(function (b) { return b.id; })
  };
})();
