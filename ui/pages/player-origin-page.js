/**
 * WorldAxis ui/pages/player-origin-page.js — 玩家「来路」页（v2.639.0，R324）
 *
 * ── 它治什么 ──────────────────────────────────────────────
 *   前面几页接的是「现在」：世界长什么样、故事还剩什么、话怎么到眼前、别人怎么待你、房子里的卫生。
 *   这一页接的是**时间沉下来的东西**：人长了几岁、遗誓绑了几条、自传里记了几次顿悟、
 *   地下扒出几件旧物、故事弧结了几条、时代思潮登过几篇、研究收束验过几遍、叙事推演跑过几轮。
 *   八台引擎都有干净的 stat() 读口，ui/ 对它们的引用是 0。
 *
 * ── 本页最麻烦的一层：开关语义**分四层**（如实登记）───────────
 *   · 有开关读口：researchClosure / narrativeDeduction（都叫 `getSettings()`）
 *     ⇒ 只有这两块能写「被关掉了」（恰 2 处，不多不少）；
 *   · 有 enabled 语义但**读口未导出**：legacyOath / autobiographyEpiphany / periodicalIdeology
 *     （三台都有 `DEF.enabled = true` 且入口处 `if (!cfg.enabled)`，但导出块里没有开关成员）
 *     ⇒ 页面**只能不显示开关**，也不许调 —— 调了就是假装有；
 *   · 压根没有开关：aging / civilizationRelic / arcSettle ⇒ 同前，不许编。
 *   这是本批第四种开关口径（前面三项分别是：全无 / 全有 / 全无公开口 / 两种形态各半）。
 *
 * ── 与前面几页的差异：拒收字段三套名字 ──────────────────
 *   · `refused`：legacyOath / autobiographyEpiphany / periodicalIdeology；
 *   · `rejected`：arcSettle / researchClosure（验不过，不是被杀）；
 *   · `badInput`：aging / arcSettle（调用方给错）。
 *   因此本页没有全页通用的拒收行；三套口径各写各的，谁有念谁、谁没有不许编。
 *
 * ── 四条硬契约（与前面几页同款）──────────────────────────
 *   ① **缺席即点名**：引擎不在场时报 engines/*.js 文件名并说「接线缺口」，绝不渲染成 0；
 *   ② **零写世界**：只调 stat() 与 settings 读口，不碰 bindLegacyOath / advance / open / close 这些写口；
 *   ③ **被关掉了 ≠ 没跑过**：开关关着就说关着（只有两块有这能力）；
 *   ④ **esc/sec/empty 由 ui/journal.js 注入**，本页不自带兜底。
 *
 * ── 刻意不做 ──────────────────────────────────────────────
 *   · 不把 refused / rejected / badInput 合并成「异常数」：三者归属方不同（规矩挡下 / 验不过 / 给错参数）；
 *   · 不加任何按钮 —— 这一页全是「看一眼」。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.639.0';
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
  /** 故障码：本页只有 researchClosure 一台有 faults。 */
  function faultsLine(ctx, st) {
    const f = st && st.faults;
    if (!f || typeof f !== 'object') return '';
    const ks = Object.keys(f).sort();
    if (!ks.length) return hint(ctx, '还没记过故障码。');
    return hint(ctx, '故障码：' + ks.map(function (k) { return k + ' × ' + nz(f[k]); }).join('；'));
  }
  /** 拒收行：只有三台叫 refused（legacyOath / autobiographyEpiphany / periodicalIdeology）。 */
  function refusedLine(ctx, st) {
    const n = Number(st && st.refused);
    if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');
    return hint(ctx, '拒收过 ' + n + ' 次，最近一次：' + nz(st.lastReason));
  }
  /** 参数不对：只有 aging / arcSettle 有 badInput。 */
  function badInputLine(ctx, st) {
    const n = Number(st && st.badInput);
    if (!(n > 0)) return hint(ctx, '还没有人给错过参数。');
    return hint(ctx, '参数给错过 ' + n + ' 次（是调用方给错，不是引擎拒收）。');
  }
  const BLOCKS = [
    { id: 'aging', ns: 'aging', file: 'engines/aging.js', title: '年岁', port: 'aging.stat()' },
    { id: 'oath', ns: 'legacyOath', file: 'engines/legacy-oath.js', title: '遗誓', port: 'legacyOath.stat()' },
    { id: 'epiphany', ns: 'autobiographyEpiphany', file: 'engines/autobiography-epiphany.js', title: '自传顿悟', port: 'autobiographyEpiphany.stat()' },
    { id: 'relic', ns: 'civilizationRelic', file: 'engines/civilization-relic.js', title: '旧物', port: 'civilizationRelic.stat()' },
    { id: 'arc', ns: 'arcSettle', file: 'engines/arc-settle.js', title: '故事弧', port: 'arcSettle.stat()' },
    { id: 'ideology', ns: 'periodicalIdeology', file: 'engines/periodical-ideology.js', title: '时代思潮', port: 'periodicalIdeology.stat()' },
    { id: 'research', ns: 'researchClosure', file: 'engines/research-closure.js', title: '研究收束', port: 'researchClosure.stat()' },
    { id: 'deduction', ns: 'narrativeDeduction', file: 'engines/narrative-deduction.js', title: '叙事推演', port: 'narrativeDeduction.stat()' }
  ];
  function blockAging(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.aging.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['登记过', st.registered], ['长过岁', st.advanced], ['岁了', st.yearsUp], ['顶到上限', st.clamped]
    ]) + badInputLine(ctx, st));
  }
  function blockOath(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.legacyOath.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['绑过', st.oathsBound], ['真的追过', st.enforced], ['行过罚', st.sanctioned]
    ]) + refusedLine(ctx, st));
  }
  function blockEpiphany(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.autobiographyEpiphany.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['顿悟过', st.epiphanies], ['翻过自传', st.views]
    ]) + refusedLine(ctx, st));
  }
  function blockRelic(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.civilizationRelic.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['扒出来', st.discovered], ['试着仿过', st.attempts], ['仿不成', st.failures], ['仿成了', st.breakthroughs]
    ]));
  }
  function blockArc(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.arcSettle.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['开过弧', st.opened], ['添过节点', st.added], ['结过弧', st.closed]
    ]) + (Number(st.rejected) > 0
      ? hint(ctx, '验不过 ' + nz(st.rejected) + ' 次（是这条弧不成立，不是被杀）')
      : hint(ctx, '这一局还没有验不过的弧。')) + badInputLine(ctx, st));
  }
  function blockIdeology(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, err = '';
    try { st = WA.periodicalIdeology.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['登过', st.articlesPublished], ['评过风向', st.tidesAssessed], ['真的动了', st.actionsTriggered]
    ]) + refusedLine(ctx, st));
  }
  function blockResearch(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.researchClosure.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.researchClosure.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['验过', st.verified], ['能过', st.passed], ['存下线索', st.cluesSaved]
    ]) + (Number(st.rejected) > 0
      ? hint(ctx, '验不过 ' + nz(st.rejected) + ' 次，最近一次：' + nz(st.lastReason))
      : hint(ctx, '这一局还没有验不过的。')) + faultsLine(ctx, st));
  }
  function blockDeduction(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let set = null;
    try { set = WA.narrativeDeduction.getSettings(); } catch (e) {
      return paint(ctx, cf.title, ctx.empty('开关读不出来（' + ctx.esc(errOf(e)) + '）；这是读不出来。'));
    }
    if (set && set.enabled === false) return paint(ctx, cf.title, ctx.empty('被关掉了（enabled = false）；关着不等于没跑过。'));
    let st = null, err = '';
    try { st = WA.narrativeDeduction.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['评过轮次', st.evaluatedRounds], ['双轨核过', st.dualTrackEnforced],
      ['补过停滞', st.compensationsTriggered], ['查出规则打架', st.ruleClashesDetected],
      ['派生过', st.spinOffGenerations]
    ]));
  }
  const PAINTERS = [blockAging, blockOath, blockEpiphany, blockRelic, blockArc, blockIdeology, blockResearch, blockDeduction];
  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「来路」这一页缺席</h3><p>缺注入符号（esc / sec / empty）；这不是来路不存在，是页面装载面残缺。</p></section>';
    }
    return PAINTERS.map(function (p) { return p(ctx); }).join('');
  }
  WA.playerOriginPage = {
    VERSION: VERSION,
    page: page,
    BLOCKS: BLOCKS,
    IDS: BLOCKS.map(function (b) { return b.id; }),
    FILES: BLOCKS.map(function (b) { return b.file; })
  };
})();
