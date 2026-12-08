/**
 * WorldAxis ui/pages/player-gatekeep-page.js — 玩家「把关」页（v2.640.0，R325）
 *
 * ── 它治什么 ──────────────────────────────────────────────
 *   前面几页接的是「有什么」；这一页接的是**过不过得去**：
 *   推进被挡了几次、身份核不实几个、来源对不上几条、计划名册拒了几个、
 *   故障上下文捕了几次、令牌预算裁了几回、场面预算押了几次、跟进闸门拦了几道。
 *   八台引擎都有读数口（六台 `stat()`，sourceReconcile / planRoster 是 `stats()`），ui/ 对它们的引用是 0。
 *
 * ── 本页两个独特之处（如实登记）──────────────────────────
 *   ① **开关是 2 + 5 + 1**：advanceIdem / tokenBudget 叫 `getSettings()`；
 *      identityMatch / sourceReconcile / planRoster / sceneBudget / followupGate 叫 `settings()`；
 *      faultContext（core/）**没有开关读口** ⇒ 「被关掉了」恰 **7 处**，不是 8 处。
 *   ② **faultContext 的读口不是纯计数**：它带 `ring` / `cap`（环形缓冲）、
 *      `retriable`（字符串数组）、`lastCtx`（对象或 null）。
 *      ⇒ 这一块**不许**把对象直接渲染（否则页面上会出 `[object Object]`），
 *      也不许把 `retriable` 数组当成数字；本页单独写 `lastCtxLine` 与「可重试两类」两个行函数。
 *      这是本仓第一次在玩家页处理**结构化读口**（前九页全是纯计数）。
 *
 * ── 四条硬契约（与前面几页同款）──────────────────────────
 *   ① **缺席即点名**：引擎不在场时报 engines/*.js（core/*.js）文件名并说「接线缺口」；
 *   ② **零写世界**：只调 stat() 与 settings 读口，不碰 begin / commit / match / admit 这些写口；
 *   ③ **被关掉了 ≠ 没跑过**：有读口的七台说关着，faultContext 无读口就不说；
 *   ④ **esc/sec/empty 由 ui/journal.js 注入**，本页不自带兜底。
 *
 * ── 刻意不做 ──────────────────────────────────────────────
 *   · 不把 refused / rejected / blocked / discards 合并成「异常数」：四者的归属方各不相同；
 *   · 不加任何按钮 —— 这一页全是「看一眼」。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.640.0';
  function absenceOf(nsName, file, readName) {
    const ns = WA[nsName];
    const rn = readName || 'stat';
    if (!ns) return '`' + file + '` 未装载';
    // v2.644.0 教训：八台的读口名**不是同一个**——六台是 `stat`，sourceReconcile /
    //   planRoster 是 `stats`。上一版这里硬写 `ns.stat`，那两块在「存在性检查」这一步就被
    //   判成「装载面残缺」，永远走不到读数据；专锁的假引擎同样硬写 stat，于是 70 项全绿。
    if (typeof ns[rn] !== 'function') return '`' + file + '` 在场但缺少 ' + rn + '（装载面残缺）';
    return null;
  }
  function paint(ctx, title, body) { return ctx.sec(title, body); }
  function hint(ctx, t) { return t ? '<p class="wj-hint">' + ctx.esc(t) + '</p>' : ''; }
  function nz(v) { return v == null ? '—' : String(v); }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }
  function nums(ctx, pairs) {
    return hint(ctx, pairs.map(function (p) { return p[0] + ' ' + nz(p[1]); }).join(' · '));
  }
  /** 拒收行：advanceIdem / tokenBudget 有 refused。 */
  function refusedLine(ctx, st) {
    const n = Number(st && st.refused);
    if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');
    return hint(ctx, '拒收过 ' + n + ' 次，最近一次：' + nz(st.lastReason));
  }
  /** 最近一次故障上下文：lastCtx 是对象或 null，**不许**直接渲染。 */
  function lastCtxLine(ctx, st) {
    const c = st && st.lastCtx;
    if (!c || typeof c !== 'object') return hint(ctx, '还没捕过异常。');
    return hint(ctx, '最近一次：' + nz(c.operation) + ' / ' + nz(c.kind) + '（第 ' + nz(c.seq) + ' 次）');
  }
  /** 可重试两类：retriable 是字符串数组，**不许**当数字念。 */
  function retriableLine(ctx, st) {
    const r = st && st.retriable;
    if (!Array.isArray(r)) return '';
    if (!r.length) return hint(ctx, '当前没有可重试的故障类。');
    return hint(ctx, '可重试的两类：' + r.join(' / '));
  }
  const BLOCKS = [
    { id: 'advance', ns: 'advanceIdem', file: 'engines/advance-idempotence.js', title: '推进重复不叠加', port: 'advanceIdem.stat()', sw: 'getSettings', read: 'stat' },
    { id: 'identity', ns: 'identityMatch', file: 'engines/identity-match.js', title: '身份核实', port: 'identityMatch.stat()', sw: 'settings', read: 'stat' },
    { id: 'source', ns: 'sourceReconcile', file: 'engines/source-reconcile.js', title: '来源对账', port: 'sourceReconcile.stats()', sw: 'settings', read: 'stats' },
    { id: 'roster', ns: 'planRoster', file: 'engines/plan-roster.js', title: '计划名册', port: 'planRoster.stats()', sw: 'settings', read: 'stats' },
    { id: 'fault', ns: 'faultContext', file: 'core/fault-context.js', title: '故障上下文', port: 'faultContext.stat()', sw: '', read: 'stat' },
    { id: 'token', ns: 'tokenBudget', file: 'engines/token-budget.js', title: '令牌预算', port: 'tokenBudget.stat()', sw: 'getSettings', read: 'stat' },
    { id: 'scene', ns: 'sceneBudget', file: 'engines/scene-budget.js', title: '场面预算', port: 'sceneBudget.stat()', sw: 'settings', read: 'stat' },
    { id: 'followup', ns: 'followupGate', file: 'engines/followup-gate.js', title: '跟进闸', port: 'followupGate.stat()', sw: 'settings', read: 'stat' }
  ];
  function blockAdvance(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file, cf.read);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.advanceIdem.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.advanceIdem.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['开过', st.begins], ['重了', st.dups], ['落定', st.commits], ['中弃', st.aborts]
    ]) + refusedLine(ctx, st));
  }
  function blockIdentity(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file, cf.read);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.identityMatch.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.identityMatch.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['核过', st.matches], ['对上了', st.matched], ['说不准', st.ambiguous],
      ['不知道', st.unknown], ['丢掉', st.dropped], ['校过', st.calibrated]
    ]));
  }
  function blockSource(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file, cf.read);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.sourceReconcile.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.sourceReconcile.stats(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['收过', st.captures], ['判过', st.verdicts], ['丢掉', st.discards],
      ['对过账', st.reconciles], ['撤过', st.undos]
    ]));
  }
  function blockRoster(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file, cf.read);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.planRoster.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.planRoster.stats(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['收进名册', st.admits], ['拒了', st.rejected], ['选中', st.picks], ['知会过', st.knownBys]
    ]) + (Number(st.rejected) > 0
      ? hint(ctx, '名册拒过 ' + nz(st.rejected) + ' 次，最近一次：' + nz(st.lastReason))
      : hint(ctx, '这一局还没拒过名册。')));
  }
  function blockFault(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file, cf.read);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.faultContext.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['包过', st.wraps], ['捕过', st.caught], ['又抛出', st.rethrown], ['救回', st.recovered],
      ['重试过', st.retried], ['重试成', st.retryOk], ['重试败', st.retryFail],
      ['环里', st.ring], ['环上限', st.cap]
    ]) + lastCtxLine(ctx, st) + retriableLine(ctx, st));
  }
  function blockToken(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file, cf.read);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.tokenBudget.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.tokenBudget.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['看过', st.observed], ['裁过', st.trimmed], ['留了样本', st.samples]
    ]) + refusedLine(ctx, st));
  }
  function blockScene(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file, cf.read);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.sceneBudget.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.sceneBudget.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记过', st.notes], ['卡过', st.stalls], ['押过', st.holds], ['归过零', st.resets], ['挤出去', st.evicted]
    ]) + (Number(st.badInput) > 0
      ? hint(ctx, '参数给错过 ' + nz(st.badInput) + ' 次（是调用方给错，不是引擎拒收）。')
      : hint(ctx, '还没有人给错过参数。')));
  }
  function blockFollowup(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file, cf.read);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.followupGate.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.followupGate.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['到期过', st.dues], ['真放行', st.fires], ['拦下', st.blocked], ['挤出去', st.evicted]
    ]) + (Number(st.blocked) > 0
      ? hint(ctx, '闸门拦过 ' + nz(st.blocked) + ' 次，最近一次：' + nz(st.lastReason))
      : hint(ctx, '这一局还没被拦过。')));
  }
  const PAINTERS = [blockAdvance, blockIdentity, blockSource, blockRoster, blockFault, blockToken, blockScene, blockFollowup];
  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「把关」这一页缺席</h3><p>缺注入符号（esc / sec / empty）；这不是把关不存在，是页面装载面残缺。</p></section>';
    }
    return PAINTERS.map(function (p) { return p(ctx); }).join('');
  }
  WA.playerGatekeepPage = {
    VERSION: VERSION,
    page: page,
    BLOCKS: BLOCKS,
    IDS: BLOCKS.map(function (b) { return b.id; }),
    FILES: BLOCKS.map(function (b) { return b.file; })
  };
})();
