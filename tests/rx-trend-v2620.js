/**
 * tests/rx-trend-v2620.js — V32 趋势底座 + 中文文本病五台 专锁（v2.620.0）
 *
 * ── 它治什么（这一批的承诺，逐条要能证伪）────────────────────────────
 *   V31 立了 18 台 rx-*：每台都维护 ring（最近 8 条 band/reading/round），
 *   但全仓**零消费方** —— 于是 V31 只能回答「这一轮写得怎么样」，
 *   回答不了「在变好还是变坏」。V32 分两条线补这个洞：
 *
 *     A 线 core/rx-trend.js —— 把已经存在的 ring 读成趋势读数。
 *        它不重新量正文、不读 store、不写盘；ring 重启清零是刻意的（rx-kit 头注释）。
 *
 *     B 线 五台中文特有文本病 —— V31 十八台量的多是「太长/太多/太重复」的通用病，
 *        中文自己还有几类：的连环、对白标签单调、意象跨句复现、翻译腔、信息过密。
 *
 * ── 为什么不能只测「不报错」──────────────────────────────────────────
 *   两台最典型的假绿形态：
 *     ① rxTrend 恒报 steady / 恒报 insufficient-samples —— 看着一片平静；
 *     ② 五台恒报 ok、读数恒 0 —— 同样看着平静。
 *   故本锁给每一台都配**正控制**（真会触发它的样本 ⇒ 读数真动）与
 *   **负控制**（不该触发的样本 ⇒ 读数不动），两条同时成立才算量到了东西。
 *
 * ── 本批实测抓出的真缺陷（都写在这里，防止将来被「修回去」）──────────
 *   ① rxDialogueTag 的 run 曾按**句子**连续计数：对话天然是「对白句/标签句」
 *      交替，夹在中间的对白句每次把 run 清零 ⇒ worstRun 恒为 1 ⇒ 本台
 *      **永远抓不到它该抓的东西**。现口径：run 只在**标签序列**上连续计数。
 *   ② rxImageRepeat 的 minChars 曾当**前置门槛**套在所有判据外：51 字正文里
 *      「月光」写 3 遍判 ok。而越短的正文里同一意象反复，词穷感越强。
 *      现口径：绝对次数（alarmTopCap）优先，minChars 只抑制「刚过线」。
 *   ③ rxInfoDensity 同型：53 字里一句塞 14 件新事判 ok。
 *      现口径：单句绝对值（worstCap）优先，minChars 只抑制均值那一路。
 *   【共同形态】三处都是「判据与事实分家」：阈值/门槛的边界写错，平时静默，
 *   实测才现形。故本锁的 C 组逐条钉住这三条的现代码路径。
 *
 * ── 边界（如实登记）────────────────────────────────────────────────
 *   ① 阈值是**默认值**下的行为，不是「好坏判据」：本锁只钉「档位随读数动」，
 *      不钉「6 个『的』就一定算坏」（那是产品口径，改阈值不该让本锁红）。
 *   ② 不测真实正文的观感 —— 那需要人读，锁只测机器可复算的那部分。
 *   ③ 不测跨会话趋势：ring 重启清零是刻意选择，本版不做持久化。
 */
'use strict';
const path = require('path');
const fs = require('fs');
const vm = require('vm');

const BASE = path.join(__dirname, '..');
const VERSION = '2.620.0';
const ENGINES = [
  ['rxDeRun', 'engines/rx-de-run.js', 'derun'],
  ['rxDialogueTag', 'engines/rx-dialogue-tag.js', 'dltag'],
  ['rxImageRepeat', 'engines/rx-image-repeat.js', 'imrep'],
  ['rxTranslationese', 'engines/rx-translationese.js', 'trans'],
  ['rxInfoDensity', 'engines/rx-info-density.js', 'infod']
];

// 正控制：每台一段「应当触发」的正文。
const SAMPLES = {
  // 「的」连环：一句里 6 个「的」⇒ 越过 alarmWorst(5)
  derun: '他的新的那把黑色的很长的刀子放在桌上，父亲的旧的书在这里。',
  // 对白标签单调：连续三次「说道」（中间夹对白句，正是旧实现抓不到的那个形态）
  dltag: '「走吧。」他说道。她说道：「好。」他说道：「那走吧。」',
  // 意象复现：26 字短文里「月光」出现 4 次 ⇒ 越过 topCap(3)
  imrep: '月光照下来。月光很白。月光落在石头上。他抬头看月光。',
  // 翻译腔：四类句式各一处，且字数越过 minChars(100)
  trans: '他做了一个推门的动作。我们对该问题进行了讨论。他被情绪所左右。她显得十分疲惫。'
    + '本段继续补充足够长度的叙述以越过门槛，让字数稳定地超过一百个汉字，从而进入判据区间，'
    + '不再落到短文本的例外里，这一点在实测中被反复验证过，确实是必要的条件之一。',
  // 信息过密：一句里 14 件新事（7 个量词 + 7 个顿号）⇒ 越过 worstCap(8)，正文仅 53 字
  infod: '桌上摆着三只碗、五个碟子、两把刀、四根筷子、六块布、七本书、八张纸、九个瓶子和十个盒子，一共四十三件东西。'
};

// 干净样本：短、具体、有动作，不该触发五台里任何一台。
const CLEAN = '他把刀放在桌上。血还没干。门外有人喊他。';

// 面板显示名表（ui/pages/overview-world-pulse.js 的 TREND_LABELS）
//   它是 rxCraftBrief 的 UNITS[].label 的**副本**（理由见该文件注释：
//   概览页不能调 rxCraftBrief.view()，那会跑 23 台分析并污染 ring）。
//   副本必须有锁盯住同源 —— 这就是那条锁。
// V31 的 18 台：总台的 UNITS 是 18 + 5 共享的**一张表**，本锁若要断言
//   「23 台都跑过」，就必须把 18 台也装进来 —— 否则 missing 恒为 18，
//   那条断言测的是本锁自己的装载面，不是产品。
const CURVE12 = ['engines/rx-tension-curve.js', 'engines/rx-hook-load.js', 'engines/rx-chapter-beat.js', 'engines/rx-beat-density.js', 'engines/rx-scene-cut.js', 'engines/rx-transition-quality.js', 'engines/rx-emotion-arc.js', 'engines/rx-setup-payoff.js', 'engines/rx-foreshadow-debt.js', 'engines/rx-promise-ledger.js', 'engines/rx-prose-voice.js', 'engines/rx-paragraph-flow.js', 'engines/rx-stakes-ledger.js'];
const V31_ENGINES = [
  'engines/rx-sentence-length.js', 'engines/rx-paragraph-mass.js',
  'engines/rx-dialogue-ratio.js', 'engines/rx-quote-balance.js',
  'engines/rx-repetition.js', 'engines/rx-clause-chain.js',
  'engines/rx-pronoun-load.js', 'engines/rx-connective-density.js',
  'engines/rx-numeral-load.js', 'engines/rx-adverb-load.js',
  'engines/rx-cliche-density.js', 'engines/rx-sensory-spread.js',
  'engines/rx-action-verb.js', 'engines/rx-pov-mix.js',
  'engines/rx-time-anchor.js', 'engines/rx-place-anchor.js',
  'engines/rx-question-load.js', 'engines/rx-tag-dump.js'
];

const TREND_LABELS_PATH = 'ui/pages/overview-world-pulse.js';

module.exports = function runRxTrend(a) {
  // ── 装载：与 run.js 同一机制（vm + 逐文件）──
  const WA = (function () {
    require(path.join(BASE, 'tests/mock.js'));
    const files = ['core/settings-bus.js', 'core/rx-scan.js', 'core/rx-kit.js', 'core/rx-trend.js']
      .concat(V31_ENGINES)
      .concat(ENGINES.map(function (e) { return e[1]; }))
      .concat(CURVE12)
      .concat(['engines/rx-craft-brief.js']);
    files.forEach(function (rel) {
      vm.runInThisContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), { filename: rel });
    });
    return global.WorldAxis;
  })();

  /** 造一段 ring：给趋势判据喂可控档位序列。 */
  function rk(bands) {
    return bands.map(function (b, i) {
      return { band: b, reading: { meanChars: 30 + i }, round: i };
    });
  }

  // ── A. 装载面 ──
  a(typeof WA.rxTrend === 'object' && typeof WA.rxTrend.trend === 'function', 'A1 core/rx-trend 在位且 trend 是函数');
  a(WA.rxTrend.MIN_SAMPLES === 3, 'A2 最小样本数是 3（实 ' + WA.rxTrend.MIN_SAMPLES + '）—— 两条读数能连成任何「趋势」');
  let missing = [];
  ENGINES.forEach(function (e) { if (!WA[e[0]] || typeof WA[e[0]].analyze !== 'function') missing.push(e[0]); });
  a(missing.length === 0, 'A3 五台全部装载且都暴露 analyze（缺: ' + (missing.join(',') || '无') + '）');
  a(WA.rxCraftBrief.UNITS.length === 36, 'A4 总台 UNITS = 36 台（18 台 V31 + 5 台 V32 + 12 台 V32 曲线 + 利害；实测回填；实 ' + WA.rxCraftBrief.UNITS.length + '）');
  let notInUnits = ENGINES.filter(function (e) { return WA.rxCraftBrief.UNITS.indexOf(e[0]) < 0; });
  a(notInUnits.length === 0, 'A5 五台都进了总台的显式 UNITS 表（未进: ' + (notInUnits.map(function (e) { return e[0]; }).join(',') || '无') + '）—— 总台不自动枚举，不进表就永远不汇总');
  a(WA.rxTrend.VERSION === VERSION && WA.rxDeRun.VERSION === VERSION,
    'A6 趋势底座与五台声明同一版本 ' + VERSION);

  // ── B. 零写盘（与 V31 同一条最硬的承诺）──
  let writes = [];
  ENGINES.forEach(function (e) {
    const v = WA[e[0]].view();
    if (!v || v.storeWrites !== 0) writes.push(e[0] + '=' + (v && v.storeWrites));
  });
  a(writes.length === 0, 'B1 五台 view().storeWrites 全为 0（非 0: ' + (writes.join(',') || '无') + '）');
  a(WA.rxTrend.view().storeWrites === 0, 'B2 趋势底座 view().storeWrites 也是 0');
  let withKey = ENGINES.filter(function (e) { return WA[e[0]].STORE_KEY !== null && WA[e[0]].STORE_KEY !== undefined; });
  a(withKey.length === 0, 'B3 五台都不声明 STORE_KEY（零容器）');

  // ── C. 三处实测真缺陷的现代码路径（防止被修回去）──
  //   C1/C2 对白标签：run 必须在**标签序列**上连续，而不是按句子。
  //     旧实现下这段样本 worstRun 恒为 1（中间的对白句清零），故本判据当场现形。
  const dt = WA.rxDialogueTag.analyze(SAMPLES.dltag, { force: true });
  a(dt.ok === true && dt.band === 'alarm',
    'C1 rx-dialogue-tag：三次「说道」⇒ alarm（实 ' + (dt && dt.band) + '，worstRun=' + (dt && dt.reading && dt.reading.worstRun) + '，hits=' + (dt && dt.reading && dt.reading.hits) + '）');
  //   【口径】走 alarm 的可以是两条路：worstRun ≥ runCap+2，或 per ≥ alarmPerSent。
  //   故这里不断言 worstRun 的具体值，而断言「读数真看见了三个标签」——
  //   旧实现下 seq 有两项但 worstRun 恒为 1，本判据当场现形。
  a(dt.ok === true && dt.reading.worstRun >= 2,
    'C2 同上：worstRun ≥ 2（实 ' + (dt && dt.reading && dt.reading.worstRun) + '）—— 旧实现恒 1，本台因此永远抓不到它该抓的东西');

  //   C3 意象复现：绝对次数优先，短正文也要报。
  //     旧实现下这段 26 字样本 chars < minChars(120) ⇒ 恒 ok。
  const ir = WA.rxImageRepeat.analyze(SAMPLES.imrep, { force: true });
  a(ir.ok === true && (ir.band === 'watch' || ir.band === 'alarm'),
    'C3 rx-image-repeat：26 字短文里「月光」跨 4 句 ⇒ 报 watch/alarm（实 ' + (ir && ir.band) + '，chars=' + (ir && ir.reading && ir.reading.chars) + '）—— 短文本重复更刺眼，不许被门槛放过');

  //   C4/C5 信息过密：单句绝对值优先，短正文也要报。
  //     旧实现下这段 53 字样本 chars < minChars(150) ⇒ 恒 ok。
  const id = WA.rxInfoDensity.analyze(SAMPLES.infod, { force: true });
  a(id.ok === true && id.band === 'watch',
    'C4 rx-info-density：53 字里一句塞 14 件新事 ⇒ watch（实 ' + (id && id.band) + '，worst=' + (id && id.reading && id.reading.worst) + '）—— 与 C3 同型，绝对值不看整篇长短');
  a(id.ok === true && id.reading.worst > 8,
    'C5 同上：worst > worstCap(8)（实 ' + (id && id.reading && id.reading.worst) + '）—— 判据读的是单句，不是均值');

  //   C6/C7 的连环的密度分母：只数汉字与字母数字，不把标点算进字数。
  //     旧实现用 raw.length 当分母 ⇒ 标点灌水 ⇒ 密度被系统性低估。
  const dr = WA.rxDeRun.analyze(SAMPLES.derun, { force: true });
  a(dr.ok === true && dr.band === 'alarm',
    'C6 rx-de-run：一句 6 个「的」⇒ alarm（实 ' + (dr && dr.band) + '，worst=' + (dr && dr.reading && dr.reading.worst) + '）—— alarmWorst 必须够得到');
  a(dr.ok === true && dr.reading.worst === 6 && dr.reading.perTen > 1.2,
    'C7 同上：worst=6 / perTen>1.2（实 ' + (dr && dr.reading && dr.reading.perTen) + '）—— 分母只数实字，标点不灌水');

  // ── D. 正控制：五台各自的正样本必须真把它推到 watch/alarm ──
  let noTrigger = [];
  ENGINES.forEach(function (e) {
    const key = e[2];
    const r = WA[e[0]].analyze(SAMPLES[key], { force: true });
    if (!r || r.ok !== true) { noTrigger.push(e[0] + ':not-ok(' + (r && r.reason) + ')'); return; }
    if (r.band !== 'watch' && r.band !== 'alarm') noTrigger.push(e[0] + ':band=' + r.band);
  });
  a(noTrigger.length === 0, 'D1 五台的正控制样本都推到了 watch/alarm（未触发: ' + (noTrigger.join(',') || '无') + '）');

  // ── E. 负控制：干净样本不该报警 ──
  let falseAlarm = [];
  ENGINES.forEach(function (e) {
    const r = WA[e[0]].analyze(CLEAN, { force: true });
    if (r && r.ok === true && r.band !== 'ok') falseAlarm.push(e[0] + '=' + r.band);
  });
  a(falseAlarm.length === 0, 'E1 干净样本上五台全部 ok（误报: ' + (falseAlarm.join(',') || '无') + '）');

  // ── F. 趋势判据的五档语义 ──
  const tW = WA.rxTrend.trend(rk(['ok', 'watch', 'alarm']));
  a(tW.ok === true && tW.trend === 'worsening' && tW.delta === 2,
    'F1 逐档恶化 ⇒ worsening（实 ' + (tW && tW.trend) + ' / delta ' + (tW && tW.delta) + '）');
  const tI = WA.rxTrend.trend(rk(['alarm', 'watch', 'ok']));
  a(tI.ok === true && tI.trend === 'improving' && tI.delta === -2,
    'F2 逐档好转 ⇒ improving（实 ' + (tI && tI.trend) + ' / delta ' + (tI && tI.delta) + '）');
  const tS = WA.rxTrend.trend(rk(['watch', 'watch', 'watch']));
  a(tS.ok === true && tS.trend === 'steady' && tS.delta === 0, 'F3 三档同值 ⇒ steady（实 ' + (tS && tS.trend) + '）');
  const tV = WA.rxTrend.trend(rk(['ok', 'alarm', 'ok', 'alarm', 'ok', 'alarm']));
  a(tV.ok === true && tV.trend === 'volatile',
    'F4 来回抖 ⇒ volatile（实 ' + (tV && tV.trend) + '，up ' + (tV && tV.up) + ' / down ' + (tV && tV.down) + '）—— 首尾不同不当成单调恶化');
  //   【关键反向自证】首尾相同的抖，不能被判成 steady。
  //   这正是「用相邻差分之和」而不是「用首尾比」的理由：ok,alarm,ok 首尾相同。
  const tV2 = WA.rxTrend.trend(rk(['ok', 'alarm', 'ok']));
  a(tV2.ok === true && tV2.trend !== 'steady',
    'F5 首尾相同但中间抖过 ⇒ **不是** steady（实 ' + (tV2 && tV2.trend) + '）—— 用首尾比就会在这里撒谎');
  const tN = WA.rxTrend.trend(rk(['ok', 'alarm']));
  a(tN.ok === false && tN.reason === 'insufficient-samples',
    'F6 只有 2 条 ⇒ insufficient-samples（实 ' + (tN && tN.reason) + '）—— 不拿两条读数当趋势');

  // ── G. streak / slope 的判据 ──
  const s3 = WA.rxTrend.streak(rk(['ok', 'watch', 'watch', 'watch']));
  a(s3.ok === true && s3.band === 'watch' && s3.length === 3 && s3.sticky === true,
    'G1 连续 3 条 watch ⇒ length 3 且 sticky（实 ' + (s3 && s3.length) + ' / ' + (s3 && s3.sticky) + '）—— sticky 门槛正是 3');
  const s2 = WA.rxTrend.streak(rk(['ok', 'alarm', 'alarm']));
  a(s2.ok === true && s2.length === 2 && s2.sticky === false,
    'G2 连续 2 条 ⇒ 不 sticky（实 ' + (s2 && s2.length) + ' / ' + (s2 && s2.sticky) + '）—— 两条偶然同档不算缠着');
  const ring6 = rk(['ok', 'ok', 'ok', 'ok', 'ok', 'ok']);
  const sl = WA.rxTrend.slope(ring6, 'meanChars');
  a(sl.ok === true && sl.slope === 1 && sl.first === 30 && sl.last === 35,
    'G3 slope 白名单字段可算（实 slope ' + (sl && sl.slope) + '，30→35）');
  const slBad = WA.rxTrend.slope(ring6, 'longChars');
  a(slBad.ok === false && slBad.reason === 'no-field',
    'G4 配置回显字段（longChars）不进斜率（实 ' + (slBad && slBad.reason) + '）—— 那是设置项，不是逐轮变化的量');

  // ── H. board：只报值得看一眼的台 ──
  const bd = WA.rxTrend.board([
    { ns: 'a', label: 'A', ring: rk(['ok', 'watch', 'alarm']) },
    { ns: 'b', label: 'B', ring: rk(['watch', 'watch', 'watch']) },
    { ns: 'c', label: 'C', ring: rk(['ok', 'ok', 'ok']) },
    { ns: 'd', label: 'D', ring: rk(['ok']) }
  ]);
  a(bd.ok === true && bd.rows.length === 2, 'H1 board 只报 2 台（在恶化 + 缠非 ok；实 ' + (bd.ok ? bd.rows.length : bd.reason) + '）');
  a(bd.ok === true && bd.counts.skipped === 1, 'H2 样本不足的台进 skipped 而不是凭空造一行（实 ' + (bd.ok && bd.counts.skipped) + '）');
  a(bd.ok === true && bd.rows.every(function (r) { return r.ns !== 'c'; }),
    'H3 干净台不出现在表里 —— 这张表是「要改哪几台」，不是全量快照');

  // ── I. 拒绝码闭集（与 V31 同口径：不许现造新码）──
  const CODES = ['disabled', 'no-text', 'no-shape', 'shape-threw', 'shape-unreadable', 'no-sentence', 'no-verdict', 'analyze-threw'];
  let notDisabled = [];
  let badCode = [];
  ENGINES.forEach(function (e) {
    const r = WA[e[0]].analyze(CLEAN);
    if (!r || r.ok !== false || r.reason !== 'disabled') notDisabled.push(e[0] + ':' + (r && r.reason));
    if (r && r.reason && CODES.indexOf(r.reason) < 0) badCode.push(r.reason);
  });
  a(notDisabled.length === 0, 'I1 默认关时五台一律 disabled（异常: ' + (notDisabled.join(',') || '无') + '）');
  a(badCode.length === 0, 'I2 没有现造新拒绝码（越界: ' + (badCode.join(',') || '无') + '）');
  const badRing = WA.rxTrend.trend(null);
  a(badRing.ok === false && badRing.reason === 'bad-ring', 'I3 非数组 ring ⇒ bad-ring（实 ' + (badRing && badRing.reason) + '）');

  // ── J. 总台汇聚：五台进了 UNITS 就真被跑到，且各自有可执行提示 ──
  WA.rxCraftBrief.setSettings({ enabled: true, maxLines: 10 });
  const ins = WA.rxCraftBrief.inspect(SAMPLES.derun + String.fromCharCode(10,10) + SAMPLES.dltag + String.fromCharCode(10,10) + SAMPLES.infod);
  //   【口径】units 是「出了读数的台数」，不是「跑了多少台」——没样本/拒绝的台进 skipped。
  //   故这里断言「23 台都跑过且没缺台」，而不是 units===23（那要求每台都出读数）。
  a(ins.ok === true && ins.units + (ins.skipped || []).length === 36 && (ins.missing || []).length === 0,
    'J1 总台 36 台全都跑过且无缺台（出读数 ' + (ins && ins.units) + ' + 跳过 ' + ((ins && ins.skipped) || []).length + '，missing ' + ((ins && ins.missing) || []).length + '）');
  const v32rows = (ins.rows || []).filter(function (r) { return ENGINES.some(function (e) { return e[0] === r.ns; }); });
  a(v32rows.length >= 3, 'J2 五台里有 ≥3 台在样本上出读数（实 ' + v32rows.length + ' 台）—— 进了 UNITS 不等于被静默跳过');
  const blk = String(WA.rxCraftBrief.buildBlock({ text: SAMPLES.derun + String.fromCharCode(10,10) + SAMPLES.dltag }) || '');
  const jargon = ['alarm', 'watch', 'worstCap', 'perTen', 'ns:', 'rx'].filter(function (k) { return blk.indexOf(k) >= 0; });
  a(jargon.length === 0, 'J3 V32 新增的提示语不带实现术语（出现: ' + (jargon.join(',') || '无') + '）');
  a(blk.indexOf('的') >= 0, 'J4 提示语确实覆盖到 V32 的台（含「的」相关提示；实 ' + JSON.stringify(blk.slice(0, 60)) + '）');
  WA.rxCraftBrief.setSettings({ enabled: false });

  // ── K. 面板显示名副本必须与 UNITS.label 同源 ──
  //   概览页的 TREND_LABELS 是 UNITS[].label 的副本（理由：那边不能调 view()，会污染 ring）。
  //   副本没有锁就会漂移 —— 这一条就是那把锁。
  const src = fs.readFileSync(path.join(BASE, TREND_LABELS_PATH), 'utf8');
  const m = src.match(/const TREND_LABELS = \{([\s\S]*?)\n  \};/);
  a(!!m, 'K1 概览页里有 TREND_LABELS 表（面板趋势行的台名来源）');
  if (m) {
    const pairs = {};
    (m[1].match(/(\w+):\s*'([^']+)'/g) || []).forEach(function (s) {
      const mm = s.match(/(\w+):\s*'([^']+)'/);
      if (mm) pairs[mm[1]] = mm[2];
    });
    // 直接从 runtime 取真名：inspect 的 rows.label 就是 UNITS[].label。
    const insp = WA.rxCraftBrief.inspect(CLEAN);
    const labelByNs = {};
    (insp.rows || []).forEach(function (r) { labelByNs[r.ns] = r.label; });
    let drift = [];
    Object.keys(labelByNs).forEach(function (ns) {
      if (pairs[ns] === undefined) drift.push(ns + ':缺');
      else if (pairs[ns] !== labelByNs[ns]) drift.push(ns + ':' + pairs[ns] + '≠' + labelByNs[ns]);
    });
    a(drift.length === 0, 'K2 TREND_LABELS 与总台 UNITS[].label 逐字同源（漂移: ' + (drift.join(',') || '无') + '）—— 副本可以存在，但必须有锁盯住');
    const extra = Object.keys(pairs).filter(function (k) { return WA.rxCraftBrief.UNITS.indexOf(k) < 0; });
    a(extra.length === 0, 'K3 副本里没有 UNITS 之外的孤儿项（多出: ' + (extra.join(',') || '无') + '）');
  }

  // ── L. 派生性（同一段正文重算必得同一读数）──
  const r1 = JSON.stringify(WA.rxDeRun.analyze(SAMPLES.derun, { force: true }).reading);
  const r2 = JSON.stringify(WA.rxDeRun.analyze(SAMPLES.derun, { force: true }).reading);
  a(r1 === r2, 'L1 引擎读数可复算（不掺时钟/随机）');
  const tr1 = JSON.stringify(WA.rxTrend.trend(rk(['ok', 'watch', 'alarm'])));
  const tr2 = JSON.stringify(WA.rxTrend.trend(rk(['ok', 'watch', 'alarm'])));
  a(tr1 === tr2, 'L2 趋势读数是纯函数（同输入逐字同输出）');
};

module.exports.runAll = module.exports;
module.exports.runNegative = null;

// 自执行入口：与仓内其它专锁同规格（node tests/rx-trend-v2620.js 可直接跑）。
if (require.main === module) {
  let P = 0, F = 0;
  const A = function (c, m) { if (c) { P += 1; console.log('  \u2713 ' + m); } else { F += 1; console.log('  \u2717 ' + m); } };
  try {
    module.exports(A);
  } catch (e) {
    F += 1;
    console.log('  \u2717 异常：' + (e && e.message));
    console.log(String((e && e.stack) || '').split('\n').slice(1, 6).join('\n'));
  }
  console.log('RX-TREND-V2620: ' + (F === 0 ? 'pass（' + P + ' 项）' : 'FAIL ' + F + ' / ' + (P + F)));
  process.exit(F === 0 ? 0 : 1);
}
