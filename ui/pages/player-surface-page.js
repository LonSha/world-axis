/**
 * WorldAxis ui/pages/player-surface-page.js — 玩家「文面」页（v2.636.0，R321）
 *
 * ── 它治什么 ──────────────────────────────────────────────
 *   前面五页接的是「世界长什么样」与「故事还剩什么」。
 *   这一页接的是**模型写的话到玩家眼前这段路**：思考段被剥离了几次、
 *   范围标签解出了几段、前置筛选挡下了谁、观察切片给了几条、
 *   独角戏里有没有漏设定、篇幅策略落到哪档、遮蔽层盖了几个秘密、注入增量的重复率多大。
 *   八台引擎都有干净的 stat() 读口，ui/ 对它们的引用是 0；而玩家真正会问的就是
 *   「为什么刚才那句话没给我看」—— 这一页是这个问题的账。
 *
 * ── 一句话：七块同族、一块不同族（如实登记）─────────────────
 *   七台（reasoningStrip / scopeTag / prefilterGate / observeSlice / soloVoice /
 *   lengthPolicy / redactLayer）的 stat() **完全同族**：
 *   `{ <各自计数器>, refused, blocked, lastReason, faults: { <故障码>: <次数> } }`；
 *   —— 不带 ok（不能套 v.ok !== true），且带 `faults` 分布（本批新引入 faultsLine 把它摊开）。
 *   `injectDelta` 不同族：`{ measures, lastAt, lastDupRate, lastSources, off }`，没有 refused / faults。
 *
 * ── 与 R320「余绪」页的反差（如实登记）──────────────────
 *   八台**都有总开关**（各文件 `DEF = { enabled: true, ... }`）⇒ 本页**必须**有「被关掉了」分支；
 *   「余绪」页八台都没有，那边的「无此分支」不能照抄 —— 两边正好互为反例，这正是本批要记住的一条。
 *
 * ── 四条硬契约（与前三页同款）──────────────────────────
 *   ① **缺席即点名**：引擎不在场时报 engines/*.js 文件名并说「接线缺口」，绝不渲染成 0；
 *   ② **零写世界**：只调 stat() / getSettings() / last()，不碰 store 写面、不碰 strip/redact 这类处理器；
 *   ③ **被关掉就说被关掉**，不说「没跑过」（两者在账面上完全不同）；
 *   ④ **esc/sec/empty 由 ui/journal.js 注入**，本页不自带兜底。
 *
 * ── 刻意不做 ──────────────────────────────────────────────
 *   · 不把故障码翻译成人话：`no-tag-close` 原样念，念不懂比念错好；
 *   · 不把 faults 求和成一个「健康分」：求和会掩掉是哪个码在刷；
 *   · 不加任何按钮 —— 这一页全是「看一眼」。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.636.0';
  function absenceOf(nsName, file, needFns) {
    const ns = WA[nsName];
    if (!ns) return '`' + file + '` 未装载';
    const miss = (needFns || ['stat']).filter(function (f) { return typeof ns[f] !== 'function'; });
    if (miss.length) return '`' + file + '` 在场但缺少 ' + miss.join(' / ') + '（装载面残缺）';
    return null;
  }
  function paint(ctx, title, body) { return ctx.sec(title, body); }
  function hint(ctx, t) { return t ? '<p class="wj-hint">' + ctx.esc(t) + '</p>' : ''; }
  function nz(v) { return v == null ? '—' : String(v); }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }
  function nums(ctx, pairs) {
    const parts = pairs.map(function (p) { return p[0] + ' ' + nz(p[1]); });
    return hint(ctx, parts.join(' · '));
  }
  /** 拒收行：拒收过就念次数与 blockage，没拒收过就明说没拒收过。 */
  function refusedLine(ctx, st) {
    const n = Number(st && st.refused);
    const b = Number(st && st.blocked);
    if (!(n > 0) && !(b > 0)) return hint(ctx, '这一局还没拒收过。');
    return hint(ctx, '拒收过 ' + n + ' 次 · 挡下 ' + b + ' 次，最近一次：' + nz(st.lastReason));
  }
  /** 故障码分布：本批新复用件。faults 是 { <码>: <次数> }，不求和、不翻译。 */
  function faultsLine(ctx, st) {
    const f = (st && st.faults) || null;
    const ks = f ? Object.keys(f) : [];
    if (!ks.length) return hint(ctx, '还没记过故障码。');
    const parts = ks.sort().map(function (k) { return k + '×' + f[k]; });
    return hint(ctx, '故障码：' + parts.join(' · '));
  }
  const BLOCKS = [
    { id: 'think', ns: 'reasoningStrip', file: 'engines/reasoning-strip.js', need: ['stat', 'getSettings'], title: '思考段剥离', port: 'reasoningStrip.stat()' },
    { id: 'scope', ns: 'scopeTag', file: 'engines/scope-tag.js', need: ['stat', 'getSettings'], title: '范围标签', port: 'scopeTag.stat()' },
    { id: 'prefilter', ns: 'prefilterGate', file: 'engines/prefilter-gate.js', need: ['stat', 'getSettings'], title: '前置筛选', port: 'prefilterGate.stat()' },
    { id: 'slice', ns: 'observeSlice', file: 'engines/observe-slice.js', need: ['stat', 'getSettings'], title: '观察切片', port: 'observeSlice.stat()' },
    { id: 'solo', ns: 'soloVoice', file: 'engines/solo-voice.js', need: ['stat', 'getSettings'], title: '独角戏', port: 'soloVoice.stat()' },
    { id: 'length', ns: 'lengthPolicy', file: 'engines/length-policy.js', need: ['stat', 'getSettings'], title: '篇幅策略', port: 'lengthPolicy.stat()' },
    { id: 'redact', ns: 'redactLayer', file: 'engines/redact-layer.js', need: ['stat', 'getSettings'], title: '遮蔽层', port: 'redactLayer.stat()' },
    { id: 'delta', ns: 'injectDelta', file: 'engines/inject-delta.js', need: ['stat', 'settings'], title: '注入增量', port: 'injectDelta.stat()' }
  ];
  function blockThink(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, set = null, err = '';
    try { set = WA.reasoningStrip.getSettings(); st = WA.reasoningStrip.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '这条管道被关掉了（getSettings().enabled === false）；关掉了，不是没跑过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['过手', st.calls], ['带思考段的', st.had], ['扣住未闭合的', st.held], ['剥掉的字数', st.chars]
    ]) + faultsLine(ctx, st) + refusedLine(ctx, st));
  }
  function blockScope(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, set = null, err = '';
    try { set = WA.scopeTag.getSettings(); st = WA.scopeTag.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '这条管道被关掉了（getSettings().enabled === false）；关掉了，不是没跑过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['解过', st.parsed], ['解出的段', st.spans], ['出圈的字数', st.plainChars], ['标签不成对的', st.bad]
    ]) + faultsLine(ctx, st) + refusedLine(ctx, st));
  }
  function blockPrefilter(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, set = null, err = '';
    try { set = WA.prefilterGate.getSettings(); st = WA.prefilterGate.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '这条管道被关掉了（getSettings().enabled === false）；关掉了，不是没跑过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['筛过', st.screened], ['认下的', st.picked], ['挡下的', st.dropped], ['截短的', st.truncated]
    ]) + faultsLine(ctx, st) + refusedLine(ctx, st));
  }
  function blockSlice(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, set = null, err = '';
    try { set = WA.observeSlice.getSettings(); st = WA.observeSlice.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '这条管道被关掉了（getSettings().enabled === false）；关掉了，不是没跑过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['切过', st.slices], ['真看到的', st.perceived], ['同场的', st.coPresent]
    ]) + faultsLine(ctx, st) + refusedLine(ctx, st));
  }
  function blockSolo(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, set = null, err = '';
    try { set = WA.soloVoice.getSettings(); st = WA.soloVoice.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '这条管道被关掉了（getSettings().enabled === false）；关掉了，不是没跑过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['给过提示的', st.briefs], ['查过', st.checked], ['漏了设定的', st.leaked],
      ['超长的', st.overlong], ['提问过多', st.questions], ['标签堆砌', st.labelHeavy]
    ]) + faultsLine(ctx, st) + refusedLine(ctx, st));
  }
  function blockLength(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, set = null, err = '';
    try { set = WA.lengthPolicy.getSettings(); st = WA.lengthPolicy.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '这条管道被关掉了（getSettings().enabled === false）；关掉了，不是没跑过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['解过', st.parsed], ['落到档上的', st.hit], ['没指定的', st.unspecified],
      ['低于下限的', st.belowMin], ['数目不对的', st.badNumber]
    ]) + faultsLine(ctx, st) + refusedLine(ctx, st));
  }
  function blockRedact(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, set = null, err = '';
    try { set = WA.redactLayer.getSettings(); st = WA.redactLayer.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '这条管道被关掉了（getSettings().enabled === false）；关掉了，不是没跑过。'));
    return paint(ctx, cf.title, nums(ctx, [
      ['过手', st.calls], ['盖住的秘密', st.secrets], ['盖住的头部', st.headers],
      ['降级兜底', st.fallback], ['深度截断', st.depthCut], ['循环引用', st.cycles]
    ]) + faultsLine(ctx, st) + refusedLine(ctx, st));
  }
  function blockDelta(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这条管道缺席：' + a + '；这是这一面没接上。'));
    let st = null, set = null, err = '';
    try { set = WA.injectDelta.settings(); st = WA.injectDelta.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读不出来（' + ctx.esc(err) + '）；这是读不出来。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容；这是读不出来。'));
    if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '这条管道被关掉了（settings().enabled === false）；关掉了，不是没跑过。'));
    let body = nums(ctx, [
      ['量过', st.measures], ['最近一次重复率', st.lastDupRate],
      ['最近一次来源数', st.lastSources], ['关着的时候被调过', st.off]
    ]);
    if (!(Number(st.measures) > 0)) body += hint(ctx, '这一局还没量过注入增量。');
    return paint(ctx, cf.title, body);
  }
  const PAINTERS = [blockThink, blockScope, blockPrefilter, blockSlice, blockSolo, blockLength, blockRedact, blockDelta];
  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「文面」这一页缺席</h3><p>缺注入符号（esc / sec / empty）；这不是文面不存在，是页面装载面残缺。</p></section>';
    }
    return PAINTERS.map(function (p) { return p(ctx); }).join('');
  }
  WA.playerSurfacePage = {
    VERSION: VERSION,
    page: page,
    BLOCKS: BLOCKS,
    IDS: BLOCKS.map(function (b) { return b.id; }),
    FILES: BLOCKS.map(function (b) { return b.file; })
  };
})();
