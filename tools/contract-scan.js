// WorldAxis tools/contract-scan.js (v2.150.0) — 跨模块契约漂移静态扫描器（计划 RP5）
//
// 【它治的病】
//   `engines/contract-audit.js` 已有**运行时**对账面（把现场读数与声明枚举当场比），
//   但它是运行期才说话的：一条字段被两个模块用两套字面量写、一个枚举在三个模块里
//   写成三种词、一个拒收码在源码里写着却没有任何归属——这三件事在**回归之前**
//   全都是不可见的。RP5 要的正是这一层「静态预防」。
//
// 【三面，全部以现场读数为准】
//   ① codes   拒收码归属完备性：产品面里每个内联 `reason: 'x'` 必须落在
//             base（台账存量）∪ witnessed（见证表声明）∪ dead（死表）之一。
//             这不是「另写一份 reject-code-gate」——扫描面与归属真源全部**委托**
//             `tests/reject-code-gate.js` 与 `tests/reject-v2780.js`，
//             本文件只把「谁没归属」这一条静态答案交出来（回归期零装载即可得）。
//   ② enums   同名枚举跨模块值域：同名具名常量（全大写蛇形）在 ≥2 个模块里声明，
//             值集合不相等即报。**同名不同义是常态**（CHANNELS / KINDS / STAGES …），
//             故有一张必须逐条给理由的 EXEMPT 表；表里写了名字却已不再分歧
//             ⇒ 报 stale-exempt —— 名单会过期，过期名单比没有名单更坏。
//   ③ fields  跨模块字段写者聚类：同一 `d.<path>` 被 ≥2 个模块写时，若各自写的
//             **字符串字面量**两两不相交（谁都没写对方写的那个），即报。
//             只对「字面量」判：变量、表达式、模板串那三类写法代码不定，
//             不报也不伪归（与 reject-code-gate 的「拼接写法不报错也不伪归」同规）。
//
// 【边界（如实登记）】
//   · 静态解析，不做 AST：具名常量只认 `const NAME = [ 'a', 'b' ]` 一行内形态；
//     跨行数组、动态拼装、`Object.freeze([...])` 一律**认不出**，不报也不伪归。
//   · 只扫描产品面（与 reject-code-gate / export-contract 同源：排 tests/ 与 tools/）。
//   · 注释行一律不参与（解释病灶的文字不是病灶）—— 注释识别与 reject-code-gate 同宽。
//
// 用法：
//   node tools/contract-scan.js              打印三面读数与红项（红项时 exitCode=1）
//   node tools/contract-scan.js --json       输出结构化读数
//   node tools/contract-scan.js --self-test  两向自证（合成站点上必须报，原版上不得假报）
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');

// ── 单一真源委托 ─────────────────────────────────────────────────────────
/** 产品面（与 export-contract / reject-code-gate 同源，不另写遍历器）。 */
function productFiles(root) {
  return require(path.join(root || BASE, 'tests', 'product-files.js')).productFiles(root || BASE);
}
/** 去注释剥离（换行与长度守恒，故行号与原文可对照）。 */
function stripComments(src) {
  return require(path.join(BASE, 'tests', 'test-surface-gate.js')).stripComments(src);
}
/** 拒收码扫描面（去注释 + 产品面）真源。 */
function codeScan(opt) {
  return require(path.join(BASE, 'tests', 'reject-code-gate.js')).scan(opt);
}
/** 死表（已证不可达）真源。 */
function deadTable() {
  return require(path.join(BASE, 'tests', 'reject-v2780.js')).DEAD;
}
/** 台账 base 真源。 */
function ledgerBase(root) {
  const p = path.join(root || BASE, 'tests', 'reject-code-ledger.json');
  if (!fs.existsSync(p)) return [];
  return JSON.parse(fs.readFileSync(p, 'utf8')).base || [];
}

/** 见证表**静态声明面**：`want('code'` 字面量调用（注释里的 want 是文档，不是码）。 */
function witnessDeclared(root) {
  const p = path.join(root || BASE, 'tests', 'reject-v2780.js');
  if (!fs.existsSync(p)) return [];
  const src = stripComments(fs.readFileSync(p, 'utf8'));
  const out = [];
  // v2.381.0 口径修正：首字符类由 [a-zA-Z] 放宽到 [A-Za-z_]，与**拒收码扫描面**
  //   （reject-code-gate.js 的 CODE_RE 要求首字符 a-zA-Z）**刻意不同** —— 两处面的语义本就不同：
  //     · 扫描面问的是「产品源码里有没有这个内联拒收码」，拒收码首字符必是字母；
  //     · 本函数问的是「见证表声明了哪些码」，见证表里除拒收码外还有一类**正向见证标记**
  //       （EXP-7 的 __exp7-absent-check / __exp7-rain-check / __exp7-settle-check：
  //       「缺席者不能获奖」这类**验收通过**的判据，不是拒收）。
  //   旧正则用 [a-zA-Z] 把这类标记**静默漏掉**，于是同一个集合有了两份口径：
  //   runWitness 运行时 expect = 779，本函数静态 = 776，差 3；
  //   reject-lock-v2780 手写补登了那 3 个，contract-scan-v2150 的清单却没补 ——
  //   两处冻结清单因此分叉，B7b 与 [B] 各红一次。
  //   正确的修法是**让静态口径覆盖全表**，而不是在两处清单里各补一遍数字：
  //   判据强度不降 —— 反向仍由面外清单逐字比对咬住（多一个就红）。
  const re = /\bwant\(\s*'([A-Za-z_][A-Za-z0-9_-]*)'/g;
  let m;
  while ((m = re.exec(src)) !== null) out.push(m[1]);
  // v2.401.0（同族第十一次，**新一轮口径分叉**）：`want()` 的**间接传参**形态；
  //   病灶：`tests/reject-v2780.js` 的 action-desk 缺席见证段先建 21 行表
  //     const ABSENT = [ ['vitals', 'vitals-unavailable', 'vitals.register'], ... ];
  //   再在循环里 `want(code, '…')` —— 码是**变量**，不是字面量。上面那条正则只认
  //   `want('字面量'`，于是这 21 条在静态面**完全不可见**，而 `runWitness` 运行时
  //   `expect` 里它们**都在**（实测 inExpect=true / inScan=true）。
  //   后果与 v2.381.0 那次逐字同型：同一个集合两份口径，contract-scan 报
  //   `codes:*-unavailable` 无归属 21 条（contract-scan-v2150 红 8 条），
  //   而 reject-lock 因为用运行时 expect，看不出任何异常。
  //   为什么不能把 21 条塞进 base 收款（**已实测否掉**）：base 是「存量未分类」，
  //   把已见证的码写进 base 会被 reject-code-gate 的 baseStale 判成「台账比现实胖」
  //   （实 21），且三集恒等式当场差 21（779+52+939 ≠ 1749）—— 那是在给台账注水。
  //   正确修法：让静态面认得**表型**，与运行时口径同宽；判据强度不降
  //   （表里写错码名仍会被 reject-lock 的 w.unexpected / w.missing 咬住）。
  //   形态收得很窄：只认「三个字符串字面量的行，且第二列以 -unavailable 结尾」——
  //   这是 action-desk 缺席路由表的**唯一形态**，不做泛化的「任意数组第二列」。
  const rowRe = /\[\s*'[A-Za-z_][A-Za-z0-9_-]*'\s*,\s*'([A-Za-z_][A-Za-z0-9_-]*-unavailable)'\s*,/g;
  while ((m = rowRe.exec(src)) !== null) out.push(m[1]);
  // v2.616.0（同族第十二次，**静态面窄于运行时**——这次连清单都不是，是声明的别名形态）：
  //   `tests/reject-v2780.js` 的 v2.150.0 夹具段把 want+trip 合成一个**局部别名**：
  //     const check = (code, desc, fn) => { want(code, desc); trip(code, fn); };
  //   再用它声明 7 条（bad-people / invalid-zone / geography-locked / directions-locked /
  //   invalid-elapsed-time / not-on-agenda / same-visit）。运行时 `expect` 里 7 条**都在**，
  //   而静态面只认 `want(` 字面量 ⇒ 同一个见证表两份口径：contract-scan 报这 7 条「无归属」，
  //   reject-code-gate 反过来把它们判成「台账冗余」—— 两个门禁互相指着对方的方向红。
  //   为什么不能把这 7 条塞回 base：baseStale 会当场判「台账比现实胖」（它们确实已被见证），
  //   三集恒等式也跟着差 7。那不是修账，是给台账注水。
  //   正确修法与上两次（v2.381.0 首字符类、v2.401.0 的 ABSENT 表）同规格：**让静态面认得
  //   声明的形态**，判据强度不降 —— 反向仍由 reject-lock 的 w.unexpected / w.missing 咬住，
  //   声明里写错码名照样红。形态收得很窄：只认**语句开头**的 `check('code',`（前面不许是 `.`
  //   或标识符字符）—— `Pm.check('witness-…','read')` 那类是**产品 API 调用**，不是见证声明，
  //   放进来等于给「借产品调用冒充见证」开了后门。
  const ckRe = /(^|[^.\w])check\(\s*'([A-Za-z_][A-Za-z0-9_-]*)'/g;
  while ((m = ckRe.exec(src)) !== null) out.push(m[2]);
  return out.filter(function (v, i, a) { return a.indexOf(v) === i; });
}

/**
 * EXEMPT：同名枚举在不同模块里**合法地**指向不同值域的情形（逐条理由）。
 *   每一条都必须仍处于「有分歧」状态，否则报 stale-exempt（名单会过期）。
 */
const EXEMPT = {
  // v2.654.0（V40 收口）：三处同名不同域。**为什么登记而不是改名**：改名会连动三本冻结账本
  //   （死子面 / UI 绑定 / 死导出）与各引擎自己的版本锚点，而这三对常量本来就住各自的 ns、
  //   从不互相校验 —— 本表存在的意义就是「同名不同义必须逐条说清」，登记比改名更小、更可复算。
  //   代价如实记：TRICKS 两条族的词形相近，读源码的人可能以为是同一套（所以理由要写清）。
  TRICKS: '同名不同义的「改写手法表」：nostalgia-bias=怀旧改写（upgradeWord/dropSoften/appendRemark）、testimony-drift=证词漂移（dropAdverbial/dropHedge/namePronoun）',
  CODES: '同名不同义的「码表」：diplomacy=外交拒收码、thread-health=线账缺陷码（dup-line/no-ref/stage-out/cap-hit/source-absent）',
  OWNERS: '同名不同义的「归属表」：lingqi=灵气归属（mama/provider/unknown/user）、thread-deadline=五本线账键 + suspense',
  // v2.182.0（第二批 · O3/O4/O5）：本批三个新模块各带一对同名常量，与既有同级常量**合法地**
  //   指向不同值域 —— 逐条给理由（本表存在的意义就是「同名不同义必须逐条说清」）：
  //     · BANDS：perf-baseline=**性能档**（小局 / 代表性长局 / 容量边缘，判据是存档字节），
  //       contract-scan 前已在场的 spectrum 类同名值是**别的东西**；两者不会互查。
  //     · SOURCE_PROBES：五个新模块各有一张**源可用性探针表**（探的是「这个模块的读口在不在」），
  //       而 feature-detect 型同名常量探的是宿主能力 —— 同形不同义，不许互相校验。
  //   这两条是**新入表**（不是「过期豁免」）：名单里写了名字而现场已不再分歧，判据会报 stale-exempt。
  BANDS: '同名不同义的「档位表」：perf-baseline=性能档（小局/代表性长局/容量边缘，判据是存档字节）、perf-trace=预算档（short/medium/long/lowend）',
  SOURCE_PROBES: '同名不同义的「源探针表」：agenda/chronicle-view/capacity-audit/perf-baseline/world-health 各探各的读口在场性，探针集合互不相同且不该相同',
  ACTIVE: '同名不同义的「活跃态」：act=计划/进行、events=已认领/待办、foreshadow=发展中/待触发、opportunity=已延/开放、quota=生效/已过期',
  CHANNELS: '同名不同义的「通道表」：api-router=路由通道、perspective-lock=叙事通道、world=世界事件通道',
  FIELDS: '同名不同义的「字段清单」：audit-log=审计记录字段、wb-search=世界书检索字段',
  FORBIDDEN: '同名不同义的「禁表」：audit-log=禁止的改动动词、sandbox=禁止的宿主能力',
  KINDS: '同名不同义的「种类表」：act/events/inst/karma/lifeline/preset-world/rehearsal/tolerance 各说各的种类',
  LAYERS: '同名不同义的「层次表」：appearance=外观层、perf-trace=性能采集层、rumor=传播层',
  LEVELS: '同名不同义的「等级表」：intel=情报可信级、probe=探询强度、warrant=凭据分量',
  PHASES: '同名不同义的「阶段表」：phone-bridge=手机桥状态、rhythm-loop=呼吸节拍',
  REASONS: '同名不同义的「理由表」：chrono/inst/lonsha-reader 各报各的拒收理由',
  SCOPES: '同名不同义的「作用域表」：binding=绑定范围、checkpoints=存档范围、liaison=联络范围',
  STAGES: '同名不同义的「阶段表」：causal/era-cycle/liaison/opportunity 各推各的阶段',
  STATUS: '同名不同义的「状态表」：coop/foreshadow/mend 各说各的状态',
  STATES: '同名不同义的「状态集」：diplomacy=外交关系态（accord/alliance/cold/…）、interop=互操作就绪态（absent/incompatible/partial/ready/unknown）',
  STRATEGIES: '同名不同义的「合并策略表」：collab=冲突取值策略（保留甲/保留乙/后写胜）、ensemble=多路选优策略（混合/取首/投票）',
  TERMINAL: '同名不同义的「终态表」：act/causal/events/foreshadow+longline/inst/mend 各自的终态集合，互不通约',
  // v2.620.0（RLE-1 收口轮 · 补清存量「缺理由 1」）：
  //   rx-dialogue-tag 与 world-seed 各有一张 TAGS，**合法地**指向两个完全不同的概念：
  //     · rx-dialogue-tag 的 TAGS 是**说话动词标签表**（说道/问道/答道/喊道/…/轻声说）——
  //       它是叙事分析面的**词表**，用来判断一句对白尾巴上挂的是哪种说话方式；
  //     · world-seed 的 TAGS 是**题材标签表**（三国鼎立/都市商战/田园/门派/other）——
  //       它是世界设定面的**分类枚举**，并且是导出面成员（WS.TAGS）与种子的键名真源。
  //   一个是「这句话是怎么说的」，一个是「这个世界是哪一类」—— **同形不同义，不许互相校验**：
  //   若强行统一，就会出现「说话方式要跟题材分类用同一套词」这种荒谬错配。
  //   两者也不在同一个面上：前者只在 rx-dialogue-tag 内部当局部词表用（先在内核里找尾巴命中），
  //   后者要落盘进世界种子并被面板读。
  TAGS: '同名不同义的「标签表」：rx-dialogue-tag=TAGS 说话动词标签表（说道/问道/答道/喊道/低声说…，叙事分析用词表）、world-seed=TAGS 题材标签表（三国鼎立/都市商战/田园/门派/other，导出且为种子键名真源）',
  TIERS: '同名不同义的「档位表」：choices=难度档（易/中/难）、appearance=外观品级（A/B/C/S）',
  TYPES: '同名不同义的「类型表」：schema=数值模式类型（any/array/…）、bonds=羈绊类型（主权让渡/利益同盟/…）',
  // v2.183.0（第一批 · E1）：统一待办中心**归一化八个来源模块的 pending()**，其来源表按定义
  //   就是一张「模块名清单」（aftermath/commission/investigation/operations/storyChoice/coop/
  //   farfield/backstage）；而 opportunity 的同名常量是「机会从哪来」的六态语义集
  //   （causal/conflict/debt/intel/pressure/promise，导出、且是面板键名真源）。
  //   一个是「从哪个模块收」，一个是「机会的来源类型」—— 语义无关，键集**不该**相同，
  //   且 pending-center 的这张表是**模块内局部常量**（不入导出面），两者不会互查。
  SOURCES: '同名不同义的「来源表」：opportunity=机会来源六态（causal/conflict/debt/intel/pressure/promise，导出且为面板键名真源）、pending-center=统一待办中心的八个来源**模块名**（aftermath/commission/investigation/operations/storyChoice/coop/farfield/backstage，模块内局部常量、不导出）',
  // v2.188.0（第四批 · E7/E9 收口轮）：本批的 E9 引擎（engines/world-lab.js）带一张
  //   VERDICTS 常量，与 v2.129.0 的 engines/act.js 同名 —— **合法地**指向不同值域，逐条说清：
  //     · act.js 的 VERDICTS 是**「这个行动被准不准」的裁决集**（action/refuse/delay/status-quo），
  //       即「准做 / 拒做 / 推迟 / 维持现状」四态，判据是行动闸的放行结果；
  //     · dep-check.js 的 VERDICTS 是**「这份依赖能不能用」的体检结论集**
  //       （usable/degraded/unknown/blocked），判据是导入前的体检报告。
  //   一个是「动作的许可态」，一个是「依赖的可用态」—— **同形不同义，不许互相校验**：
  //   若强行统一，就会出现「依赖体检结论要跟行动裁决用同一套词」这种语义错配。
  VERDICTS: '同名不同义的「裁决集」：act=行动许可态（action/refuse/delay/status-quo）、dep-check=依赖体检结论（usable/degraded/unknown/blocked）',
  // v2.189.0（缝 A1/A2/A3 + B1/B2）：本批的 A3 引擎（engines/beat-ledger.js）带一张
  //   STATUSES 常量，与 v2.129.0 就在场的 engines/editor-faction.js 同名 —— 合法地指向不同值域，逐条说清：
  //     · beat-ledger 的 STATUSES 是**「拍的落库状态」**（pending / landed），
  //       即「待落库 / 已落库」两态，判据是拍账里那一行有没有真写进去；
  //     · editor-faction 的 STATUSES 是**「势力兴衰状态」**（鼎盛/稳固/倾轧/困顿/衰落/瓦解），判据是势力面板的人工设定。
  //   一个是「一条记录落没落地」，一个是「一个势力兴还是衰」—— **同形不同义，不许互相校验**：
  //   若强行统一，就会出现「拍落没落库要跟势力兴衰用同一套词」这种语义错配。
  STATUSES: '同名不同义的「状态表」：beat-ledger=拍的落库状态（pending/landed）、editor-faction=势力兴衰状态（鼎盛/稳固/倾轧/困顿/衰落/瓦解）',
  // v2.201.0（第四批 · Y6）：本批新引擎 engines/history-search.js 带一张 FACES 常量，
  //   与 v2.182.0 就在场的 engines/perf-baseline.js 同名 —— 合法地指向不同值域，逐条说清：
  //     · history-search 的 FACES 是**「能查哪六个库」的检索面白名单**
  //       （chronicle/people/places/orgs/rules/entries），且它是**判据面**：
  //       未知面名整条拒收，不静默忽略；引擎另有 FACE_LABELS 给它逐面中文名。
  //     · perf-baseline 的 FACES 是**「性能基准量哪几个面」的采集面对象表**
  //       （每项带 id/label/kind/layer：inject / worldState / canonAlign / diagnose / tx / save …）。
  //   一个是「检索能查什么」，一个是「耗时按面怎么分」—— **同形不同义，不许互相校验**：
  //   若强行统一，就会出现「检索面名单要跟性能采集面用同一套词」这种语义错配。
  FACES: '同名不同义的「面表」：history-search=可检索的六个库（chronicle/people/places/orgs/rules/entries，检索适配器白名单且是判据面）、perf-baseline=性能采集面对象表（每项带 id/label/kind/layer：inject/worldState/canonAlign/diagnose/tx/save…）',
  // v2.221.0（拓展 N3）：本版新引擎 engines/supply-chain.js 带一张 FAULTS 常量，与 v2.210.0（拓展 8）
  //   就在场的 engines/travel-desk.js 同名 —— **合法地**指向不同值域，逐条说清：
  //     · supply-chain 的 FAULTS 是「订单编排层**自身**的失败」两态（chain-off=模块关 / bad-order=订单形状非法）；
  //       段级检查失败（货源不足 / 路被封 / 料不够 / 交不出 / 来源抛错）是**世界给的答案**，走段级 `reason`、
  //       复用既有已登记码，**不占本命名空间**；
  //     · travel-desk 的 FAULTS 是「行程编排层的失败」十二码（desk-off / module-missing / bad-channel / ……），
  //       它把 `module-missing` 也收进 fault；两个模块各自的编排面语义不同、失败集不该相同。
  //   一个是「订单链的编排失败」，一个是「行程方案的编排失败」—— **同形不同义，不许互相校验**：
  //   若强行统一，就会出现「供应链关停要与行程台关停用同一套码」这种语义错配。
  FAULTS: '同名不同义的「编排失败表」：supply-chain=订单编排层自身失败两态（chain-off/bad-order，段级 reason 另走已登记码、不占本空间）、travel-desk=行程编排层失败十二码（desk-off/module-missing/bad-channel/unknown-action/missing-fields/bad-plan/stale-plan/action-threw/bad-route/route-too-long/broken-leg/bad-meet）',
  // v2.224.0(拓展 N8):本版新引擎 engines/branch-diff.js 带一张 CLASSES 常量,与 v2.168.0
  //   就在场的 engines/perf-trace.js 同名 —— **合法地**指向不同值域,逐条说清:
  //     · branch-diff 的 CLASSES 是**「四类结构性事实」**(entity / relation / obligation / event),
  //       它是**导出面的静态成员**(`BD.CLASSES`)与面板键名 / 专锁口径的真源,判据是「这一行属于哪一类语义」;
  //     · perf-trace 的 CLASSES 是**「性能采集档」**(short / medium / long / lowend),判据是耗时分层。
  //   一个是「这是哪一类语义事实」,一个是「这段耗时落在哪一档」—— **同形不同义,不许互相校验**:
  //   若强行统一,就会出现「四类语义事实要跟性能档用同一套词」这种语义错配。
  CLASSES: '同名不同义的「分类表」:branch-diff=四类结构性事实(entity/relation/obligation/event,导出面静态成员且为面板键名真源)、perf-trace=性能采集档(short/medium/long/lowend,判据是耗时分层)',
  // v2.229.0(拓展 N10):本版新引擎 engines/retrieval.js 带一张 GUARDS 常量,与
  //   v2.222.0 就在场的 engines/story-loop.js 同名 —— **合法地**指向不同值域,逐条说清:
  //     · retrieval 的 GUARDS 是**检索看门四态**(absent / stale / unranked / empty-lookup),
  //       判据是「这条线索为何没入包」(边缺席 / 值过时 / 未排序 / 查无结果);
  //     · story-loop 的 GUARDS 是**事件闭环四态**(absent / late / duplicate / clock-divergence),
  //       判据是「这笔事的闭环哪一环出了问题」(缺环 / 迟到 / 重复 / 时钟分岐)。
  //   一个是「这条线索为何没出现在包里」,一个是「这笔事为何没闭上环」
  //   —— **同形不同义,不许互相校验**:若强行统一,就会出现「没检索到要跟事件迟到用同一套词」这种语义错配。
  GUARDS: '同名不同义的「看门表」:retrieval=检索看门四态(absent/stale/unranked/empty-lookup,判据是线索为何未入包)、story-loop=事件闭环四态(absent/late/duplicate/clock-divergence,判据是这笔事为何未闭环)',
  // v2.230.0（拓展 N12 收口）：本批 26 枚新引擎带来四组同名常量（两条是本批两个新引擎
  //   与既有模块同名，一条三者同名），**合法地**指向不同值域，逐条说清（本表存在的意义
  //   就是「同名不同义必须逐条说清」；现场由此从「缺理由 4」回到「缺理由 0 / 过期 0」）：
  //     · AXES：elsewhere=**档案三轴**（心之所系 / 欲求 / 处境，判据是「他此刻在想什么」）；
  //       style=**文风轴**（段块 / 段式 / 视角 / 称谓 / 接管 / 叙述 / 自定义，判据是「这段文字该怎么写」）。
  //     · CORE：elsewhere=**档案核心三字段**（在做什么 / 什么处境 / 在哪）；
  //       theme=**主题层核心四面**（世界 / 事件 / 情报 / 声誉），判据是主题包该带哪几块。
  //     · MODES：fate=**随机取值三模式**（取小 / 随机 / 取大，判据是那一次摇点的取法）；
  //       outline-inject=**大纲注入两模式**（新建 / 覆写，判据是注入撞上既存大纲时怎么办）。
  //     · OPS：compare=**结构比较三操作**（相等 / 插入 / 删除）；
  //       dream=**梦脉织录七操作白名单**（全在「梦里的线怎么织」那一面）；
  //       kaleidoscope=**表达式三操作**（映射 / 区间 / 公式）。
  //   三者互不通约：一个是「两份结构差在哪」，一个是「梦线怎么改」，一个是「这段表达式怎么算」。
  AXES: '同名不同义的「轴表」：elsewhere=档案三轴（affinity/desire/status，判据是「他此刻在想什么」的三面）、style=文风轴（block/paragraphStyle/perspective/userPronoun/takeover/narrate/custom，判据是「这段文字该怎么写」）',
  CORE: '同名不同义的「核心表」：elsewhere=档案核心三字段（doing/status/place，判据是「他此刻在做什么、什么处境、在哪」）、theme=主题层核心四面（world/event/info/reputation，判据是主题包该带哪几块）',
  MODES: '同名不同义的「模式表」：fate=随机取值三模式（min/random/max，判据是那一次摇点的取法）、outline-inject=大纲注入两模式（create/overwrite，判据是注入撞上既存大纲时新建还是覆写）',
  OPS: '同名不同义的「操作表」：compare=结构比较三操作（equal/insert/delete）、dream=梦脉织录七操作白名单（set_state/append_transition/open_thread/advance_thread/resolve_thread/abandon_thread/upsert_deviation）、kaleidoscope=表达式三操作（map/range/formula）—— 三者互不通约：一个是「两份结构差在哪」，一个是「梦线怎么改」，一个是「这段表达式怎么算」',
  // v2.231.6（回归收口）：本版三个新引擎各带一张与既有模块同名的常量，
  //   **合法地**指向不同值域，逐条说清（本表存在的意义就是「同名不同义必须逐条说清」；
  //   现场由此从「缺理由 3」回到「缺理由 0 / 过期 0」）：
  //     · KNOW：survey=**勘察认知三档**（unknown / heard / confirmed，判据是「这件事他听没听到过、
  //       有没有亲自确认」）；vitals=**孕况知情三档**（unknown / suspected / confirmed，
  //       判据是「这个身孕他自己知不知道、是猜的还是已确认」）。前者是「外界的消息面」，
  //       后者是「自身的身体面」—— 中间那一档一个叫「听说过」、一个叫「疑似」，**本来就不该同词**。
  //     · OUTCOMES：contest=**一场对抗的三档结果**（success / partial / fail，判据是 margin 落没落进
  //       PARTIAL_BAND）；shadow=**一件心影事件的闭环三态**（open / kept / broken，
  //       判据是那件事的承诺有没有被守住）。一个是「比试赢了没有」，一个是「许诺守住了没有」。
  //     · ROLES：activity=**一场活动的三种参与身份**（contestant / host / audience，
  //       判据是这个人在这场活动里站哪一边）；org=**组织里的四级职衔**（novice/member/steward/chief
  //       ⇒ 帮闲/管事/主事/当家，判据是月俸与声望门槛）。一个是「临时的参与位」，
  //       一个是「长久的职位」—— 值域数量、语义、判据全不同，不许互相校验。
  KNOW: '同名不同义的「认知表」：survey=勘察认知三档（unknown/heard/confirmed，判据是「听没听到过、有没有亲自确认」，是外界的消息面）、vitals=孕况知情三档（unknown/suspected/confirmed，判据是「本人知不知道、是猜的还是已确认」，是自身的身体面）',
  OUTCOMES: '同名不同义的「结果表」：contest=对抗三档结果（success/partial/fail，判据是 margin 是否落进 PARTIAL_BAND）、shadow=心影事件闭环三态（open/kept/broken，判据是那件事的承诺有没有被守住）',
  ROLES: '同名不同义的「身份表」：activity=一场活动的三种参与身份（contestant/host/audience，判据是此人在这场活动里站哪一边）、org=组织四级职衔（novice/member/steward/chief ⇒ 帮闲/管事/主事/当家，判据是月俸与声望门槛）',
  // v2.275.0（全量回归排红 · D 类第 05 组）：本版之前两条**真·同名不同义**一直在表外，
  //   于是 B1（三面零漂移）与 B9/B10/B11（分歧必须在表里）同时红。逐条说清：
  //     · LANES：economy=**货走哪条路**（road/river/sea/rail，判据是运力与运费）；
  //       ui/settings=**设置页按哪条动线分组**（all/world/people/story/power/ui，判据是
  //       这一格属于「世界怎么转 / 人怎么活 / 故事怎么讲 / 我有多少控制权 / 界面」哪一块）。
  //       一个是「货的通道」，一个是「人的导航」—— 值域数量与语义都不通约，**不许互相校验**：
  //       若强行统一，就会出现「设置页分组必须与运输通道同词」这种语义错配。
  //       （region.js 第三个 LANES 是**速度表**（road:120/river:300/rail:600/word:40），
  //       是对象不是数组，按本工具的静态口径认不出，故它不参与本判据 —— 如实在此登记。）
  LANES: '同名不同义的「通道表」：economy=货运通道（road/river/sea/rail，判据是运力与运费）、ui/settings=设置页动线分组（all/world/people/story/power/ui，判据是这一格归哪块动线）',
  //     · STEPS：lifeline=**照护流程七步**（triage/exam/diagnosis/treatment/monitoring/rehab/access，
  //       判据是这条照护链走到哪一步、careGap 报哪几步还没落账）；
  //       first-run=**开局引导三步**（api/tier/talk，判据是玩家配好 API / 选好档位 / 说过第一句话没有，
  //       每步带 order/title/why/probe/exit 五个字段）。
  //       一个是「医疗流程的阶段」，一个是「上手引导的步骤」—— 步数、元素形状、判据全不同，
  //       **不许互相校验**：若强行统一，就会出现「开局三步要跟照护七步同词」这种语义错配。
  STEPS: '同名不同义的「步骤表」：lifeline=照护流程七步（triage/exam/diagnosis/treatment/monitoring/rehab/access，判据是照护链走到哪、careGap 报哪几步未落账）、first-run=开局引导三步（api/tier/talk，每步带 order/title/why/probe/exit，判据是配 API/选档位/说第一句话）',
  // v2.381.0（全量排红 · 契约台账漂移）：下列两条是**真·同名不同义**，此前一直没在表里，
  //   于是 B9（分歧名必须全在 EXEMPT）与 B11（已豁免名仍分歧）双向都红。逐条说清：
  //     · CATS：eco-audit=**世界一致性审计的四类**（timeline/space/cognition/causal，
  //       判据是这条指控属于「时间线打架 / 地点对不上 / 他不可能知道 / 因果断了」哪一类，
  //       是**字符串数组**，逐个喂给 LEVEL_OF 定严重度）；
  //       ui/panel=**设置页的分类页签**（core/world/workshop/meta/all，每项是
  //       {id,icon,label} **对象**，判据是这一页归哪个页签、按哪个图标出）。
  //       一个是「指控的性质」，一个是「页面的分组」—— 元素形状与语义都不通约，
  //       **不许互相校验**：若强行统一，就会出现「审计类别必须等于设置页页签名」这种语义错配。
  //     · CLS：l3-registry=**引擎入口的调用分类**（zero-arg/needs-input/decision/dead，
  //       判据是「这个引擎函数能不能零参直接调 / 得先喂输入 / 得先做决定 / 根本没人调」，
  //       是给 44 个引擎做可调用性盘点用的）；
  //       push-api-registry=**推送 API 的分类**（drive/entry/ui/dead，判据是「这条 API 是
  //       驱动轮转的 / 只是入口 / 只给界面用 / 没人用」）。两者都带一个 'dead'，
  //       但 'dead' 在上者是「引擎没人调」、在后者是「API 没人用」，分母不同，
  //       其余三项毫无交集 —— **不许互相校验**。
  CATS: '同名不同义的「分类表」：eco-audit=世界一致性审计四类（timeline/space/cognition/causal，字符串数组，判据是这条指控属时间线/地点/越知/因果哪一类）、ui/panel=设置页分类页签（core/world/workshop/meta/all，每项 {id,icon,label} 对象，判据是这一页按哪个页签图标出）',
  CLS: '同名不同义的「分类表」：l3-registry=引擎入口调用分类（zero-arg/needs-input/decision/dead，判据是能否零参直调/需喂输入/需先决策/无人调用）、push-api-registry=推送 API 分类（drive/entry/ui/dead，判据是驱动轮转/仅入口/仅界面/无人使用）；两者共享的 dead 分母不同（引擎无调者 vs API 无用户），其余三项无交集',
  // v2.583.0（R254）：本版新引擎 engines/attire-state.js 带一张 VIEWS 常量，与 v2.1xx 的
  //   engines/perspective-lock.js 同名 —— **合法地**指向不同值域，逐条说清：
  //     · attire-state 的 VIEWS 是**「这一身此刻从哪个角度看」的观察视角六档**
  //       （front/back/side/close/moving/seated），判据是 crop() 该交出哪些部件、
  //       哪些细节在「背面/侧面/近景/动态/坐姿」下看不见 —— 是**几何与遮挡**问题；
  //     · perspective-lock 的 VIEWS 是**「谁在叙述」的叙事视角二档**
  //       （omniscient/player），判据是叙述者有没有越过角色认知 —— 是**认知面**问题。
  //   一个是「看的角度」，一个是「谁在看」—— 值域数量、语义、判据全不同，**不许互相校验**：
  //   若强行统一，就会出现「衣服的观察角度必须等于叙事视角」这种语义错配。
  VIEWS: '同名不同义的「视角表」：attire-state=穿着观察视角六档（front/back/side/close/moving/seated，判据是 crop() 该交哪些部件、哪些细节被遮挡）、perspective-lock=叙事视角二档（omniscient/player，判据是叙述者有没有越过角色认知）',
  // v2.615.x（开发者面重构轮）补三条 —— 都是「桥接家族各报各的状态」，同名不同义，逐条说清：
  //     · ORDER：binding-bridge=**这条绑定作用在哪种对象上**（char / chat / default 三档，
  //       判据是绑定表的键该挂到人物还是聊天）；rules=**规则域在文档里先写哪一块**
  //       （blackbox/craft/economy/enemy/event/… 十几个领域，判据是规则手册的书写顺序）。
  //       一个是「作用对象」，一个是「规则领域」—— 值域不该相同，也不该互相校验。
  ORDER: '同名不同义的「顺序表」：binding-bridge=绑定作用对象三档（char/chat/default，判据是这条绑定挂在人物还是聊天上）、rules=规则域的书写顺序（blackbox/craft/economy/enemy/event/faction/influence/info/persona/protocol/regional/relation/reputation/trends/wind/world，判据是规则手册里先写哪一块）',
  //     · VERDICT：五座桥各自报**自己这座桥通不通**（calendar-custom / polish / purify-scope / time-axis
  //       报 ok / module-missing / drift / no-settings / never-set …，各自取值域由本桥的失败面决定）；
  //       而 probe 的 VERDICT 是**审问裁决**（clear / guilty / undecided）。
  //       前者是「这座桥通不通」，后者是「这个人有没有罪」—— 同形不同义，绝不可互相校验。
  VERDICT: '同名不同义的「裁定」：桥接家族（calendar-custom-bridge / polish-bridge / purify-scope-bridge / time-axis-bridge）报的是本桥状态（ok/module-missing/drift/no-settings/never-set/table-empty 等，各桥取值域由自身失败面决定）、probe=审问裁决（clear/guilty/undecided，判据是这条线索指向谁）',
  //     · WHY：各桥各报**为什么不通** —— binding 五码（empty/module-missing/no-store/ok/scope-drift）、
  //       byte-budget 五码（含 no-text/unknown-name）、contrast 四码（no-css/no-dom/no-var）、
  //       ensemble 十码（bad-strategy/no-channel-ready/router-error/strategy-drift…）。
  //       语义都是「为什么」，但**取值域由各桥自己的失败面决定**：把两边合成一个词表，
  //       会让「字节预算没正文可用」与「绑定作用域漂了」长得一样。
  WHY: '同名不同义的「原因表」：binding-bridge=绑定失败面（empty/module-missing/no-store/ok/scope-drift）、byte-budget-bridge=字节预算失败面（含 no-text/unknown-name）、contrast-bridge=对比度失败面（no-css/no-dom/no-var）、ensemble-bridge=多路选优失败面（bad-strategy/no-channel-ready/router-error/strategy-drift…）、polish-bridge=润色失败面（off-list/drift/no-router）、time-axis-bridge=时间轴失败面（drift/no-store）——各桥取值域由自身失败面决定，互不通约',
  // v2.669.1（R373 全量回归收口）：V43 / V44 两批各带一张同名常量，与既有同级常量**合法地**指向不同值域，
  //   逐条说清（v2.667.0 的 ui/pages/v43-faces.js 与 v2.668.0 的 engines/fact-interval.js 落地时没进本表 ⇒
  //   v2150/rp5 报「三面零漂移 实 [enums:EVENTS, enums:READERS]」与「豁免 45 / 分歧 47 / 缺理由 2」）：
  //     · EVENTS：fact-interval=**事实的三态**（upcoming/happens/happened，判据是「这件往事在那一刻
  //       还没到 / 正发生 / 已发生」，纯函数求值面的相态）；region=**一地一日能落下的五类地区事件**
  //       （market/strife/plague/disaster/feast，判据是「这一带今天出了什么事」，离线推演面）。
  //       一个是「时间的相」，一个是「地方的乱」—— 同形不同义，不许互相校验。
  //     · READERS：v43-faces=**优先读口名序**（view/read/report/buildBlock/stat/due/… 试哪些成员名，
  //       字符串数组，判据是「这台引擎该用哪个读口」）；overview-blocks=**四个概览块的读数行表**
  //       （每项 {label, ns, read}，判据是「这一行读哪台引擎、显示什么名」）。
  //       一个是「找读口」，一个是「读数行」—— 同形不同义，不许互相校验。
  EVENTS: '同名不同义的「事件表」：fact-interval=事实三态（upcoming/happens/happened，判据是这件往事在那一刻还没到/正发生/已发生，纯函数求值面）、region=地区一日五类事件（market/strife/plague/disaster/feast，判据是这一带今天出了什么事，离线推演面）',
  READERS: '同名不同义的「读面表」：v43-faces=优先读口名序（view/read/report/buildBlock/stat/due/list/headcount/debt/detect/plan/statSample/safe，判据是这台引擎该用哪个读口）、overview-blocks=概览块读数行表（每项 {label,ns,read}，判据是这一行读哪台引擎、显示什么名）',

};

/** 具名常量数组（只认一行内形态）。 */
const ENUM_RE = /\bconst\s+([A-Z][A-Z0-9_]{2,})\s*=\s*\[([^\]]{0,600})\]\s*;/g;

/**
 * 现场读数。opt.read 可注入：负控制要在**内存副本**上重跑同一份判据（真源码破坏、零文件改写）。
 */
function scan(opt) {
  const d = opt || {};
  const root = d.root || BASE;
  const read = d.read || function (rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); };
  // 文件清单可注入：负控制要在**合成立场**上重跑同一份判据（真源码破坏的另一半是同源夹具）。
  //   不注入时逐字走产品面真源 productFiles()（单一真源，不另写遍历器）。
  const files = d.files || productFiles(root);

  // ── ② enums ──
  const enumMap = {};          // NAME -> [{file, values}]
  files.forEach(function (rel) {
    const src = stripComments(read(rel));
    const re = new RegExp(ENUM_RE.source, 'g');
    let m;
    while ((m = re.exec(src)) !== null) {
      const vals = [];
      const rv = /'([^'\n]{0,40})'/g;
      let v;
      while ((v = rv.exec(m[2])) !== null) if (vals.indexOf(v[1]) < 0) vals.push(v[1]);
      if (!vals.length) continue;
      (enumMap[m[1]] = enumMap[m[1]] || []).push({ file: rel, values: vals.sort() });
    }
  });
  const enumDivergent = [];
  Object.keys(enumMap).sort().forEach(function (name) {
    const decls = enumMap[name];
    if (decls.length < 2) return;
    const sets = {};
    decls.forEach(function (x) { (sets[x.values.join('\u0001')] = sets[x.values.join('\u0001')] || []).push(x.file); });
    if (Object.keys(sets).length < 2) return;      // 值域完全一致 ⇒ 不是漂移
    enumDivergent.push({
      name: name, files: decls.map(function (x) { return x.file; }).sort(),
      variants: Object.keys(sets).map(function (k) { return { values: k.split('\u0001'), files: sets[k].sort() }; })
    });
  });

  // ── ③ fields ──
  const fieldMap = {};         // path -> file -> [literal]
  files.forEach(function (rel) {
    const src = stripComments(read(rel));
    const re = /\bd\.([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*=(?!=)\s*([^\n;]{0,60})/g;
    let m;
    while ((m = re.exec(src)) !== null) {
      const rhs = m[2].trim();
      const lm = /^(['"])([^'"]{0,40})\1$/.exec(rhs);
      if (!lm) continue;                            // 非字面量：不报也不伪归
      ((fieldMap[m[1]] = fieldMap[m[1]] || {})[rel] = fieldMap[m[1]][rel] || []).push(lm[2]);
    }
  });
  const fieldDivergent = [];
  Object.keys(fieldMap).sort().forEach(function (p) {
    const per = fieldMap[p];
    const mods = Object.keys(per).sort();
    if (mods.length < 2) return;
    const sets = mods.map(function (m) { return per[m].filter(function (v, i, a) { return a.indexOf(v) === i; }); });
    let disjoint = true;
    for (let i = 0; i < sets.length && disjoint; i++) {
      for (let j = i + 1; j < sets.length; j++) {
        if (sets[i].some(function (v) { return sets[j].indexOf(v) >= 0; })) { disjoint = false; break; }
      }
    }
    if (disjoint) fieldDivergent.push({ path: p, writers: mods.map(function (m) { return { file: m, values: sets[mods.indexOf(m)] }; }) });
  });

  // ── ① codes ──
  const sc = d.codeScan || codeScan({ read: read });
  const codes = Object.keys(sc.hits).sort();
  const owned = {};
  ledgerBase(root).forEach(function (c) { owned[c] = 'base'; });
  Object.keys(deadTable()).forEach(function (c) { owned[c] = 'dead'; });
  witnessDeclared(root).forEach(function (c) { owned[c] = 'witnessed'; });
  const uncovered = codes.filter(function (c) { return !owned[c]; });

  // ── EXEMPT 表自身的两向核对 ──
  const divergentNames = enumDivergent.map(function (x) { return x.name; });
  const staleExempt = Object.keys(EXEMPT).sort().filter(function (n) { return divergentNames.indexOf(n) < 0; });
  const unexempted = divergentNames.filter(function (n) { return !EXEMPT[n]; });

  return {
    files: files.length,
    enums: { declared: Object.keys(enumMap).length, divergent: enumDivergent, list: enumDivergent },
    fields: { paths: Object.keys(fieldMap).length, divergent: fieldDivergent },
    codes: { total: codes.length, owned: Object.keys(owned).length, uncovered: uncovered, hits: sc.hits },
    exempt: { size: Object.keys(EXEMPT).length, stale: staleExempt, missing: unexempted }
  };
}

/** 三面判据。红项 = 现场真漂移；读数恒呈报（零命中不算通过：必须说出「看了多少」）。 */
function audit(opt) {
  const r = opt && opt.result ? opt.result : scan(opt);
  const problems = [];
  if (!r.files) problems.push({ face: 'scope', key: 'empty-product-face', detail: '产品面为空 ⇒ 零命中不算通过' });
  r.enums.divergent.forEach(function (x) {
    if (r.exempt.stale.indexOf(x.name) >= 0 || EXEMPT[x.name]) return;   // 已豁免（豁免理由逐条在 EXEMPT）
    problems.push({ face: 'enums', key: x.name, detail: '同名枚举值域不一致：' + x.variants.map(function (v) {
      return '[' + v.files.join(',') + ']=' + v.values.join('/');
    }).join('  vs  ') });
  });
  r.exempt.stale.forEach(function (n) {
    problems.push({ face: 'enums', key: n, detail: 'stale-exempt：EXEMPT 里登记的「同名不同义」在当前现场已不再分歧（名单过期 ⇒ 比没有名单更坏）' });
  });
  r.fields.divergent.forEach(function (x) {
    problems.push({ face: 'fields', key: x.path, detail: '同一字段被多模块写入了不相交的字面量：'
      + x.writers.map(function (w) { return w.file + '=' + w.values.join('/'); }).join('  vs  ') });
  });
  r.codes.uncovered.forEach(function (c) {
    problems.push({ face: 'codes', key: c, detail: '内联拒收码无归属（既不在台账 base、也未被见证声明、也不在死表）' });
  });
  return { ok: problems.length === 0, problems: problems, readings: r };
}

/** 人读报告行（单一真源：print 与 --json 的 lines 共用同一份，不各写一种排版）。 */
function reportLines(res) {
  const r = res.readings;
  const out = [];
  out.push('== 跨模块契约漂移静态扫描（RP5）==');
  out.push('  产品面 ' + r.files + ' 文件 · 具名常量 ' + r.enums.declared + ' 个 · 字段写点路径 '
    + r.fields.paths + ' 条 · 内联拒收码 ' + r.codes.total + ' 个');
  out.push('  [codes]  有归属 ' + r.codes.owned + ' / 无归属 ' + r.codes.uncovered.length
    + (r.codes.uncovered.length ? '（' + r.codes.uncovered.join('、') + '）' : ''));
  out.push('  [enums]  值域分歧 ' + r.enums.divergent.length + ' 个 · EXEMPT ' + r.exempt.size
    + ' 条（过期 ' + r.exempt.stale.length + ' / 缺理由 ' + r.exempt.missing.length + '）');
  out.push('  [fields] 字面量不相交的共享字段 ' + r.fields.divergent.length + ' 条');
  res.problems.forEach(function (p) { out.push('  DRIFT [' + p.face + '] ' + p.key + ' :: ' + p.detail.slice(0, 160)); });
  out.push(res.ok ? '契约漂移: 0' : '契约漂移: ' + res.problems.length + ' 项');
  return out;
}

/** 打印机读报告（人读出口；判据仍是 audit 的那一份）。 */
function print(opt) {
  const res = audit(opt);
  reportLines(res).forEach(function (l) { console.log(l); });
  return res;
}

/** H6 两向自证：合成站点上三面必须各自报出，原版上不得假报。 */
function selfTest() {
  const fails = [];
  const a = function (c, m) { if (!c) fails.push(m); };
  // 合成站点：只提供三份文件，其余面为空
  const fixture = {
    'core/aaa.js': "const ZZZ_MODES = ['x', 'y'];\nWA.aaa = { f: function (d) { d.alpha = 'one'; } };\n",
    'core/bbb.js': "const ZZZ_MODES = ['p', 'q'];\nWA.bbb = { f: function (d) { d.alpha = 'two'; } };\n",
    'core/ccc.js': "return { ok: false, reason: 'zzz-unowned' };\n"
  };
  const read = function (rel) {
    if (fixture[rel] !== undefined) return fixture[rel];
    return '{}';
  };
  const FIX = ['core/aaa.js', 'core/bbb.js', 'core/ccc.js'];
  const r = scan({ read: read, files: FIX,
    codeScan: { files: ['core/ccc.js'], hits: { 'zzz-unowned': [{ file: 'core/ccc.js', line: 1 }] } } });
  // ① codes 面：合成码无归属 ⇒ 必须进 uncovered
  a(r.codes.uncovered.indexOf('zzz-unowned') >= 0, '[self-test] 合成站点上无归属码未被列出');
  const ad1 = audit({ result: r });
  a(ad1.ok === false, '[self-test] 合成站点上有漂移却报 ok');
  // ② enums 面：同名常量值域不一致（且未豁免）⇒ 必须报
  a(r.enums.divergent.some(function (x) { return x.name === 'ZZZ_MODES'; }), '[self-test] 合成站点上同名枚举分歧未被认出');
  a(r.exempt.missing.indexOf('ZZZ_MODES') >= 0, '[self-test] 未给理由的同名枚举未进 missing');
  // 豁免表真被读到：把已豁免的名字放进同一场景，它不得进 missing。
  a(scan({ read: function (rel) {
    if (rel === 'core/aaa.js') return "const KINDS = ['x', 'y'];";
    if (rel === 'core/bbb.js') return "const KINDS = ['p', 'q'];";
    return '{}';
  }, files: ['core/aaa.js', 'core/bbb.js'], codeScan: { files: [], hits: {} } }).exempt.missing.indexOf('KINDS') < 0,
    '[self-test] EXEMPT 表未被读到（已豁免的名字被当成缺理由）');
  // ③ fields 面：d.alpha 两模块写不相交字面量 ⇒ 必须报
  a(r.fields.divergent.some(function (x) { return x.path === 'alpha'; }), '[self-test] 合成站点上字段字面量互斥未被认出');
  // 空站点：零产品面 ⇒ 必须报空面（零命中不算通过）
  const empty = scan({ read: function () { return '{}'; }, files: [], codeScan: { files: [], hits: {} } });
  const ad2 = audit({ result: empty });
  a(ad2.ok === false && ad2.problems.some(function (p) { return p.key === 'empty-product-face'; }),
    '[self-test] 空产品面未报（零命中不算通过）');
  // 原版：三面读数必须为真且「报出的每一项都带证据字段」
  const live = scan({});
  a(live.files > 100, '[self-test] 原版产品面过小（' + live.files + '）');
  a(live.codes.total > 200, '[self-test] 原版内联拒收码过少（' + live.codes.total + '）');
  a(live.codes.uncovered.every(function (c) { return typeof c === 'string' && c; }), '[self-test] 原版无归属码缺证据');
  console.log(fails.length ? 'contract-scan --self-test: FAIL（' + fails.length + '）' : 'contract-scan --self-test: pass（两向自证）');
  fails.forEach(function (f) { console.log('  x ' + f); });
  return fails.length === 0;
}

if (require.main === module) {
  if (process.argv.indexOf('--self-test') >= 0) process.exitCode = selfTest() ? 0 : 1;
  else if (process.argv.indexOf('--json') >= 0) {
    const res = audit({});
    //   口径（v2.150.0 收口）：--json 是**机读出口**，必须同时交出三块 ——
    //   ok/problems（判据）、lines（人读报告行）、readings（原始读数）。
    //   只交 ok/problems 会让消费方看不见「看了多少」（零命中不算通过的前提）。
    res.lines = reportLines(res);
    console.log(JSON.stringify(res, null, 2));
    process.exitCode = res.ok ? 0 : 1;
  } else {
    const res = print({});
    process.exitCode = res.ok ? 0 : 1;
  }
}

module.exports = { EXEMPT: EXEMPT, scan: scan, audit: audit, print: print, reportLines: reportLines, selfTest: selfTest,
  productFiles: productFiles, deadTable: deadTable, ledgerBase: ledgerBase, witnessDeclared: witnessDeclared };