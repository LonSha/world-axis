/**
 * WorldAxis ui/pages/player-stitch-page.js — 玩家「铺陈」页（v2.644.0，R328；v2.654.0 OPV40-11 加支线明细）
 *
 * ── 它治什么 ──────────────────────────────────────────────
 *   前面几页接的是「发生了什么」（现状、来路、推演出来的可能）；
 *   这一页接的是**它是怎么被铺开的**：场外还排着几场、支线发了几枝、
 *   母题重复了几回、节拍被遮住几次、节奏疲劳记了几笔、场面叙述落了几幕、
 *   世界简报出了几版、节奏校正动了几次。
 *   八台引擎均有 stat() 读口，ui/ 对它们的引用是 0。
 *
 * ── 开关是 7 + 1（第七种口径）──────────────────────────────
 *   · getSettings()：offstageQueue / threadSprout / motif / beatMask /
 *                    pacingFatigue / worldBrief / tempo；
 *   · 无开关读口：sceneNarrative（engines/scene-narrative.js 只导出读口，无 settings）
 *     ⇒「关着的」恰 **7 处**（不是 8）。
 *   ⚠ 与 R326 的「八台全 getSettings」不同：那一页是**同类八台**，这一页是**混着的**，
 *     故不许把「八块」直接当成「八处开关」——照抄上一页会在这里当场红。
 *
 * ── 另一个差异：`faults` 是结构化字典，不是计数器 ────────────
 *   五台（motif / beatMask / pacingFatigue / sceneNarrative / tempo）带 `faults: { 码: 次数 }`。
 *   它**不能求和**（求和就把「哪一类异常、几次」这条归因丢了），故 faultsLine 按
 *   「码 × 次数」逐条摊开，一条不合并；空字典说「还没有异常记录」，不说「0 次」。
 *
 * ── 三条本页纪律 ───────────────────────────────────────
 *   ① pacingFatigue 的 `lastAt` 是时间戳 ⇒ **不渲染**（同 R326/R327：没有格式化器就不说）；
 *      `lastBand` 是标量快照 ⇒ 用「最近档位」单列，不当计数；
 *   ② 唯一无开关读口的 sceneNarrative **不出现**开关行（缺就是缺，不编）；
 *   ③ 拒收字段按块取真名：refused（场内六台）/ dropped（支线放弃）/ blocked（遮罩与节奏挡下），
 *      不合并成「异常数」；其余三条硬契约（缺席点名 / 零写 / esc 由 journal 注入）照旧。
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
  function offLine(ctx) {
    return hint(ctx, '当前已关闭，历史记录仍会保留。');
  }
  /** 拒收行：场内六台叫 refused。 */
  function refusedLine(ctx, st) {
    const n = Number(st && st.refused);
    if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');
    return hint(ctx, '拒收过 ' + n + ' 次，最近一次：' + nz(st.lastReason));
  }
  /** 结构化异常字典：按「码 × 次数」摊开，不求和、不吞空。 */
  function faultsLine(ctx, st) {
    const f = st && st.faults;
    const keys = f && typeof f === 'object' ? Object.keys(f) : [];
    if (!keys.length) return hint(ctx, '还没有异常记录。');
    return hint(ctx, '记过 ' + keys.length + ' 类异常：'
      + keys.map(function (k) { return k + '×' + nz(f[k]); }).join(' · '));
  }
  const BLOCKS = [
    { id: 'offstage', ns: 'offstageQueue', file: 'engines/offstage-queue.js', title: '场外排队', port: 'offstageQueue.stat()', sw: 'getSettings' },
    { id: 'sprout', ns: 'threadSprout', file: 'engines/thread-sprout.js', title: '支线发芽', port: 'threadSprout.stat()', sw: 'getSettings' },
    { id: 'motif', ns: 'motif', file: 'engines/motif.js', title: '母题', port: 'motif.stat()', sw: 'getSettings' },
    { id: 'mask', ns: 'beatMask', file: 'engines/beat-mask.js', title: '节拍遮罩', port: 'beatMask.stat()', sw: 'getSettings' },
    { id: 'fatigue', ns: 'pacingFatigue', file: 'engines/pacing-fatigue.js', title: '节奏疲劳', port: 'pacingFatigue.stat()', sw: 'getSettings' },
    { id: 'scene', ns: 'sceneNarrative', file: 'engines/scene-narrative.js', title: '场面叙述', port: 'sceneNarrative.stat()', sw: '' },
    { id: 'brief', ns: 'worldBrief', file: 'engines/world-brief.js', title: '世界简报', port: 'worldBrief.stat()', sw: 'getSettings' },
    { id: 'tempo', ns: 'tempo', file: 'engines/tempo.js', title: '节奏', port: 'tempo.stat()', sw: 'getSettings' }
  ];
  function blockOffstage(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.offstageQueue.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.offstageQueue.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['挑过', st.picks], ['走过步', st.steps]
    ]) + refusedLine(ctx, st));
  }
  /** 支线三栏逐条（OPV40-11）：候选 / 进行中逐条列；噪点只报数量。
   *  为什么不列噪点：噪点是被筛掉的引子（从来没成为世界里的线），
   *  把它们摊到玩家面前等于把作者丢掉的想法当事实讲；数量是事实，内容是剧透。
   *  逐栏 cap 5：手札一屏放得下，超出如实说「另有 N 条未列出」。
   */
  const SPROUT_CAP = 5;
  function sproutList(ctx, list, emptyText) {
    const arr0 = Array.isArray(list) ? list.filter(function (t) { return t && typeof t === 'object'; }) : [];
    if (!arr0.length) return hint(ctx, emptyText);
    const shown = arr0.slice(0, SPROUT_CAP);
    let html = '<ul class="wj-list">';
    shown.forEach(function (t) {
      const title = String(t.title || t.hook || '（未命名）');
      const tail = [];
      if (t.hook && String(t.hook) !== title) tail.push('钩子：' + String(t.hook));
      if (t.cost) tail.push('代价：' + String(t.cost));
      html += '<li>' + ctx.esc(title)
        + (tail.length ? ' <span class="wa-dim">' + ctx.esc(tail.join(' · ')) + '</span>' : '')
        + '</li>';
    });
    html += '</ul>';
    if (arr0.length > shown.length) {
      html += hint(ctx, '另有 ' + (arr0.length - shown.length) + ' 条未列出（这一屏每栏只列 ' + SPROUT_CAP + ' 条）。');
    }
    return html;
  }
  /** 四态分明：读口缺席 / 返回非对象 / 抛错 / 读到空，各自说清，不落成同一个空态。 */
  function sproutDetail(ctx) {
    if (!WA.threadSprout || typeof WA.threadSprout.view !== 'function') {
      return hint(ctx, '支线明细读口缺席（WA.threadSprout.view 未导出）—— 上面的计数不是明细。');
    }
    let v = null, err = '';
    try { v = WA.threadSprout.view(); } catch (e) { err = errOf(e); }
    if (err) return hint(ctx, '支线明细读数失败（' + ctx.esc(err) + '）—— 这不是「没有枝」。');
    if (!v || typeof v !== 'object') {
      return hint(ctx, '支线明细读口在场但没给出三栏（view() 返回非对象）—— 这不是「没有枝」。');
    }
    const noise = Array.isArray(v.noise) ? v.noise : [];
    return hint(ctx, '候选（还没上钩）')
      + sproutList(ctx, v.candidates, '现在没有候着的枝。')
      + hint(ctx, '进行中')
      + sproutList(ctx, v.live, '现在没有正在跑的枝。')
      + (noise.length
        ? hint(ctx, '另有 ' + noise.length + ' 条被筛掉的引子（不会成为线，按边界只报数量）。')
        : hint(ctx, '还没有被筛掉的引子。'));
  }
  function blockSprout(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.threadSprout.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.threadSprout.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['发出', st.sprouted], ['钩住', st.hooked], ['收了', st.closed]
    ]) + (Number(st.dropped) > 0
      ? hint(ctx, '放弃过 ' + nz(st.dropped) + ' 枝（枝自己灭了，不是被拒收）。')
      : hint(ctx, '还没有枝被放弃。')) + refusedLine(ctx, st) + sproutDetail(ctx));
  }
  function blockMotif(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.motif.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.motif.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记下', st.notes], ['重复', st.repeats], ['走过刻度', st.ticks], ['淡出', st.drops]
    ]) + (Number(st.blocked) > 0
      ? hint(ctx, '被拦下 ' + nz(st.blocked) + ' 次，最近一次：' + nz(st.lastReason))
      : hint(ctx, '还没被拦下过。')) + faultsLine(ctx, st));
  }
  function blockMask(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.beatMask.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.beatMask.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['排过', st.plans], ['推进过', st.advanced]
    ]) + (Number(st.blocked) > 0
      ? hint(ctx, '挡下 ' + nz(st.blocked) + ' 次，最近一次：' + nz(st.lastReason))
      : hint(ctx, '遮罩还没挡过谁。')) + faultsLine(ctx, st));
  }
  function blockFatigue(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.pacingFatigue.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.pacingFatigue.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记过', st.recorded], ['重复挡回', st.dup], ['挤出', st.evicted], ['探过', st.probes],
      ['最近档位', st.lastBand]
    ]) + refusedLine(ctx, st) + faultsLine(ctx, st));
  }
  function blockScene(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let st = null, err = '';
    try { st = WA.sceneNarrative.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['落过幕', st.scenes], ['留过痕', st.traces]
    ]) + refusedLine(ctx, st) + faultsLine(ctx, st));
  }
  function blockBrief(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.worldBrief.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.worldBrief.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['出过简报', st.boards], ['写过行', st.lines], ['按过静默', st.quiets], ['编过历书', st.almanacs]
    ]) + refusedLine(ctx, st));
  }
  function blockTempo(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('无法读取：' + a + '；这是这项功能暂不可用。'));
    let set = null;
    try { set = WA.tempo.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读取失败（' + ctx.esc(errOf(e)) + '）。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.tempo.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('暂时无法读取这项记录。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['校过', st.checks], ['改过节奏', st.shifts]
    ]) + (Number(st.blocked) > 0
      ? hint(ctx, '挡下 ' + nz(st.blocked) + ' 次，最近一次：' + nz(st.lastReason))
      : hint(ctx, '节奏还没被挡过。')) + faultsLine(ctx, st));
  }
  const PAINTERS = [blockOffstage, blockSprout, blockMotif, blockMask, blockFatigue, blockScene, blockBrief, blockTempo];
  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「铺陈」这一页缺席</h3><p>页面未能加载（esc / sec / empty）；这不是铺陈不存在，是页面未能加载完整。</p></section>';
    }
    return PAINTERS.map(function (p) { return p(ctx); }).join('');
  }
  WA.playerStitchPage = {
    VERSION: VERSION,
    page: page,
    BLOCKS: BLOCKS,
    IDS: BLOCKS.map(function (b) { return b.id; }),
    FILES: BLOCKS.map(function (b) { return b.file; }),
    NO_SWITCH: BLOCKS.filter(function (b) { return !b.sw; }).map(function (b) { return b.id; }),
    FAULT_BLOCKS: ['motif', 'mask', 'fatigue', 'scene', 'tempo']
  };
})();
