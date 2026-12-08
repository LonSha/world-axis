/**
 * WorldAxis ui/pages/player-readfeel-page.js — 玩家「读感」页（v2.641.0，R326）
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
  const VERSION = '2.641.0';
  function absenceOf(nsName, file) {
    const ns = WA[nsName];
    if (!ns) return '`' + file + '` 未装载';
    if (typeof ns.stat !== 'function') return '`' + file + '` 在场但缺少 stat（装载面残缺）';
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
    return hint(ctx, '当前是关着的（enabled = false）' + (defOff ? '；这台默认就关，不是我关的，也不等于没跑过。' : '；关着不等于没跑过。'));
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
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.readerAttention.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.readerAttention.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['算过', st.scored], ['挡下', st.refused], ['挤出去', st.evicted], ['最近档位', st.lastBand]
    ]) + faultsLine(ctx, st));
  }
  function blockConfusion(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.readerConfusion.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.readerConfusion.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['改过口', st.switched], ['重了', st.dup], ['挡下', st.refused], ['探过', st.probes], ['最近档位', st.lastBand]
    ]) + faultsLine(ctx, st));
  }
  function blockRecall(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.recallCue.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.recallCue.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['拼过', st.composed], ['挡下', st.refused], ['没盖到', st.uncovered], ['丢掉', st.dropped], ['最近条数', st.lastCount]
    ]) + faultsLine(ctx, st));
  }
  function blockReward(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.rewardLag.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.rewardLag.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记过', st.noted], ['重了', st.dup], ['挡下', st.refused], ['探过', st.probes], ['最近档位', st.lastBand]
    ]) + faultsLine(ctx, st));
  }
  function blockThread(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.threadVisibility.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.threadVisibility.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['算过', st.scored], ['挡下', st.refused], ['探过', st.probes], ['最近等级', st.lastGrade]
    ]) + faultsLine(ctx, st));
  }
  function blockJargon(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.jargonDebt.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.jargonDebt.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记过', st.noted], ['重了', st.dup], ['挡下', st.refused], ['查过', st.queries], ['最近欠账', st.lastDebt]
    ]) + faultsLine(ctx, st));
  }
  function blockDirector(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.directorPlanLog.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.directorPlanLog.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记过', st.noted], ['重了', st.dup], ['挡下', st.refused], ['挤出去', st.evicted], ['读过楼层', st.readFloors]
    ]) + faultsLine(ctx, st));
  }
  function blockArchive(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.archiveHide.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx, cf.defOff));
    let st = null, err = '';
    try { st = WA.archiveHide.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['计划过', st.plans], ['能藏', st.hideable], ['留下了', st.kept], ['挡下', st.blocked]
    ]) + faultsLine(ctx, st));
  }
  const PAINTERS = [blockAttention, blockConfusion, blockRecall, blockReward, blockThread, blockJargon, blockDirector, blockArchive];
  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「读感」这一页缺席</h3><p>缺注入符号（esc / sec / empty）；这不是读感不存在，是页面装载面残缺。</p></section>';
    }
    return PAINTERS.map(function (p) { return p(ctx); }).join('');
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
