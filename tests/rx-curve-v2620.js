/**
 * tests/rx-curve-v2620.js — V32 叙事曲线 12 台专锁（v2.620.0）
 *
 * ── 它治什么 ──
 *   V32 第二批 12 台量的不是「这一段正文」，而是「几回合下来叙事有没有变化」：
 *   张力停没停、钩子是否只剩一种、节拍稀不稀、场景切得糙不糙、伏笔/承诺欠不欠。
 *
 * ── 为什么每台都要正控制 ──
 *   这类台最典型的假绿是「恒报 ok、读数恒 0」：看着一片平静。
 *   所以每台都配一段真会触发它的样本，实测 band 必须离开 ok；再配干净短样本，实测不得误报。
 *
 * ── 边界 ──
 *   ① 只钉「档位随读数动」，不钉阈值好坏；② 不测跨会话（ring 重启清零是刻意）；
 *   ③ 跨回合三台（张力/钩子/文风）按调用序列喂，不伪造 ring。
 */
'use strict';
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const VERSION = '2.620.0';
const ENGINES = [
  ['rxTensionCurve', 'engines/rx-tension-curve.js', 'tension'],
  ['rxHookLoad', 'engines/rx-hook-load.js', 'hook'],
  ['rxChapterBeat', 'engines/rx-chapter-beat.js', 'beat'],
  ['rxBeatDensity', 'engines/rx-beat-density.js', 'beatd'],
  ['rxSceneCut', 'engines/rx-scene-cut.js', 'cut'],
  ['rxTransitionQuality', 'engines/rx-transition-quality.js', 'trans'],
  ['rxEmotionArc', 'engines/rx-emotion-arc.js', 'emo'],
  ['rxSetupPayoff', 'engines/rx-setup-payoff.js', 'setup'],
  ['rxForeshadowDebt', 'engines/rx-foreshadow-debt.js', 'fore'],
  ['rxPromiseLedger', 'engines/rx-promise-ledger.js', 'prom'],
  ['rxProseVoice', 'engines/rx-prose-voice.js', 'voice'],
  ['rxParagraphFlow', 'engines/rx-paragraph-flow.js', 'flow'],
  ['rxStakesLedger', 'engines/rx-stakes-ledger.js', 'stakes']
];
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
const PRE5 = [
  'engines/rx-de-run.js', 'engines/rx-dialogue-tag.js', 'engines/rx-image-repeat.js',
  'engines/rx-translationese.js', 'engines/rx-info-density.js'
];

const TENSION = '夜里下起雨来，他站在檐下看着院中的水洼一个一个连成片。远处有人在敲门，敲了三下又停了。他数着自己的呼吸，等到第十次的时候门又响了。这次他没动，只是把手里的灯往前递了递，光落在门槛上，裂纹像一条干涸的河。院墙外面有脚步走远，泥地里留下两行浅浅的印子，雨很快就把它填平了。他关上门，把灯放回原处，听见屋梁上有细小的响动。桌上的茶早凉了，他没有喝。他把灯芯挑长一点，火苗立起来，墙上的影子跟着退开。外面有狗叫了两声，又安静下去，像是什么事也没有发生过。';
const SAMPLES = {
  tension: TENSION,
  hook: '他说完就转过身去，把背对着门。屋里的灯芯烧得很短，光只照到桌角。她坐在那里没有动，手按在膝上，指节发白。窗外的雨声一阵紧一阵松。他在门口站了有一会儿，雨水顺着屋檐往下流，在地上砸出一排小坑。她一直没抬头，只是把手里的东西翻来覆去地看。过了很久，他才低声问了一句：“你真的想好了吗？”',
  beat: '他推开那扇木门。门轴在夜里响了一声。屋子里比外面还要暗。他在门槛上站住了。桌上放着一盏没点的灯。灯芯烧得只剩很短的一截。墙角靠着一把刀。刀鞘是深黑色的牛皮。他慢慢走过去。他的手停在半空。窗外忽然起了风。风把桌上的纸吹得翻动。纸上写着几行字。他一个也不认得。他把纸翻到背面。背面完全是空的。他把纸重新放下。他拉过椅子坐下。椅子很旧而且矮。一条椅子腿短了一截。他用脚尖垫住了它。他抬起头。房梁低得几乎碰到额。梁上垂着一根绳子。绳子看上去是新的。他盯着看了很久。他站了起来。他把那根绳子解下来。他把绳子折好放进怀里。他把绳子在手里绕了两圈，又松开。他听见远处有钟声，很远很闷。他站着没动，在心里数着那钟声，一下，两下，三下。',
  beatd: '他在院子里走了一圈，看见天还没亮。'.repeat(250),
  cut: ['门外忽然传来一阵脚步，他没有回头，只是把手里的刀握紧了。夜里很冷，风从门缝里一直往里钻，吹得灯焰歪向一边，又立起来。',
    '街上已经没有人了，只剩一盏灯笼还挂在铺子门口，光晕落在湿石板上晃晃悠悠的，照出一小片昏黄，远处有猫叫。',
    '屋里堆着旧家具，蒙着布，布上落了很厚一层灰，他每走一步都在地上留下一个印子，很快又被浮灰盖住，空气里有股霉味。',
    '院中的水缸满了，水面漂着一层落叶，他蹲下去看自己的影子，影子被风一吹就散成几块，水面又慢慢平下来。'].join('\n\n'),
  trans: ['第二天早上，院子里的水已经退了，他看到门槛上有一道新的裂痕，裂痕里还夹着一片湿叶子，墙角也塌了一小块，雨气还没散。',
    '次日午后，有人送来一封信，信封上没有署名，只盖了一个模糊的印，墨迹被雨气洇开了一些，看不清是谁。',
    '三天后，镇上的集市重新开了，卖鱼的老头换了个年轻的，价钱也涨了两文，没有人说什么，生意照旧冷清。',
    '转眼，城外的驿道上，一队人马正朝这个方向赶来，马蹄踏在泥里，声音很闷，听得人心慌。'].join('\n\n'),
  emo: ('他笑了。心里很暖。他安心地坐下。屋里很柔和。他松了口气。').repeat(8),
  setup: '他摸出「铜牌」，又想起「老周」，桌上还有「旧信」、「半张地图」、「一枚钥匙」和「那只木匣」。'.repeat(1) + '这些东西他一件也没再碰过，只是坐着看窗外的天一点一点亮起来，院子里有鸡在叫，厨房的灶是冷的，昨夜的雨还挂在瓦片上，一滴一滴往下掉。他把这几样东西一样一样摆开，看了很久，又一样一样收回去。灶上烧了水，他倒了一碗，没有喝。窗外的鸡叫了三遍。他把碗放下，走到门口，又回来。门外的路是湿的。远处有人挑着担子走过。他没有出去。天已经全亮了，他这才把东西收进怀里。他把门开了一条缝，外面的风灌进来，带着湿土的气味。他站着没动。',
  fore: '殊不知这一去。殊不知那一别。' + '他把门关上的时候，谁也没有说话，风把院里的树叶吹得沙沙作响，天边的云压得很低，像是要下一场很大的雨。他把门闩插好，又检查了一遍窗子，确认都关严了才转身。屋里只剩一盏灯，光很小。他坐在灯下，把白天的事从头想了一遍。想不出什么头绪。外面的风小了些。他打了个哈欠。还是没睡。他站起来。',
  prom: '我会回来的。我会带上她。' + '他说这话的时候看着地上，声音不大，却一字一字都很清楚，屋里的灯摇了一下，墙上的影子也跟着晃了晃。他把这句话又说了一遍，像是在对自己确认。窗外天黑透了。他站起来，把外衣披上。门口的灯还亮着。他走出去，又回头看了一眼。屋里没有人应声。他把门轻轻带上。脚步声在巷子里传开。越来越远。最后听不见了。',
  voiceA: '他推开门走进去。'.repeat(20),
  voiceB: '他推开门走进去，看见屋子里的一切都还是昨天离开时的样子，桌上的茶已经凉透了，窗纸破了一个小洞，风从那里钻进来。'.repeat(3),
  stakes: '他坐在窗边看院子。院里有棵树，叶子黄了一半。风过来的时候，几片叶子落在地上，打着旋。他端起茶碗，茶不烫了。他喝了一口，放下。屋顶上传来鸟叫，他抬头看了看，什么也没有看见。院墙外有脚步声经过，越来越远。他把窗户推开一点，凉气进来，他才觉得屋里有些闷。天色慢慢暗下来，远处有人家在做饭，烟从瓦上飘过去。他站起来，把灯点上。灯芯有些短，火苗很小，他把灯罩扣好。他坐了又站，站了又坐，心里一直想着白天那件事，越想越不明白，天就快亮了。',
  flow: ['刀在桌上摆着，血已经干了，他盯着看了很久，没有伸手去拿，也没有说话，屋里静得能听见自己的呼吸。',
    '雨还在下，屋檐下的水线一直没断，很快就汇成了一个小坑，坑里的水映着灰白的天，风一吹就皱起来。',
    '灯芯又短了一截，光暗下去，他把油添上，火焰才慢慢长回来，把墙上的影子重新推开，推到墙角里。',
    '手心里全是汗，他握住又松开，最后把刀收进了袖子里，起身往门口走，脚步很轻，像怕惊动什么。',
    '门外传来一阵风，把门槛上的灰吹起来，他眯了一下眼。'].join('\n\n')
};
const CLEAN = '他把刀放在桌上。血还没干。门外有人喊他。';
const LABELS = 'ui/pages/overview-world-pulse.js';

module.exports = function runRxCurve(a) {
  const WA = (function () {
    require(path.join(BASE, 'tests/mock.js'));
    const files = ['core/clock.js', 'core/settings-bus.js', 'core/rx-scan.js', 'core/rx-kit.js', 'core/rx-trend.js']
      .concat(V31_ENGINES).concat(PRE5)
      .concat(ENGINES.map(function (e) { return e[1]; }))
      .concat(['engines/rx-craft-brief.js']);
    files.forEach(function (rel) { vm.runInThisContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), { filename: rel }); });
    return global.WorldAxis;
  })();
  let missing = [];
  ENGINES.forEach(function (e) { if (!WA[e[0]] || typeof WA[e[0]].analyze !== 'function') missing.push(e[0]); });
  a(missing.length === 0, 'A1 13 台全部装载且暴露 analyze（缺: ' + (missing.join(',') || '无') + '）');
  a(WA.rxCraftBrief.UNITS.length === 36, 'A2 总台 UNITS = 36（V31 18 + V32 5 + 12 + 利害 1；实 ' + WA.rxCraftBrief.UNITS.length + '）');
  let notIn = ENGINES.filter(function (e) { return WA.rxCraftBrief.UNITS.indexOf(e[0]) < 0; }).map(function (e) { return e[0]; });
  a(notIn.length === 0, 'A3 13 台都进总台显式 UNITS（未进: ' + (notIn.join(',') || '无') + '）');
  let verBad = ENGINES.filter(function (e) { return WA[e[0]].VERSION !== VERSION; }).map(function (e) { return e[0]; });
  a(verBad.length === 0, 'A4 13 台声明同一版本 ' + VERSION + '（实 ' + (verBad.join(',') || '一致') + '）');
  let on = ENGINES.filter(function (e) { return WA[e[0]].view().enabled !== false; }).map(function (e) { return e[0]; });
  a(on.length === 0, 'B1 13 台默认全关（开着: ' + (on.join(',') || '无') + '）');
  let wr = ENGINES.filter(function (e) { return WA[e[0]].view().storeWrites !== 0; }).map(function (e) { return e[0]; });
  a(wr.length === 0, 'B2 13 台零写盘');
  const TRIG = {
    tension: function (x) { x.reset(); let r = null; for (let i = 0; i < 3; i += 1) r = x.analyze(SAMPLES.tension, { force: true }); return r; },
    hook: function (x) { x.reset(); let r = null; for (let i = 0; i < 3; i += 1) r = x.analyze(SAMPLES.hook, { force: true }); return r; },
    voice: function (x) { x.reset(); x.analyze(SAMPLES.voiceA, { force: true }); return x.analyze(SAMPLES.voiceB, { force: true }); }
  };
  let bad = [];
  ENGINES.forEach(function (e) {
    const x = WA[e[0]];
    let r = null;
    try { r = TRIG[e[2]] ? TRIG[e[2]](x) : x.analyze(SAMPLES[e[2]], { force: true }); } catch (err) { bad.push(e[0] + ' threw ' + err.message); return; }
    if (!r || r.ok !== true || r.band === 'ok') bad.push(e[0] + ' -> ' + (r ? (r.band || r.reason) : 'null'));
  });
  bad.forEach(function (b, i) { a(false, 'C1.' + (i + 1) + ' 正控制未触发 ' + b); });
  a(bad.length === 0, 'C1 13 台正控制全部离开 ok（实 ' + (bad.join(' | ') || '全部触发') + '）');
  let fp = [];
  ENGINES.forEach(function (e) { const x = WA[e[0]]; if (typeof x.reset === 'function') x.reset(); const r = x.analyze(CLEAN, { force: true }); if (r && r.ok === true && r.band !== 'ok') fp.push(e[0] + ' -> ' + r.band); });
  a(fp.length === 0, 'D1 干净短样本零误报（实 ' + (fp.join(',') || '无') + '）');
  let nt = [];
  ENGINES.forEach(function (e) { const r = WA[e[0]].analyze(' ', { force: true }); if (!r || r.ok !== false || r.reason !== 'no-text') nt.push(e[0] + ' -> ' + (r && r.reason)); });
  a(nt.length === 0, 'E1 空白正文一律 no-text（实 ' + (nt.join(',') || '无') + '）');
  a(JSON.stringify(WA.rxKit.BANDS) === JSON.stringify(['ok', 'watch', 'alarm']), 'F1 三档词表唯一 ok/watch/alarm');
  const src = fs.readFileSync(path.join(BASE, LABELS), 'utf8');
  let lmiss = ENGINES.filter(function (e) { return src.indexOf(e[0] + ': ') < 0; }).map(function (e) { return e[0]; });
  a(lmiss.length === 0, 'G1 13 台显示名都在 TREND_LABELS（缺: ' + (lmiss.join(',') || '无') + '）');
};

module.exports.runAll = module.exports;
module.exports.runNegative = null;

if (require.main === module) {
  let P = 0, F = 0;
  const A = function (c, m) { if (c) { P += 1; console.log('  \u2713 ' + m); } else { F += 1; console.log('  \u2717 ' + m); } };
  try {
    module.exports(A);
  } catch (e) {
    F += 1;
    console.log('  \u2717 异常：' + (e && e.message));
  }
  console.log('RX-CURVE-V2620: ' + (F === 0 ? 'pass（' + P + ' 项）' : 'FAIL ' + F + ' / ' + (P + F)));
  process.exit(F === 0 ? 0 : 1);
}
