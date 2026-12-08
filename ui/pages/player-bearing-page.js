/**
 * WorldAxis ui/pages/player-bearing-page.js — 玩家「场面」页（v2.637.0，R322）
 *
 * ── 它治什么 ──────────────────────────────────────────────
 *   前六页接的是「世界长什么样」「故事还剩什么」「话怎么到你眼前」。
 *   这一页接的是**别人怎么待你**：礼数守没守住、称呼有没有叫错、
 *   习惯小动作露没露、隔墙的话被拆给谁听、座次排在第几位、
 *   身后名声怎么记、派系史里怎么写的、潜台词被评了几回。
 *   八台引擎都有干净的 stat() 读口，ui/ 对它们的引用是 0。
 *
 * ── 与前六页最大的不同：**这一族没有统一形状**（如实登记）────────
 *   · 三台有 `refused`：reputationAfter / factionChronicle / subtextTension；
 *   · 五台有 `badInput`：etiquette / addressForm / habitTell / overhearSplit / floorOrder；
 *   · 八台**都没有**公开的开关读口（subtextTension / factionChronicle 内部有 DEF.enabled，
 *     但只经 WA.settingsBus.read(__REG) 内部消费，__REG 未导出）⇒ 本页**不显示开关状态**，
 *     也**不许**去调 getSettings / settings（那八台里没有这个成员，调了就是假装有）。
 *   因此本页没有 `refusedLine` 那样的同族复用件：每块按自己的真字段写，
 *   有 refused 的念拒收、有 badInput 的念参数不对，谁有念谁、谁没有不许编。
 *
 * ── 四条硬契约（与前三页同款）──────────────────────────
 *   ① **缺席即点名**：引擎不在场时报 engines/*.js 文件名并说「接线缺口」，绝不渲染成 0；
 *   ② **零写世界**：只调 stat()，不碰 register / breach / set / rank 这些写口；
 *   ③ **没有的东西不许编**：没有开关就不显示开关，没有 faults 就不显示故障码；
 *   ④ **esc/sec/empty 由 ui/journal.js 注入**，本页不自带兜底。
 *
 * ── 刻意不做 ──────────────────────────────────────────────
 *   · 不把 badInput 与 refused 合并成一个「异常数」：一个是调用方给错参数，一个是引擎按规矩拒收，
 *     合并之后无法归因到底该改调用还是该改规矩；
 *   · 不加任何按钮 —— 这一页全是「看一眼」。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.637.0';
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
  /** 拒收行：只有三台有 refused，没拒收过就明说（不许默绿也不许默红）。 */
  function refusedLine(ctx, st) {
    const n = Number(st && st.refused);
    if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');
    return hint(ctx, '拒收过 ' + n + ' 次，最近一次：' + nz(st.lastReason));
  }
  /** 参数不对行：只有五台有 badInput。它是「调用方给错」的证据，不是「引擎拒收」。 */
  function badInputLine(ctx, st) {
    const n = Number(st && st.badInput);
    if (!(n > 0)) return hint(ctx, '还没有人给错过参数。');
    return hint(ctx, '参数给错过 ' + n + ' 次（是调用方给错，不是引擎拒收）。');
  }
  const BLOCKS = [
    { id: 'etiquette', ns: 'etiquette', file: 'engines/etiquette.js', title: '礼数', port: 'etiquette.stat()' },
    { id: 'address', ns: 'addressForm', file: 'engines/address-form.js', title: '称呼', port: 'addressForm.stat()' },
    { id: 'habit', ns: 'habitTell', file: 'engines/habit-tell.js', title: '习惯小动作', port: 'habitTell.stat()' },
    { id: 'overhear', ns: 'overhearSplit', file: 'engines/overhear-split.js', title: '隔墙听到的', port: 'overhearSplit.stat()' },
    { id: 'floor', ns: 'floorOrder', file: 'engines/floor-order.js', title: '座次', port: 'floorOrder.stat()' },
    { id: 'repute', ns: 'reputationAfter', file: 'engines/reputation-after.js', title: '身后名声', port: 'reputationAfter.stat()' },
    { id: 'faction', ns: 'factionChronicle', file: 'engines/faction-chronicle.js', title: '派系记事', port: 'factionChronicle.stat()' },
    { id: 'subtext', ns: 'subtextTension', file: 'engines/subtext-tension.js', title: '潜台词', port: 'subtextTension.stat()' }
  ];
  function blockEtiquette(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.etiquette.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['守住的', st.hit], ['破过的', st.breached], ['漏过的', st.missed], ['学到的', st.learned]
    ]) + badInputLine(ctx, st));
  }
  function blockAddress(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.addressForm.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['定过称呼的', st.set], ['查过', st.checked], ['叫得太亲', st.overFamiliar],
      ['叫得太生', st.overFormal], ['还没记录的', st.noRecord]
    ]) + badInputLine(ctx, st));
  }
  function blockHabit(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.habitTell.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['登记过的', st.registered], ['掷过', st.rolled], ['露出来的', st.shown],
      ['收住的', st.hidden], ['被认出的', st.identified]
    ]) + badInputLine(ctx, st));
  }
  function blockOverhear(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.overhearSplit.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['拆过', st.splits], ['听到的人次', st.listeners], ['空场', st.empty]
    ]) + badInputLine(ctx, st));
  }
  function blockFloor(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.floorOrder.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['排过', st.ranked], ['降过位', st.demoted], ['空场', st.empty]
    ]) + badInputLine(ctx, st));
  }
  function blockRepute(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.reputationAfter.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['记过', st.noted], ['改过口', st.revised]
    ]) + refusedLine(ctx, st) + badInputLine(ctx, st));
  }
  function blockFaction(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.factionChronicle.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['归档过', st.archived], ['对过口径', st.compared], ['找到豁免条款', st.exemptionsFound]
    ]) + refusedLine(ctx, st));
  }
  function blockSubtext(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.subtextTension.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['评过', st.assessed], ['编成潜台词', st.encoded], ['解出来', st.decoded],
      ['挡住的空话', st.platitudesBlocked]
    ]) + refusedLine(ctx, st));
  }
  const PAINTERS = [blockEtiquette, blockAddress, blockHabit, blockOverhear, blockFloor, blockRepute, blockFaction, blockSubtext];
  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「场面」这一页缺席</h3><p>缺注入符号（esc / sec / empty）；这不是场面不存在，是页面装载面残缺。</p></section>';
    }
    return PAINTERS.map(function (p) { return p(ctx); }).join('');
  }
  WA.playerBearingPage = {
    VERSION: VERSION,
    page: page,
    BLOCKS: BLOCKS,
    IDS: BLOCKS.map(function (b) { return b.id; }),
    FILES: BLOCKS.map(function (b) { return b.file; })
  };
})();
