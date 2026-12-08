/**
 * WorldAxis ui/pages/player-rehearse-page.js — 玩家「推演」页（v2.644.0，R327）
 *
 * ── 它治什么 ──────────────────────────────────────────────
 *   前面几页接的是「现状」；这一页接的是**要是那样呢**：
 *   假想跑了几条、排练过几轮、接管/让位几回、观察投影投了几次、
 *   成败定了几级、世界边界推过几道、抽签抽了几把、主动拉取拉了几次。
 *   八台引擎均有 stat() 读口，ui/ 对它们的引用是 0。
 *
 * ── 开关是 2 + 3 + 3（第六种口径）──────────────────────────
 *   · getSettings()：simRehearsal / takeoverYield；
 *   · settings()：observationProjection / successGrade / weightedDraw；
 *   · 无开关读口：counterfactualSandbox / worldBounds / proactive
 *     ⇒ 「关着的」恰 **5 处**（不是 8）。
 *
 * ── 另一个差异：拒收字段有第三个变体 ───────────────────────
 *   refused（排练/让位/抽签）、badInput（定级）、badWeights（抽签）、
 *   **refusals**（世界边界，名字不同，不是笔误，是它自己的口径）。
 *   逐块按真字段写；合并成一个「异常数」会丢掉归因（谁挡的、谁给的错）。
 *
 * ── 三条本页纪律 ───────────────────────────────────────
 *   ① proactive 的 `lastPullAt` 是时间戳 ⇒ **不渲染**（同 R326：没有格式化器就不说）；
 *   ② 无开关读口的三台，页面上**不出现**开关行（缺就是缺，不编）；
 *   ③ 其余四条硬契约（缺席点名 / 零写 / 关着不猜因果 / esc 由 journal 注入）照旧。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.645.0';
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
  function offLine(ctx) {
    return hint(ctx, '当前是关着的（enabled = false）；关着不等于没跑过。');
  }
  /** 拒收行：排练 / 让位 / 抽签叫 refused。 */
  function refusedLine(ctx, st) {
    const n = Number(st && st.refused);
    if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');
    return hint(ctx, '拒收过 ' + n + ' 次，最近一次：' + nz(st.lastReason));
  }
  /** 世界边界的拒收叫 refusals（第三变体）。 */
  function refusalsLine(ctx, st) {
    const n = Number(st && st.refusals);
    if (!(n > 0)) return hint(ctx, '这道边界还没拒绝过。');
    return hint(ctx, '拒绝过 ' + n + ' 次。');
  }
  const BLOCKS = [
    { id: 'sandbox', ns: 'counterfactualSandbox', file: 'engines/counterfactual-sandbox.js', title: '假如', port: 'counterfactualSandbox.stat()', sw: '' },
    { id: 'rehearse', ns: 'simRehearsal', file: 'engines/sim-rehearsal.js', title: '排练', port: 'simRehearsal.stat()', sw: 'getSettings' },
    { id: 'yield', ns: 'takeoverYield', file: 'engines/takeover-yield.js', title: '接管与让位', port: 'takeoverYield.stat()', sw: 'getSettings' },
    { id: 'observe', ns: 'observationProjection', file: 'engines/observation-projection.js', title: '观察投影', port: 'observationProjection.stat()', sw: 'settings' },
    { id: 'grade', ns: 'successGrade', file: 'engines/success-grade.js', title: '成败定级', port: 'successGrade.stat()', sw: 'settings' },
    { id: 'bounds', ns: 'worldBounds', file: 'engines/world-bounds.js', title: '世界边界', port: 'worldBounds.stat()', sw: '' },
    { id: 'draw', ns: 'weightedDraw', file: 'engines/weighted-draw.js', title: '抽签', port: 'weightedDraw.stat()', sw: 'settings' },
    { id: 'proactive', ns: 'proactive', file: 'engines/proactive.js', title: '主动拉取', port: 'proactive.stat()', sw: '' }
  ];
  function blockSandbox(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.counterfactualSandbox.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['开过分叉', st.forks], ['跑过推演', st.simulations], ['比过差异', st.diffs]
    ]));
  }
  function blockRehearse(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.simRehearsal.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.simRehearsal.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['排过', st.plans], ['走过步', st.steps], ['落定', st.commits], ['中弃', st.aborts], ['悬空', st.unresolvedHits]
    ]) + refusedLine(ctx, st));
  }
  function blockYield(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.takeoverYield.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.takeoverYield.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['占着', st.holds], ['已让出', st.released], ['过期命中', st.staleHits]
    ]) + refusedLine(ctx, st));
  }
  function blockObserve(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.observationProjection.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.observationProjection.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['投过', st.projects], ['给了席位', st.seats], ['遮过', st.redacted], ['降过级', st.degraded], ['挡下', st.blocked]
    ]) + (Number(st.blocked) > 0
      ? hint(ctx, '投影被挡过 ' + nz(st.blocked) + ' 次，最近一次：' + nz(st.lastReason))
      : hint(ctx, '这一局还没被挡过。')));
  }
  function blockGrade(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.successGrade.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.successGrade.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['定过级', st.graded], ['说不准', st.unknown], ['最近档位', st.lastBand]
    ]) + (Number(st.badInput) > 0
      ? hint(ctx, '参数给错过 ' + nz(st.badInput) + ' 次（是调用方给错，不是引擎拒收）。')
      : hint(ctx, '还没有人给错过参数。')));
  }
  function blockBounds(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.worldBounds.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['离开过', st.aways], ['回来过', st.returns], ['暂停过', st.pauses], ['继续过', st.resumes],
      ['下过令', st.orders], ['压过时', st.compresses]
    ]) + refusalsLine(ctx, st));
  }
  function blockDraw(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.weightedDraw.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, offLine(ctx));
    let st = null, err = '';
    try { st = WA.weightedDraw.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['抽过', st.draws], ['平抽', st.plain], ['运气好', st.lucked], ['保底', st.pitied]
    ]) + (Number(st.badWeights) > 0
      ? hint(ctx, '权重给错 ' + nz(st.badWeights) + ' 次（是调用方给错，不是引擎拒收）。')
      : hint(ctx, '还没有人给错过权重。')) + refusedLine(ctx, st));
  }
  function blockProactive(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.proactive.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['拉过', st.pulls], ['冷却跳过', st.skippedCooldown], ['关着跳过', st.skippedDisabled], ['没榨干跳过', st.skippedNotDrained]
    ]) + (st.lastReason ? hint(ctx, '最近一次理由：' + nz(st.lastReason)) : hint(ctx, '还没拉过。')));
  }
  const PAINTERS = [blockSandbox, blockRehearse, blockYield, blockObserve, blockGrade, blockBounds, blockDraw, blockProactive];
  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「推演」这一页缺席</h3><p>缺注入符号（esc / sec / empty）；这不是推演不存在，是页面装载面残缺。</p></section>';
    }
    return PAINTERS.map(function (p) { return p(ctx); }).join('');
  }
  WA.playerRehearsePage = {
    VERSION: VERSION,
    page: page,
    BLOCKS: BLOCKS,
    IDS: BLOCKS.map(function (b) { return b.id; }),
    FILES: BLOCKS.map(function (b) { return b.file; }),
    NO_SWITCH: BLOCKS.filter(function (b) { return !b.sw; }).map(function (b) { return b.id; })
  };
})();
