/**
 * WorldAxis ui/pages/player-housekeep-page.js — 玩家「内务」页（v2.638.0，R323）
 *
 * ── 它治什么 ──────────────────────────────────────────────
 *   前七页接的是「世界长什么样」「故事还剩什么」「话怎么到你眼前」「别人怎么待你」。
 *   这一页接的是**房子里的卫生**：历史文本被清过几遍、旧消息藏了多少、
 *   社群便签贴了几张、选项板挂过几次、长对话被折过几回、
 *   延迟令牌排队多深、睡前的梦被打了几个标记、临时条目扫掉了几条。
 *   八台引擎都有干净的 stat() 读口，ui/ 对它们的引用是 0。
 *
 * ── 本页唯一的结构难题：**开关读口分两种形态**（如实登记）────────
 *   · 四台叫 `getSettings()`：deepClean / autoHide / communityNote / choiceBoard；
 *   · 四台叫 `settings()`：compactTiming / deferToken / dreamSettle / ephemeralScrub。
 *   八台都**真有** `DEF.enabled = true` 且都在入口处 `if (!cfg.enabled) return …`，
 *   ⇒ 「被关掉了」分支必须有（恰 8 处，与「文面」页同数但读口名不一样）。
 *   ⚠ 这里**不能**写 `WA[cf.ns][cf.sw]()` 这种动态取：功能上没错，但静态扫描器看不见，
 *   会让这八台继续留在零读名单里（R316 踩过一次，返工一整轮）。所以每块写字面调用。
 *
 * ── 与前面几页的差异：refused / faults 都不齐 ─────────────────
 *   · 有 `faults` 分布 + `refused` + `blocked`：前三台（deepClean / autoHide / communityNote）；
 *   · 有 `faults` 但拒收字段叫 `rejects`：choiceBoard（第四台）；
 *   · 有 `refused`：deferToken；
 *   · 拒收字段叫 `bad` / `badType`：compactTiming / dreamSettle / ephemeralScrub。
 *   因此 `faultsLine` 只被四块使用，拒收口径**每块按自己的真字段写**：谁有念谁、谁没有不许编。
 *
 * ── 四条硬契约（与前面几页同款）──────────────────────────
 *   ① **缺席即点名**：引擎不在场时报 engines/*.js 文件名并说「接线缺口」，绝不渲染成 0；
 *   ② **零写世界**：只调 stat() 与 settings 读口，不碰 apply / scan / mount / scrub 这些写口；
 *   ③ **被关掉了 ≠ 没跑过**：开关关着就说关着，不许把 0 读成「这条管道没跑过」；
 *   ④ **esc/sec/empty 由 ui/journal.js 注入**，本页不自带兜底。
 *
 * ── 刻意不做 ──────────────────────────────────────────────
 *   · 不把八台的「拒收/坏输入/过期」合并成一个「异常数」：四台的含义各不相同
 *     （拒收是规矩挡下、rejects 是点错了、bad 是无法折叠、badType 是类型不对）；
 *   · 不加任何按钮 —— 这一页全是「看一眼」。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.638.0';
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
  /** 故障码：只有四块有 faults；必须按「码×次数」摊开，不求和、不翻译。 */
  function faultsLine(ctx, st) {
    const f = st && st.faults;
    if (!f || typeof f !== 'object') return '';
    const ks = Object.keys(f).sort();
    if (!ks.length) return hint(ctx, '还没记过故障码。');
    return hint(ctx, '故障码：' + ks.map(function (k) { return k + ' × ' + nz(f[k]); }).join('；'));
  }
  /** 拒收行（deepClean / autoHide / communityNote / deferToken 四块用）。 */
  function refusedLine(ctx, st) {
    const n = Number(st && st.refused);
    if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');
    return hint(ctx, '拒收过 ' + n + ' 次，最近一次：' + nz(st.lastReason));
  }
  const BLOCKS = [
    { id: 'deep', ns: 'deepClean', file: 'engines/deep-clean.js', title: '深度清扫', port: 'deepClean.stat()', sw: 'getSettings' },
    { id: 'hide', ns: 'autoHide', file: 'engines/auto-hide.js', title: '旧消息收纳', port: 'autoHide.stat()', sw: 'getSettings' },
    { id: 'note', ns: 'communityNote', file: 'engines/community-note.js', title: '社群便签', port: 'communityNote.stat()', sw: 'getSettings' },
    { id: 'board', ns: 'choiceBoard', file: 'engines/choice-board.js', title: '选项板', port: 'choiceBoard.stat()', sw: 'getSettings' },
    { id: 'compact', ns: 'compactTiming', file: 'engines/compact-timing.js', title: '折叠时机', port: 'compactTiming.stat()', sw: 'settings' },
    { id: 'defer', ns: 'deferToken', file: 'engines/defer-token.js', title: '延迟令牌', port: 'deferToken.stat()', sw: 'settings' },
    { id: 'dream', ns: 'dreamSettle', file: 'engines/dream-settle.js', title: '梦的标记', port: 'dreamSettle.stat()', sw: 'settings' },
    { id: 'scrub', ns: 'ephemeralScrub', file: 'engines/ephemeral-scrub.js', title: '临时条目', port: 'ephemeralScrub.stat()', sw: 'settings' }
  ];
  function blockDeep(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.deepClean.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.deepClean.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['冻结过', st.frozen], ['扫过', st.scanned], ['备过', st.prepared],
      ['审过', st.reviewed], ['落过', st.applied], ['挡下', st.blocked]
    ]) + refusedLine(ctx, st) + faultsLine(ctx, st));
  }
  function blockHide(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.autoHide.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.autoHide.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['计划过', st.planned], ['藏过', st.hidden], ['撤回过', st.revoked],
      ['挤出去', st.evicted], ['挡下', st.blocked]
    ]) + refusedLine(ctx, st) + faultsLine(ctx, st));
  }
  function blockNote(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.communityNote.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.communityNote.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['贴过', st.pushed], ['送到', st.delivered], ['有人看过', st.acked],
      ['覆盖过', st.covered], ['挤出去', st.evicted], ['挡下', st.blocked]
    ]) + refusedLine(ctx, st) + faultsLine(ctx, st));
  }
  function blockBoard(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.choiceBoard.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.choiceBoard.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['挂上', st.mounts], ['卸下', st.unmounts], ['点过', st.clicks],
      ['确认过', st.confirms], ['选中', st.chosen], ['落过', st.applied]
    ]) + (Number(st.rejects) > 0
      ? hint(ctx, '点错/被拒 ' + nz(st.rejects) + ' 次，最近一次：' + nz(st.lastReason))
      : hint(ctx, '这一局还没点错过。')) + faultsLine(ctx, st));
  }
  function blockCompact(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.compactTiming.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.compactTiming.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['算过时机', st.plans], ['折过', st.folds], ['押着', st.holds], ['没到', st.nones]
    ]) + (Number(st.bad) > 0
      ? hint(ctx, '算不出来 ' + nz(st.bad) + ' 次，最近一次：' + nz(st.lastReason))
      : hint(ctx, '这一局还没算错过。')));
  }
  function blockDefer(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.deferToken.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.deferToken.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['排上', st.scheduled], ['真跑了', st.fired], ['已过期', st.stale],
      ['被取消', st.cancelled], ['抛了', st.threw], ['排成序', st.serialed]
    ]) + refusedLine(ctx, st));
  }
  function blockDream(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.dreamSettle.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.dreamSettle.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['筛过', st.screened], ['太短', st.tooShort], ['只会套模板', st.templateOnly],
      ['能过', st.passed], ['盖过印', st.stamped]
    ]) + (Number(st.badType) > 0
      ? hint(ctx, '类型不对 ' + nz(st.badType) + ' 次（是调用方给错，不是引擎拒收）。')
      : hint(ctx, '还没有人给错过类型。')));
  }
  function blockScrub(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.ephemeralScrub.settings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.ephemeralScrub.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['登记过', st.registered], ['扫过', st.scrubs], ['去掉的字数', st.removedTotal],
      ['没找到的', st.missingTotal], ['多扫的', st.overMatchTotal], ['挤出去', st.evicted]
    ]) + (Number(st.badType) > 0
      ? hint(ctx, '类型不对 ' + nz(st.badType) + ' 次（是调用方给错，不是引擎拒收）。')
      : hint(ctx, '还没有人给错过类型。')));
  }
  const PAINTERS = [blockDeep, blockHide, blockNote, blockBoard, blockCompact, blockDefer, blockDream, blockScrub];
  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「内务」这一页缺席</h3><p>缺注入符号（esc / sec / empty）；这不是内务不存在，是页面装载面残缺。</p></section>';
    }
    return PAINTERS.map(function (p) { return p(ctx); }).join('');
  }
  WA.playerHousekeepPage = {
    VERSION: VERSION,
    page: page,
    BLOCKS: BLOCKS,
    IDS: BLOCKS.map(function (b) { return b.id; }),
    FILES: BLOCKS.map(function (b) { return b.file; })
  };
})();
