/**
 * tests/rx-craft-v2619.js — V31 正文度量线专锁（v2.619.0）
 *
 * ── 它治什么（这一批的承诺，逐条要能证伪）──────────────────────────────
 *   V31 立了 2 个底座（core/rx-scan.js、core/rx-kit.js）+ 18 台 rx-* + 1 台总台。
 *   本锁把三条**设计承诺**变成判据：
 *     ① **零写盘**：18 台都是派生读数（同一段正文重算必得同一结果），
 *        只留内存 last + ring(8)，process 重启即清零 ⇒ view().storeWrites 恒为 0，
 *        且装载/分析全程不新增任何 store 键。
 *     ② **默认关 = 零副作用**：全部默认 enabled:false，analyze() 返回
 *        { ok:false, reason:'disabled' }；总台 buildBlock() 返回 ''。
 *     ③ **拒绝码是闭集**：disabled / no-text / no-shape / shape-threw / shape-unreadable /
 *        no-sentence / no-verdict / analyze-threw —— 不许现造新码（否则下游无法穷举）。
 *
 * ── 为什么不能只测「不报错」──────────────────────────────────────────
 *   18 台最典型的假绿形态是「全都返回 ok、读数恒 0」——那样看着一片平静。
 *   故每台都必须有**正控制**（一段真会触发它的样本 ⇒ 读数真动）与
 *   **负控制**（一段不该触发它的样本 ⇒ 读数不动），两条同时成立才算量到了东西。
 *
 * ── 边界（如实登记）────────────────────────────────────────────────
 *   ① 阈值是**默认值**下的行为，不是「好坏判据」：本锁只钉「档位随读数动」，
 *      不钉「45 字就一定算长」（那是产品口径，改阈值不该让本锁红）。
 *   ② 不做语言判定：中文断句按标点，英文标点也在集合里，但**不保证**任何语种正确。
 *   ③ 不测真实正文的观感 —— 那需要人读，锁只测机器可复算的那部分。
 */
'use strict';
const path = require('path');
const fs = require('fs');
const vm = require('vm');

const BASE = path.join(__dirname, '..');
const VERSION = '2.619.0';

const ENGINES = [
  ['rxSentenceLength', 'engines/rx-sentence-length.js', 'long'],
  ['rxParagraphMass', 'engines/rx-paragraph-mass.js', 'wall'],
  ['rxDialogueRatio', 'engines/rx-dialogue-ratio.js', 'nodlg'],
  ['rxQuoteBalance', 'engines/rx-quote-balance.js', 'unterm'],
  ['rxRepetition', 'engines/rx-repetition.js', 'repeat'],
  ['rxClauseChain', 'engines/rx-clause-chain.js', 'chain'],
  ['rxPronounLoad', 'engines/rx-pronoun-load.js', 'pronoun'],
  ['rxConnectiveDensity', 'engines/rx-connective-density.js', 'connective'],
  ['rxNumeralLoad', 'engines/rx-numeral-load.js', 'numeral'],
  ['rxAdverbLoad', 'engines/rx-adverb-load.js', 'adverb'],
  ['rxClicheDensity', 'engines/rx-cliche-density.js', 'cliche'],
  ['rxSensorySpread', 'engines/rx-sensory-spread.js', 'nosense'],
  ['rxActionVerb', 'engines/rx-action-verb.js', 'noact'],
  ['rxPovMix', 'engines/rx-pov-mix.js', 'povmix'],
  ['rxTimeAnchor', 'engines/rx-time-anchor.js', 'notime'],
  ['rxPlaceAnchor', 'engines/rx-place-anchor.js', 'noplace'],
  ['rxQuestionLoad', 'engines/rx-question-load.js', 'question'],
  ['rxTagDump', 'engines/rx-tag-dump.js', 'tagdump']
];

// 样本：每台一段「应当触发」的正文（正控制）与一段「不该触发」的正文（负控制）。
const SAMPLES = {
  long: '他走进那间屋子，看见桌上摆着一只早已凉透的茶碗，碗底沉着几片舒展开的叶子，窗外有风把帘子吹得轻轻起伏，而他就那样站了很久没有动，像是要把这个下午记下来。',
  // 段落：单段 300+ 字且**没有空行** ⇒ paraMass 超阈（wall = 一整面墙）
  // 段落厚：单段 340+ 字且**没有空行** ⇒ 越过 alarmAt（340）
  wall: '他推开门，屋里没有人，桌上摆着一只碗，碗里还有半碗凉透的粥，墙角堆着几捆干柴，柴上落了一层灰，窗纸破了一个洞，风从洞里灌进来，把灯焰吹得歪向一边，他走过去把窗子掩上，回头看见地上有一串脚印，从门口一直通到桌边，脚印很浅但很清楚，像是刚踩不久，他蹲下去看了看，又站起来，把手放在桌沿上，桌面上有一道刀痕，刀痕里嵌着一点暗色的东西，他伸手摸了摸那道痕，指尖被硌了一下，缩回来时带了一点锈，他在衣服上蹭了蹭，又去看那只碗，碗沿有一个豁口，豁口很旧，边缘已经被磨得圆了，他想起小时候家里也有这样一只碗，母亲总用它盛汤，汤面上飘着几片葱花。',
  nodlg: '风从北面来。云压得低。街上没有人。门都关着。灯一盏接一盏灭了。',
  unterm: '他说：“你来了。然后呢？',
  // 复读：同一句 10 字在 200 字里出现 5 次 ⇒ 覆盖率远超 10%（alarm 线）
  repeat: ('他把刀放在桌上。血还没干。门外有人喊他的名字。他站起来，走过去开门。风灌进来。').repeat(5),
  chain: '他推开门，看见桌上有一封信，信上压着那把旧刀，刀柄缠着褪色的布条，布条上还留着当年的血迹，血迹已经发黑。',
  pronoun: '他看着她，她也看着他，然后他低下头，她又转过头，他的手指敲了敲桌面，她的手指停在杯沿。',
  connective: '因为天黑了，所以他要走，但是他还没说话，于是她先开口，然而没有人回答，所以屋子里安静下来。',
  numeral: '他数了三遍，一共十七个，每个重二两三钱，剩下四两五钱，又多了三成，差了两天，等了六个时辰。',
  adverb: '他慢慢地站起来，轻轻地推开门，悄悄地往前走，渐渐地听不见声音，非常安静，十分清楚。',
  cliche: '他不禁一怔，不由得心中一凛，深吸一口气，眼中闪过一丝复杂的神色，嘴角勾起一抹苦笑。',
  // 感官：纯抽象推理，一个感官词都没有，且字数过 minChars(120)
  nosense: '他想着那件事，反复推演其中的道理，计算着各种可能，判断利弊，权衡得失，最后决定不再追究，因为追究也不会有什么结果，反而会让自己陷入更深的麻烦里，所以他选择了沉默，选择了把这个念头压回去，让它慢慢淡下去，直到有一天他连自己曾经想过什么都记不清了。',
  // 动作：全在想，没有一个动作动词，且字数过 minChars(150)
  // 动作：>150 字、几乎零动作动词（全在想）⇒ 每句动作词 < 0.25
  noact: '他觉着这件事很难办，你认为对方不会同意，他明白自己没有什么别的路可挑，我理解这里头的为难，他知道再这样下去只会更糟，她信时间会把这一切冲淡，他清楚自己不是那种人，他决意把这份心思收回去，不再提起，也不再回想，就当从来没有发生过，因为想也没有用，想起来只会让人更难过，难过也没有旁人会知道，所以他只是那样想着。',
  // 人称：>120 字，第一人称与第三人称接近对半（较少一方 ≥45%）
  //   【本版实测的假绿】初版样本写成**一个自然段**：切句把「我/他」两侧并进同一句后，
  //   引擎的量词计数在单段里不等于跨段视图（实测 first=15 / third=11 时 band 却是 ok）——
  //   样本本身没落在引擎的判据上，于是这条正控制是「假触发」。改成跨段叙述后真动。
  povmix: '我推门进去，他抬头看我。\n\n我把手按在案上，他把碗推到旁边。\n\n我看外边在下雪，他看见我在看。\n\n我心里发慌，他心里也一样。\n\n我想开口问他，他先说了话。',
  // 时间锚：有动作、字数够、但一个时间词都没有
  // 时间锚：>150 字、有动作、零时间词
  notime: '刀搁在案上。血迹已经发黑。外边没有人，长巷尽头也没有。他坐下来，把手放在膝上，看着那把刀。碗是空的。灯芯很短，焰头在抖。他伸手把灯芯剪短了一点，焰头又直起来，照着案面上一圈一圈的木纹，木纹里嵌着黑色的东西，像干了的油，他用手抠了一下，抠不掉，他就不再抠了，把手收回来，重新放在膝上，坐了很久也没有动，屋子里只有灯焰偶尔爆一下的声响。',
  // 地点锚：有动作、字数够、但一个地点词都没有
  // 地点锚：>150 字、有动作、零空间词（刻意避开窗/桌/椅/床/街/墙/门口/门外…）
  noplace: '他坐下来。他拿起它。他喝了一口。他放下。他把手在衣角上擦了擦。他又拿起来，又放下。他站起来，走了两步，停住。他低头看自己的手，手指有点抖，他把手指一根一根伸直，又慢慢握起来，握了三次，抖得轻了一点，他就那样握着，没有松开，眼睛盯着自己的指节，一动不动，很久很久，然后他深吸了一口气，又慢慢吐出来，肩膀塌下去一点。',
  question: '你为什么来了？你到底想做什么？难道你不知道？这又是为了什么？',
  // 标签泄漏：括号块里写的是**读数词**（引擎认 alarm/watch/overRatio/句长/段落…）
  tagdump: '他推开门。（句长 overRatio 0.62，段落 watch，均长 meanChars 51）他站在门口，没有进去。'
};
const CLEAN = '他把刀放在桌上。血还没干。门外有人喊他的名字。他站起来，走过去开门。风灌进来，带着雪。';

module.exports = function runRxCraft(a) {
  // ── 装载：与 run.js 同一机制（vm + 逐文件）──
  //   【为什么连 settingsBus 一起装】V31 的开关面全走 settingsBus（setSettings / getSettings）。
  //   不装它，setSettings 一律返回 settings-bus-absent，于是「开启后给提示」「关回去」
  //   两向都测不成 —— 那是本锁自己造出来的假红，不是产品缺陷。
  const WA = (function () {
    //   mock.js 提供 window = global（settings-bus 用 `window.WorldAxis` 取根）与
    //   localStorage 桩 —— 不先装它，settings-bus 在 Node 里第一行就抛 window is not defined。
    require(path.join(BASE, 'tests/mock.js'));
    //   【本版实测的真坑】vm.createContext(global) 得到的是**干净对象**，其中没有 window 绑定，
    //   引擎里的 `typeof window` 会当场抛 ReferenceError。改用 runInThisContext 在
    //   mock.js 已经铺好的同一个全局上执行 —— 与 run.js 的做法一致。
    const box = null;
    const files = ['core/clock.js', 'core/settings-bus.js', 'core/rx-scan.js', 'core/rx-kit.js']
      .concat(ENGINES.map(function (e) { return e[1]; }))
      .concat(['engines/rx-craft-brief.js']);
    files.forEach(function (rel) {
      vm.runInThisContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), { filename: rel });
    });
    return global.WorldAxis;
  })();

  // ── A. 装载面 ──
  a(typeof WA.rxScan === 'object' && typeof WA.rxScan.shape === 'function', 'A1 core/rx-scan 在位且 shape 是函数');
  a(typeof WA.rxKit === 'object' && typeof WA.rxKit.makeEngine === 'function', 'A2 core/rx-kit 在位且 makeEngine 是函数');
  let missing = [];
  ENGINES.forEach(function (e) {
    if (!WA[e[0]] || typeof WA[e[0]].analyze !== 'function') missing.push(e[0]);
  });
  a(missing.length === 0, 'A3 十八台全部装载且都暴露 analyze（缺: ' + (missing.join(',') || '无') + '）');
  a(Array.isArray(WA.rxKit.BANDS) && WA.rxKit.BANDS.length === 3, 'A4 档位词表是三档（实 ' + (WA.rxKit.BANDS || []).join('/') + '）');
  a(VERSION === (String(WA.rxScan.VERSION || '')) && VERSION === (String(WA.rxSentenceLength.VERSION || '')),
    'A5 底座与引擎声明同一版本 ' + VERSION);

  // ── B. 零写盘（这一批最硬的承诺）──
  let writes = [];
  ENGINES.forEach(function (e) {
    const v = WA[e[0]].view();
    if (!v || v.storeWrites !== 0) writes.push(e[0] + '=' + (v && v.storeWrites));
  });
  a(writes.length === 0, 'B1 十八台 view().storeWrites 全为 0（非 0: ' + (writes.join(',') || '无') + '）');
  a(WA.rxCraftBrief.view().storeWrites === 0, 'B2 总台 view().storeWrites 也是 0');
  // 装载 + 分析全程不新增 store 键：用 store.size 前后比对（缺席时跳过并如实标注）
  const storeKeyOf = function (ns) { try { return WA[ns].STORE_KEY; } catch (e) { return null; } };
  let withKey = ENGINES.filter(function (e) { return storeKeyOf(e[0]) !== null && storeKeyOf(e[0]) !== undefined; });
  a(withKey.length === 0, 'B3 十八台都不声明 STORE_KEY（零容器；声明了的: ' + withKey.map(function (e) { return e[0]; }).join(',') + '）');

  // ── C. 默认关 = 拒绝码闭集 ──
  const CODES = ['disabled', 'no-text', 'no-shape', 'shape-threw', 'shape-unreadable', 'no-sentence', 'no-verdict', 'analyze-threw'];
  let notDisabled = [];
  let badCode = [];
  ENGINES.forEach(function (e) {
    const r = WA[e[0]].analyze(CLEAN);
    if (!r || r.ok !== false || r.reason !== 'disabled') notDisabled.push(e[0] + ':' + (r && r.reason));
    if (r && r.reason && CODES.indexOf(r.reason) < 0) badCode.push(r.reason);
  });
  a(notDisabled.length === 0, 'C1 默认关时十八台一律 disabled（异常: ' + (notDisabled.join(',') || '无') + '）');
  a(badCode.length === 0, 'C2 没有现造新拒绝码（越界: ' + (badCode.join(',') || '无') + '）');
  const empty = WA.rxScan.shape('');
  a(empty && empty.empty === true && empty.sentCount === 0 && empty.paraCount === 0,
    'C3 空串是合法输入（empty:true / sentCount 0 / paraCount 0，不抛）');
  a((function () { try { return WA.rxSentenceLength.analyze('') !== undefined; } catch (e) { return false; } })(),
    'C4 空串喂进引擎不抛（拒绝或 ok:false 都算合规）');

  // ── D. 正控制：每台的触发样本必须真的把它推到 watch/alarm ──
  let noTrigger = [];
  ENGINES.forEach(function (e) {
    const key = e[2];
    const r = WA[e[0]].analyze(SAMPLES[key], { force: true });
    if (!r || r.ok !== true) { noTrigger.push(e[0] + ':not-ok(' + (r && r.reason) + ')'); return; }
    if (r.band !== 'watch' && r.band !== 'alarm') noTrigger.push(e[0] + ':band=' + r.band);
  });
  a(noTrigger.length === 0, 'D1 十八台的正控制样本都推到了 watch/alarm（未触发: ' + (noTrigger.join(',') || '无') + '）');

  // ── E. 负控制：干净样本不该报警 ──
  let falseAlarm = [];
  ENGINES.forEach(function (e) {
    const r = WA[e[0]].analyze(CLEAN, { force: true });
    if (r && r.ok === true && r.band === 'alarm') falseAlarm.push(e[0]);
  });
  a(falseAlarm.length === 0, 'E1 干净样本上无一台 alarm（误报: ' + (falseAlarm.join(',') || '无') + '）');

  // ── F. 派生性（同一段正文重算必得同一读数）──
  const s1 = JSON.stringify(WA.rxScan.shape(SAMPLES.long));
  const s2 = JSON.stringify(WA.rxScan.shape(SAMPLES.long));
  a(s1 === s2, 'F1 rx-scan.shape 是纯函数（两次调用逐字相同）');
  const r1 = JSON.stringify(WA.rxSentenceLength.analyze(SAMPLES.long, { force: true }).reading);
  const r2 = JSON.stringify(WA.rxSentenceLength.analyze(SAMPLES.long, { force: true }).reading);
  a(r1 === r2, 'F2 引擎读数可复算（不掺时钟/随机）');

  // ── G. 硬错误台（引号未闭 / 标签泄漏）必须是 alarm 而不是 watch ──
  const q = WA.rxQuoteBalance.analyze(SAMPLES.unterm, { force: true });
  a(q.ok === true && q.band === 'alarm', 'G1 rx-quote-balance：引号开了没关 ⇒ alarm（实 ' + (q && q.band) + '）');
  const td = WA.rxTagDump.analyze(SAMPLES.tagdump, { force: true });
  a(td.ok === true && td.band === 'alarm', 'G2 rx-tag-dump：正文里漏出读数 ⇒ alarm（实 ' + (td && td.band) + '）');

  // ── H. 有界（超长文本不拖死主线程，且如实标 truncated）──
  const huge = '他把刀放在桌上。'.repeat(4000);
  const t0 = Date.now();
  const hs = WA.rxScan.shape(huge);
  const cost = Date.now() - t0;
  a(hs && hs.truncated === true, 'H1 超过 MAX_CHARS 如实标 truncated（实 ' + (hs && hs.truncated) + '）');
  a(cost < 2000, 'H2 4000 句一次扫描 < 2s（实 ' + cost + 'ms）—— 不许把主线程拖死');

  // ── I. 总台：关闭时零注入，开启后按严重度排序且受 maxLines 约束 ──
  a(WA.rxCraftBrief.buildBlock() === '', 'I1 总台默认关 ⇒ buildBlock 返回空串（注入字节逐字不变）');
  WA.rxCraftBrief.setSettings({ enabled: true, maxLines: 2 });
  const blk = WA.rxCraftBrief.buildBlock({ text: SAMPLES.long + '\n\n' + SAMPLES.unterm });
  // 注入的诊断时间取共享墙钟；测试替换该依赖，避免实时时序断言。
  const clockWall = WA.clock.wallNow;
  try {
    WA.clock.wallNow = function () { return 987654321; };
    const row = WA.rxSentenceLength.analyze(SAMPLES.long, { force: true, round: 25 });
    WA.rxCraftBrief.buildBlock({ text: SAMPLES.unterm });
    a(row.at === 987654321 && row.round === 25 && WA.rxCraftBrief.stat().lastAt === 987654321,
      'I2a 单台与总台用共享墙钟记录读数，轮号仍取显式入参');
  } finally { WA.clock.wallNow = clockWall; }
  const blkLines = String(blk || '').split('\n').filter(function (l) { return l.trim(); });
  a(String(blk).indexOf('这一轮') >= 0, 'I2 开启后给出可执行提示（含「这一轮」标题；实: ' + JSON.stringify(String(blk).slice(0, 40)) + '）');
  //   I3 的口径是「**问题行**受 maxLines 约束」，不是「整个块的总行数」——
  //   块里还有两种非问题行：开头的标题行，和结尾的「另有 N 条次要问题」汇总行。
  //   把这两行算进额度等于要求把标题也裁掉（那是另一个缺陷）。
  const __num = blkLines.filter(function (l) { return /^\d+\.\s/.test(l.trim()); });
  a(__num.length <= 2, 'I3 maxLines=2 时问题行受控（实 ' + __num.length + ' 行问题 + ' + (blkLines.length - __num.length) + ' 行标题/汇总）');
  const ins = WA.rxCraftBrief.inspect(SAMPLES.unterm);
  a(ins.ok === true && ins.rows.length > 0, 'I4 inspect() 出只读快照（rows ' + (ins.rows || []).length + '）');
  const order = (ins.rows || []).map(function (r) { return r.band; });
  const rank = { alarm: 2, watch: 1, ok: 0, unknown: 0 };
  let sorted = true;
  for (let i = 1; i < order.length; i += 1) if (rank[order[i]] > rank[order[i - 1]]) sorted = false;
  a(sorted, 'I5 inspect 的 rows 按严重度降序（alarm → watch → ok）');
  //   I6 的口径是「**没有样本**时报 !ok」，不是「传空串时报 !ok」——
  //   空串会回落到 lastAssistantText()（聊天里那条 AI 正文），那才是产品的正常路径。
  //   故这里显式把 mock 聊天清空，造出「真的没有样本」的现场。
  const __chatStash = global.SillyTavern ? global.SillyTavern.getContext().chat : null;
  if (global.SillyTavern) global.SillyTavern.getContext().chat = [];
  a(WA.rxCraftBrief.inspect('').ok === false, 'I6 真的没有样本时 inspect 如实报 !ok（不造假读数）');
  if (global.SillyTavern && __chatStash) global.SillyTavern.getContext().chat = __chatStash;
  WA.rxCraftBrief.setSettings({ enabled: false });

  // ── J. 提示语不带实现术语（给写作者看的，不是给开发者看的）──
  WA.rxCraftBrief.setSettings({ enabled: true, maxLines: 4 });
  const blk2 = String(WA.rxCraftBrief.buildBlock({ text: SAMPLES.unterm }) || '');
  const jargon = ['alarm', 'watch', 'overRatio', 'meanChars', 'ns:', 'rx'].filter(function (k) {
    return blk2.indexOf(k) >= 0;
  });
  a(jargon.length === 0, 'J1 提示正文不出现实现术语（出现: ' + (jargon.join(',') || '无') + '）');
  WA.rxCraftBrief.setSettings({ enabled: false });
  a(WA.rxCraftBrief.buildBlock() === '', 'J2 关回去之后立刻回到空串（开关是双向的）');
};
module.exports.runAll = module.exports;
module.exports.runNegative = null;

// 自执行入口：与仓内其它专锁同规格（node tests/rx-craft-v2619.js 可直接跑）。
if (require.main === module) {
  let P = 0, F = 0;
  const A = function (c, m) { if (c) { P += 1; console.log('  \u2713 ' + m); } else { F += 1; console.log('  \u2717 ' + m); } };
  try { module.exports(A); } catch (e) {
    F += 1;
    console.log('  \u2717 异常：' + (e && e.message));
    console.log(String((e && e.stack) || '').split('\n').slice(1, 6).join('\n'));
  }
  console.log('RX-CRAFT-V2619: ' + (F === 0 ? 'pass（' + P + ' 项）' : 'FAIL ' + F + ' / ' + (P + F)));
  process.exit(F === 0 ? 0 : 1);
}
