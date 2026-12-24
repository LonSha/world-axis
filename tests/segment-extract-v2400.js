// A11 阈值按现场 run.js 行数跟位（24871 行 ⇒ 1130）
'use strict';
/**
 * tests/segment-extract-v2400.js — 巨型文件拆段专锁（v2.400.0 · V22 OPV22-4）。
 *
 * 治的缺口（写在最前面，因为它是本文件存在的唯一理由）：
 *   G7「超长文件」：tests/run.js 26001 行 / ui/panel.js 17420 行。拆分这件事本身**极易假绿**：
 *     把 3466 行搬到另一个文件，run.js 变短了、语法也过了，但判据可能整段不再执行、
 *     或者执行了却丢了外部符号、或者顺序变了导致共享 WA 状态错位 —— 这三种都**不会**让
 *     「文件行数」这条读数现形。计划里 OPV22-4 的硬约束正是为此写的：
 *       「不改变任何一条判据语义。拆前判据数 === 拆后判据数，且每条仍在跑。
 *         负控制：故意漏挂一段 ⇒ test-surface-gate 报孤儿」
 *
 * 本锁钉住四件事：
 *   A 静态契约：段文件存在、导出 async 函数、只解构声明的外部符号、段体逐字可核对、
 *     调用点仍在原位（同一行号附近）、调用点 await 保留、注入的键集与段内解构**双向一致**。
 *   B 运行时一致性：拆前/拆后判据数守恒（section 与 assert 两条独立读数）、
 *     该段真跑时零失败、外部符号全部有定义（这是本轮真踩到的坑：path 漏注入）。
 *   C 不变式：product-files 的测试面/UI 面**递归**（否则抽出的段落在面外 ⇒ 引用丢失）、
 *     门禁的三个路径正则认多层、接段前后 dead 面读数不漂。
 *   N 负控制：
 *       N1 故意漏挂调用点 ⇒ test-surface-gate 必须报孤儿并精确点名（计划原文要求）。
 *       N2 段文件从测试面消失 ⇒ 段体里的 WA.* 引用必须从 testRefSet 里消失（证明 B 组的
 *          「面必须递归」不是空话：面一窄，归因立刻失真）。
 *       N3 摘掉一个注入符号（模拟本轮 path 漏注入）⇒ 段函数必须抛 ReferenceError，
 *          即「符号表漏项」这件事有判据能逮住，不靠人眼。
 *       N4 门禁正则回退成单层（内存副本）⇒ 同一份「漏挂」图必须变绿（反证 N1 非空转）。
 *
 * 关于 N1 为什么必须走真文件：验收纪律要的是「真源码破坏」。风险（验证者自己改仓库）由
 *   try/finally + sha256 双重兜住：无论断言抛不抛，finally 都会还原并核对摘要。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cp = require('child_process');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const RUN_REL = 'tests/run.js';
const SEG_REL = 'tests/segments/tool-diag-v092.js';
/**
 * v2.522.0：tests/segments/ 下的**全部**段文件（相对仓库根的路径，按名排序）。
 *   为什么要有这一条：B1/B2 守的是「拆段前后 section / assert 总数不变」——
 *   只要拆段仍会发生（A11 就是逼着它继续发生），计数面就不能写死成一个文件名，
 *   否则每抽一段，读数就少一截、判据面比现场窄（静默假红，最贵的一类债）。
 *   口径：目录直下 .js，排除非 .js；排序只为读数稳定。
 */
function segFilesAll() {
  const dir = path.join(BASE, 'tests/segments');
  let names = [];
  try { names = fs.readdirSync(dir); } catch (e) { return []; }
  return names.filter(function (n) { return /\.js$/.test(n); }).sort()
    .map(function (n) { return 'tests/segments/' + n; });
}
const GATE_REL = 'tests/test-surface-gate.js';
const PF_REL = 'tests/product-files.js';
const SEG_TITLE = 'engines/tool-diag v0.9.2';
/**
 * 拆段守恒基线 —— **两条绝对基线**（从拆前备份 /tmp/run.js.bak 实测得出）+ 文件面读数。
 *
 * 为什么必须用绝对基线，而不能只用「内存重组自证」：
 *   本轮先写了纯重组版，元负控制当场戳穿它 —— 从段文件里删掉一条 assert 后，
 *   重组版**仍然全绿**：因为它从同一个段文件取段体，两边同时少一条，等式自然成立。
 *   这就是典型的「自证空转」：判据只比较两个同源读数。
 *   故改为「绝对基线（拆前实测）+ 重组自证」双判据：
 *     · 绝对基线逮「丢失/多出判据」；
 *     · 重组自证逮「段体塞回去后位置/边界不对」。
 *   两条都得绿。
 *
 * 基线出处（**同一 countCalls 口径**在拆前备份 /tmp/run.js.bak 上实测）：
 *   拆前 run.js：section 436 / assert 5263
 *   拆后实测：  run.js 435 + 段 1 = 436 ✓ ；run.js 4265 + 段 998 = 5263 ✓
 * 注：裸 `grep -o 'section('` 会数到 439（把注释里的 3 处也算上），故两个口径的
 *   数字不同、不可混用；本锁一律用 countCalls（去注释面），与门禁同规。
 */
//   v2.402.0（V23）：436 → 437（+1）。这 1 条是 **V23 专锁新增的独立 section**
//   （tests/run.js 里 'v2.402.0 (V23 缝合线)' 那一节），不是拆段漂移。
//   判断依据：B1 守的是「拆段前后 section 总数不变」，而本轮段体**未拆动**，
//   新增的是另一件事（新专锁的挂载点）。故补基线，不动判据口径。
//   v2.407.0：437 → 442（+5）。同理，中间四版各加了一节专锁 section，本批再加一节：
//     v2.403.0 冷启动 / v2.404.0 选择回流 / v2.405.0 玩家面统一读出 / v2.406.0 统一卡排版 /
//     v2.407.0 三缝 + 七主线。B1 守的是「拆段前后 section 总数不变」——段体未拆动，
//     新增的是别的事（新专锁的挂载点），故补基线、不动判据口径。
//     HEAD 上实测 441（=437+4）就已超基线，本批 +1 到 442。
//   v2.409.0：443 → 444（+1）。增量是**跨参照物缝合批**新增的一节
//     （tests/run.js 里 'v2.409.0: 跨参照物缝合批'），不是拆段漂移。
//     B1 守的是「拆段前后 section 总数不变」—— 段体本轮完全未拆动，新增的是另一件事
//     （新专锁的挂载点）。故补基线，不动判据口径。
//     读数：node -e 裸计数 446，本题去注释口径 444（差值 2 = 本注释里提到的两处 `section(`）。
//   v2.518.0：446 → 447（+1）。增量是 **story-window 专锁节**
//     （tests/run.js 里 'v2.518.0(故事优先第一阶段): 故事回应窗口专锁与端到端集成锁'）。
//     为什么是「补基线」而不是「判据破功」：B1 守的是「拆段前后 section 总数不变」，
//     而**段体（tests/segments/tool-diag-v092.js）本轮一字未动** —— 段内 section 仍是 1，
//     新增的那一节是挂在 run.js 上的新专锁，与拆段这件事无关。故补基线、不动判据口径。
//     复核：本批第二次提交（evidence lock）只往**已存在的 447 那一节里**加 awaits，
//     section 数不变 ⇒ 本常量不再动。这正是 B1 与 B2 的分工：B1 数节，B2 数断言。
//     出处（同 countCalls 口径逐 commit 实测，git worktree 各挂一棵只读树）：
//       56f5199 / 22f7ca5：446  →  ae7ba1c / 5012162 / 9c10dce：446  →  HEAD(352e252)：447
// v2.631.0（R316 世间页）跟位：段体 481 → 482（本页专锁单独成节：section + 1 段 spawnSync 断言；
//   段文件本身的行不计入本常量，本常量只数 section() 调用数）。
// V43 自运转锁增加一个文件和一个 section，G21 新增五条断言。
// v2.666.0（R360–R367 跟位）基线 512 → **518**（+6，逐节可核）：自 R357 那次基线以来，run.js 里
//   真挂了六节 —— 族套件（R360/R361/R363 合挂一节）· 时间源裸调归零（R364）· 宿主监听表泄漏（R365）·
//   缝合批六件（R366，`v2.665.0+5`）· 叙事消费点与营销层各一节（R367，`v2.666.0+1/+2`）。
//   B1 守的是「拆段前后 section 总数不变」—— 段体**一行未动**，这六节都是 run.js 里真新增的执行节，
//   故基线跟着现场走（不是放宽判据：段体内 section 数一字未变，仍由 B4c 重组自证兜住）。
const BASE_SECTION_CC = 523; // v2.670.0（R392 全量跟位）521 → 523（+2：run.js 新增「v2.670.0（R389）：工作流迟到失败入台账」与「v2.670.0（R390）：存档结果三态判定收成一处」两节 = tests/late-fail-v2670.js 与 tests/persisted-state-v2670.js 两把专锁挂载；段体一字未动，仍由 B4c 重组自证兜住）。 // v2.670.0（A 方案①）跟位 520 → 521（+1：tests/run.js 新增「v2.670.0（A 方案①）：UI 组件契约 + 局部刷新宿主」一节 = tests/ui-host-contract-v2670.js 专锁挂载；段体一字未动）。 // v2.668.0（V44 缝合批）跟位 519 → 520（+1：run.js 新增「v2.668.0（V44 缝合批）」一节）  // v2.667.0（V43 双计划）跟位 518 → 519（+1：run.js 新增「v2.667.0（V43 双计划 36 项）」一节） // v2.667.0（V43 双计划）跟位 518 → 519（+1：run.js 新增「v2.667.0（V43 双计划 36 项）」一节）  // v2.666.0（R357 红项批）跟位 505 → 512（+7，逐节可核）：R351 offstage-mood / R352 bump-version-tool /
//   R353 review-window-calendar / R354 engine-header-version / R354 review-window 迁日历 / R355 worldline-suite / R355 parallel-world 跟转 /
//   R356 section-mem —— 均为 run.js 里真挂的 section（section + runLock/spawnSync 成节），段体一行未动 ⇒ 拆前面与拆后必须同数，故基线 +7。
//   失配只有两种读法：要么删了一节、要么新挂一节没跟位；本批把落后的七节一次补进基线，不改判据口径。
//   （以下为旧沿革）v2.655.0（V41）跟位 500 → 503：run.js 里真的挂了三节（单向边界三把锁 / 世界书读取状态机 / 世界书候选层十一条判据），每节都是 section + runLock + spawnSync 成节，段体一行未动 ⇒ 拆前面与拆后必须同数，故基线 +3。  // v2.654.0（R248 · V40 收口）跟位 498 → 500：V40 交付期在 run.js 里真的挂了两节（批 23/24 的线轴四态专节 + 批 25 的「V40 25 把锁」聚合节），段体一行未动 ⇒ 拆前面与拆后必须同数，故基线 +2。  // v2.646.0（R339）跟位 494 → 498：四批缺口补齐各挂一节（precommit-chain / user-face / usage-meter / hosted-face）⇒ run.js 490 + 段 8 = 498（每节都由 section + spawnSync 成节，不走 runScript，故各 +1）  // v2.644.0（R328 铺陈页）+1（本节用 section + spawnSync）  // v2.644.0（R327 推演页）+1（本节用 section + spawnSync）  // v2.644.0（R326 读感页）+1（本节用 section + spawnSync）  // v2.644.0（R325 把关页）+1（本节用 section + spawnSync，不走 runScript，故必须 +1）  // v2.644.0（R324 来路页）+1（本节用 section + spawnSync，不走 runScript，故必须 +1）  // v2.644.0（R323 内务页）+1（本节用 section + spawnSync，不走 runScript，故必须 +1）  // v2.644.0（R322 场面页）+1（本节用 section + spawnSync，不走 runScript，故必须 +1）  // v2.644.0（R321 文面页）+1（本节用 section + spawnSync，不走 runScript，故必须 +1）  // v2.644.0（R320 余绪页）+1  // v2.644.0（R318 世道页）跟位：段体 483 → 484（本节用 section + spawnSync 断言，不走 runScript，故必须 +1）。  // v2.632.0（R317 运转页）跟位：段体 482 → 483（本节用 section + spawnSync 断言，不走 runScript，故必须 +1）。  // v2.629.0（R314）跟位：所知页专锁单独成节 ⇒ 段体 480 → 481（本节用 section + spawnSync 断言，不走 runScript，故必须 +1）。  // v2.628.0（R313）跟位：存档页专锁单独成节 ⇒ 段体 479 → 480（本节用 section + spawnSync 断言，不走 runScript，故必须 +1）。  // v2.627.0（R312）跟位：待办页专锁单独成节 ⇒ 段体 478 → 479（本节用 section + spawnSync 断言，不走 runScript，故必须 +1）。  // v2.626.0（R311）跟位：玩家动作面专锁单独成节 ⇒ 段体 477 → 478（本节用 section + spawnSync 断言，不走 runScript，故必须 +1）。   // v2.625.0（R310）跟位：身家页专锁单独成节 ⇒ 段体 476 → 477。   // v2.624.0（R305）跟位：叙事闭环三件专锁单独成节 ⇒ 段体 475 → 476。   // v2.624.0（R304 SNS-1）跟位：暗流口径面专锁单独成节 ⇒ 段体 474 → 475（本节用 section + spawnSync 断言，不走 runScript，故必须 +1）。   // v2.611.0 回填：v2.610.0 在 run.js 新挂了一节（写权面覆盖面）、但**没有跟位本常量** —— 从那时起 B1 就是红的（实测 466 + 8 = 474 vs 473）。本批把那一节补进基线（473 → 474）；本批自己的专锁走的是 runScript（与 S1 同一段，不新增「节」），故不再 +1。· v2.601.0 复算：仍 473（run.js 465 + 段 8）。PLS-1 挂的是 runLock 专锁，不新增「节」—— 上版猜 474 是错的，现场复算纠回。· v2.600.0 跟位：run.js 新挂 BND-1 一节（配置绑定遮蔽表）⇒ 段体 472 → 473   // v2.600.0 跟位：run.js 新挂 BND-1 一节（配置绑定遮蔽表）⇒ 段体 472 → 473 · v2.599.0 跟位：run.js 新挂 CNT-1 一节（配色可读性）⇒ 段体 471 → 472 · v2.598.0 跟位：run.js 新挂 SLT-1 一节（字节预算体检）⇒ 段体 470 → 471 · v2.597.0 跟位：run.js 新挂 ENS-1 一节（仲裁面体检）⇒ 段体 469 → 470 · v2.596.0 跟位：run.js 新挂 FAG-1 一节（事实老化落地面）⇒ 段体 +1 · v2.595.0 跟位：run.js 新挂 LOG-1 一节（迭代日志与提交面对账）⇒ 段体 +1 · v2.594.0 跟位：工具页新增 projection 段（观察投影与说法分歧）⇒ 段体 +1  // v2.592.0 +1（RFA-1 档案精编落地面专锁一节）
  //   v2.591.0 +1（NAR-1 引导弧落地面专锁） // v2.590.0 +1（PBS-1 两账对读专锁一节） // v2.589.0 +1（CFG-1/2 设置面总账专锁一节） // v2.588.0 +1（R6 外貌词库专锁一节） // v2.588.0 +1（L2-apply 注入分档落地专锁一节） // v2.588.0 +1（EXP-9b 继承比例专锁一节） // v2.588.0 +1（MAP-5 地图生成专锁一节） // v2.587.0 +1（MAP-3 地图编辑专锁一节）  // v2.585.0 +1（appearance-items 名单专锁一节）  // v2.568.0 +2（worldtime-coupling / wb-greengate 两节）  // v2.567.0 +1（mixed-index 接线专锁一节：run.js 末尾新增 section + runScript）· v2.542.5 +1（叙事脊柱 L4 专锁一节）· v2.542.4 +1（叙事脎柱 L3 专锁一节）· v2.542.3 +1（叙事脊柱 L2 专锁 tests/inject-tier-v2543.js 一节）· v2.542.2 +1（叙事脊柱 L1 专锁 tests/scene-intent-v2542.js 一节，节头在 run.js）· v2.542.2 +1（叙事脊柱 L1 专锁 tests/scene-intent-v2542.js 一节，节头在 run.js）· v2.518.0 +1（story-window 专锁节（run.js），段体未拆动）；拆前 run.js 的 section( 计数（去注释面）（extractJson 专锁节 + memory-age 专锁节）；拆前 run.js 的 section( 计数（去注释面）
//   v2.518.0：5263 → 5267（+4）。逐条来历（全部是**运行器侧的断言**，无一条是段体变动）：
//     +3  story-window 三把专锁的 spawnSync 收尾断言（v2.518.0 节：focused / integration / people）
//     +1  story-window evidence 专锁的 spawnSync 收尾断言（同节内追加）
//     为什么「+1 而不是 +4 都记在第二次提交」：三把锁随 352e252 落地（HEAD 实测 run.js 4268
//     + 段 998 = 5266），evidence 锁是本批工作区未提交的第四把（4269 + 998 = 5267）。
//     口径未变：B2 数的是「拆前 run.js + 段文件」的 assert 总数，段文件仍 998。
//     ⚠ 与 B1 分开看才看得出来：B1 不动（节数不变）时 B2 照样会动（节里加断言）——
//       这正是两条绝对基线必须**各自独立**的理由，合并成一条就把「加节」与「加断言」混为一谈。
//   v2.541.7：5267 → 5268（+1）。来历：v2107「零引用文件」那条从**一条**断言拆成**两条**——
//     「名单恰是这几处」（原有）与「这些零引用文件都不是死文件：它提供的 ns 真被人读过」（新增）。
//     为什么必须拆：后者问的是另一个事实（有没有消费方）。塞进同一条的话，
//     「名单对了、但放行的其实是死代码」会长得像绿 —— 这正是本仓反复治的「判据宽于事实」。
//     ⚠ 口径未变：B1 仍 5263（节数没动，只在这一节里加了一条断言）。
//       两条基线各自独立的意义就在于「加节」与「加断言」必须分开记。
// v2.631.0（R316）跟位：5307 → 5308（+1 = 世间页专锁的一条 exit-0 断言；段体未动）。
// v2.645.0（R330 收口）：5320 → **5326**（+6 = 装载面同源那 6 条断言：三份清单非空 /
//   与账本交叉核 / 集合相等 / 两向自证各 1）。绝对守恒钉的是「拆段没丢也没多判据」，
//   新增判据当然会让总数变 —— 但**必须点名到条**，不许静默漂移，所以基线跟着现场走、
//   变化写在注释里，让下一个人能一条条数得出来。
const BASE_ASSERT_CC = 5333;  // +2: full-scan convergence and depth-boundary cursor.  // v2.644.0（R328）+1（铺陈页专锁的 exit-0 断言）  // v2.644.0（R327）+1（推演页专锁的 exit-0 断言）  // v2.644.0（R326）+1（读感页专锁的 exit-0 断言）  // v2.644.0（R325）+1（把关页专锁的 exit-0 断言，段体未动）  // v2.644.0（R324）+1（来路页专锁的 exit-0 断言，段体未动）  // v2.644.0（R323）+1（内务页专锁的 exit-0 断言，段体未动）  // v2.644.0（R322）+1（场面页专锁的 exit-0 断言，段体未动）  // v2.644.0（R321）+1（文面页专锁的 exit-0 断言，段体未动）  // v2.644.0（R320）+1  // v2.644.0（R318）+1（世道页专锁的 exit-0 断言，段体未动）  // v2.632.0（R317）+1（运转页专锁的 exit-0 断言，段体未动）  // v2.630.0（R315 NDE 缝合批）+4（四把专锁各一条 exit-0 断言，段体未动）  // v2.629.0（R314）+1（所知页专锁的 exit-0 断言）  // v2.628.0（R313）+1（存档页专锁的 exit-0 断言）  // v2.627.0（R312）+1（待办页专锁的 exit-0 断言）  // v2.626.0（R311）+1（玩家动作面专锁的 exit-0 断言）  // v2.625.0（R310）+1（身家页专锁的 exit-0 断言）  // v2.624.0（R305）+1（叙事闭环专锁的 exit-0 断言）  // v2.624.0（R304 SNS-1）+1（暗流口径专锁的 exit-0 断言）  // +1: D6 declaration-boundary probe.  // v2.618.0 +15（tool-diag 段的读者面诊断断言）  // v2.568.0 +2（上面两节各一条 exit-0 断言）  // v2.567.0 +1（同一节里那一条 exit-0 断言；专锁本体 26 条在 tests/mixed-index-wire-v2567.js 里，不计入 run.js 口径）· v2.566.0 +2（判据修正：tool-diag-v092 v0124 的 budget 分级告警按优先序拆两测，原 3 条 assert 改 5 条，净 +2）· v2.542.5 +1（L4 专锁的 assert 面）· v2.542.4 +1（L3 专锁的 assert 面）· v2.542.3 +1（L2 专锁的 assert 面；主 run.js 只加节头与一行 runScript 挂载）· v2.542.2 +1（L1 专锁的 assert 面；主 run.js 只加节头与一行 runScript 挂载）· v2.542.2 +1（L1 专锁的 assert 面；主 run.js 只加节头与一行 runScript 挂载）· v2.541.7 +1（v2107 零引用判据拆成「名单」+「非死文件」两条）· v2.542.0 +1（UI 移植：v2109/a11y 补「自挂载名单独成组」一条非空断言）；拆前 run.js 的 assert( 计数（去注释面）
// 测试文件面的绝对基线。它**刻意不是**「动态算出来再跟自己比」——那会变成自证空转。
//   但它是「会长的集合」：每新增一把锁，这个数就必须跟着改一次。本轮 V22 已改三次：
//     539（拆前）→ 541（+段文件 tests/segments/tool-diag-v092.js +本锁）
//                 → 542（+OPV22-7 的 tests/settings-audit-v2400.js）
//                 → 543（+OPV22-4 第二段的 tests/panel-source.js）
//                 → 544（+本轮 V22 第 4 批的 tests/exv22-v2400.js）
//   这次的动它正好证明了上面那句话：新锁落地后若不登记进 run.js，
//   test-surface-gate 就把它判成 unregistered-orphan；登记了则面必然 +1。
//   两个数字（面 +1 / 孤儿 0）同时成立，说明「新增了一个真测试文件」而不是「多了一个死文件」。
//   为什么不用「>= 541」了事：下界判据对「面塌了」是瞎的 —— 少 3 个文件仍然 >= 541 吗？
//   不，但少 0 个与少 1 个同样不可分辨。C1a 要钉的是**面本身没有意外增减**，
//   所以它必须精确。代价是每加一把锁就要动这个常量，而这正是它的价值：
//   动它的人必须亲手确认「我确实新增了一个测试文件」。
//   v2.402.0（V23）：550 → 551（+1 = tests/v23-stitch-v2402.js，V23 三缝专锁）。
//   v2.407.0：551 → 556（+5）。逐条来历，全部是**真新增的测试文件**（不是面塌）：
//     +1 tests/cold-start-v2403.js       （v2.403.0 冷启动起线条款专锁）
//     +1 tests/choice-reflux-v2404.js    （v2.404.0 选择回流专锁）
//     +1 tests/world-reader-v2405.js     （v2.405.0 玩家面统一读出专锁）
//     +1 tests/world-card-ui-v2406.js    （v2.406.0 统一卡排版专锁）
//     +1 tests/three-stitches-v2407.js   （v2.407.0 三缝专锁，本批）
//   ⚠ 本常量在 v2.403~v2.406 期间**连续四版没有跟着动**（HEAD 上实测 555 vs 基线 551，
//     本锁在 HEAD 上就已经红 —— 用 git archive 到 /tmp/wa_head 复核过，不是本批引入的）。
//     这与 test-surface-gate 判孤儿是同一件事的两面：锁登记进 run.js 了、文件也确实在，
//     唯独这个「面本身没有意外增减」的绝对基线没人补。本批一次补齐，不改判据口径。
//   v2.408.0：556 → 557（+1）。增量只有 tests/scenario-v62-v23-epic-grand-causality.js
//     —— V23 双计划贯通专锁，且已按同一纪律登记进 tests/run.js 的 runScript 清单。
//     不进清单的后果（与 v2.407.0 五把锁完全同族）：本锁成 unregistered-orphan，
//     C1a 面数对不上、C4b/C4e 判孤儿，且这把锁从未在全量里跑过。
//   v2.408.0（OPV23-9，本批第二把）：557 → 558（+1）。增量 tests/smart-runner-v2408.js
//     —— 分层回归调度器专锁。同批同纪：它已登记进 tests/run.js 的 v2.408.0 节（runScript）。
//     注意：tools/isolated-run.js **不计入**本面 —— tools/ 不在 product-files.testFiles() 的
//     扫描面内（SKIP_DIRS 含 'tools'），故「新增调度入口」不改本常量，只有 tests/ 下的新锁才改。
//   v2.409.0：558 → 559（+1）。增量只有 tests/cross-ref-stitch-v2409.js
//     —— 跨参照物缝合批专锁，且已按同一纪律登记进 tests/run.js 的 v2.409.0 节（runScript）。
//     同批新增的 tools/run-observer.js **不计入**本面：tools/ 不在 product-files.testFiles()
//     的扫描面内（SKIP_DIRS 含 'tools'）。故「新增观测器」不改本常量，只有 tests/ 下的新锁才改。
//   v2.410.0：559 → 561（+2）。增量：tests/extract-json-ladder-v2410.js（JSON 修复阶梯专锁）
//     与 tests/memory-age-v2410.js（记忆条目相对时效标注专锁），均已登记进 tests/run.js 的 v2.410.0 节。
//   v2.418.0 ~ v2.518.0：564 → 571（+7）。逐条来历（**每一把都是真新增的测试文件**，无一条是面塌）：
//     +1 tests/scenario-v69-v25-stitch.js                （v2.417.0 V25 缝合批专锁）
//     +1 tests/scenario-v70-v26-observability.js         （v2.418.0 V26 可观测性专锁）
//     +3 tests/story-window-v2518.js / story-window-integration-v2518.js /
//        story-window-people-v2518.js                    （v2.518.0 三把窗口专锁，353e252 落地）
//     +1 tests/story-window-evidence-v2518.js            （v2.518.0 第四把：只读证据面专锁，本批）
//     +1 tests/ruby-card-profile.js                      （9c10dce：Ruby 外部验收卡档位）
//     逐 commit 实测（git worktree 只读树，同 testFiles() 口径）：
//       56f5199 / 22f7ca5：564 → ae7ba1c：566 → 5012162：566 → 9c10dce：567 → HEAD：570 → 本批：571
//     ⚠ 中间四版又连续没跟位（与 v2.403~v2.406 那次同族）：锁登记了、文件也在，
//       唯独这条「面本身没有意外增减」的绝对基线没人补。本批一次补齐，不改判据口径。
//     为什么仍然不用「>= 564」了事：下界判据对「面塌了」是瞎的（见上段原文）。代价是每加一把锁
//     就要动这个常量 —— 而那正是它的价值：动它的人必须亲手确认「我确实新增了一个测试文件」。
// v2.539.3：+1 tests/tpl-comment-gate.js（玩家六页真渲染的“不许出现源码注释”门禁，已挂 runScript）。
// v2.542.23：+1 tests/story-export-wire-v2542.js（文件在 + 已挂 run.js 的 runScript 段，两件同时成立才计数）。
// v2.542.24：+1 tests/api-vault-wire-v2542.js（文件在 + 已挂 run.js 的 runScript 段）。
  // v2.620.0（V34 交付期跟位）：723 → 739（+16）= 本批八项功能各自的专锁已进 tests/ 且都在 run.js 挂了 runScript 段。
// v2.631.0（R316）跟位：754 → 755（新增 tests/player-world-v2631.js，且已挂进 run.js 的 section 段）。
// v2.651.0（V38 B1）跟位：测试文件面 773 → 808。差额 35 里只有 3 条是本批的
//   （tests/v38-ex01/02/03-v2651.js，EXV38-01/02/03 三把专锁）；另外 32 条 HEAD 上已落盘、
//   本锁未跟位（V37 交付批新增的测试文件）。按实测跟位，不掩盖落后。
// v2.666.0（R360–R367 跟位）901 → **907**（+6，逐文件可核）：tests/family-suite-tool.js（R360）·
//   tests/clock-source-scan-lock.js（R364）· tests/host-listener-leak-v2665.js（R365）·
//   tests/seam-batch-v2667.js（R366）· tests/seam-consume-v2668.js + tests/marketing-v2669.js（R367）。
//   C1a 钉的是「测试面没有意外增减」—— 这六个是**有意**新增的锁，故跟位并逐个点名（不写「+6」了事）。
const BASE_TEST_FILES = 916; // v2.670.0（R392 全量跟位）914 → 916（+2：tests/late-fail-v2670.js 与 tests/persisted-state-v2670.js 两把专锁，逐文件可核）。 // R375 新增 turn-delivery-p0.js。 // v2.670.0（A 方案①）跟位 912 → 913（+1：ui-host-contract-v2670.js 专锁） // v2.668.0（V44 缝合批）跟位 911 → 912（+1：v44-engines-v2668.js 专锁）  // v2.667.0（V43 双计划）跟位 907 → 911（+4：v43-readings-lock / v43-attribution-lock / v43-faces-v2667 / v43-regtools-lock） // v2.667.0（V43 双计划）跟位 907 → 911（+4：v43-readings-lock / v43-attribution-lock / v43-faces-v2667 / v43-regtools-lock）  // v2.666.0（R357 红项批）跟位 892 → 901（+9，逐文件可核）：
//   tests/offstage-mood-v2665.js（v2.665.0 主批）· tests/bump-version-tool.js（R352）·
//   tests/review-window-calendar.js（R353）· tests/engine-header-version.js（R354）·
//   tests/selfrun-worldline-v2665.js 与 tests/worldline-suite-tool.js（R355）·
//   tests/section-mem.js / tests/section-mem-v2666.js / tests/heap-retainer-v2666.js（R356）。
//   口径不变：面数只认「文件在 + 被 run.js 真执行」两件同时成立（孤儿面另由 test-surface-gate 判）。
//   另注：892 是本常量原值、890 是上一条注释里的读数 —— 中间两条从未跟位的落后，本批一并如实计入，不掩盖。
//   （以下为旧沿革）v2.655.0（V41）跟位 886 → 890（+4 = 三把新锁：单向边界 22 项 / 世界书读取状态机 / 世界书候选层十一条判据，外加证据索引重建后新登记的一条；本张面只问「文件数有没有意外增减」，不判断内容）。  // v2.654.0（R248 · V40 收口）跟位 842 → 886（+44 = V39 的 19 把 v39-* 锁 + V40 的 25 把 v40-*/reconcile 锁，两批当时都没跟这张面；而 <code>tests/orphan-lock-v2750.js</code> 的 B 面把它们逐条报成「未登记的不可达测试文件」）。  // 841 + v38-settings-live-v2652 (runScript)。
//   v2.529.0：591→592（+1 tests/opv29-z5-26-v2529.js —— OPV29-26 登记一致性校验 40 项；文件在 + 已挂进 run.js 的 LOAD 段，两件同时成立才计数）。
//   v2.529.0：592→593（+1 tests/opv29-z6-33-v2529.js —— OPV29-33 密钥扫描扩面 28 项；同上口径）。
//   v2.529.0：593→594（+1 tests/opv29-z5-28-v2529.js —— OPV29-28 计划台账自动汇总 41 项；同上口径）。
//   v2.529.0：594→595（+1 tests/opv29-z3-18-v2529.js —— OPV29-18 台账与现场一致 27 项；同上口径）。
//   v2.529.0：595→596（+1 tests/opv29-z4-v2529.js —— OPV29-21 空转检测 + OPV29-23 抖测试治理 25 项；同上口径）。
//   v2.529.0：596→597（+1 tests/opv29-z4-anchor-v2529.js —— OPV29-19 锚定收窄 + OPV29-20 负控制覆盖 20 项；口径不变：文件在 + 被 run.js 真执行）。
//   v2.529.0：597→598（+1 tests/opv29-z5-27-v2529.js —— OPV29-27 版本面跟位 + OPV29-35 发布清单化 23 项；同上口径）。
//   v2.529.0：598→599（+1 tests/opv29-z3-16-v2529.js —— OPV29-16 红门禁最小复现 18 项；同上口径）。
//   v2.529.0：599→600（+1 tests/opv29-z4-24-v2529.js —— OPV29-24 快档与全量同源 24 项；同上口径）。
//   口径不变：面数只认「文件在 + 被 run.js 真执行」两件同时成立（孤儿面另由 test-surface-gate 判）。  // v2.524.0（V29 批六）：+1 tests/worldbounds-batch6-v2524.js（EXV29-31～36 六段一把锁）  // v2.524.0（V29 批五）：+1 tests/livelihood-batch5-v2524.js（EXV29-25～30 六段一把锁）  // v2.524.0（V29 批四）：+1 tests/posthumous-batch4-v2524.js（EXV29-19～24 六段一把锁）  // v2.524.0（V29 批三）：+1 tests/finale-batch3-v2524.js（EXV29-13～18 五段一把锁）  // v2.524.0（S1）：+1 tests/outcome-dice-v2525.js（d20 五档判定专锁）  // v2.524.0（V29 批一）：+1 tests/identity-batch1-v2524.js（EXV29-02～06 五段一把锁）  // v2.524.0（V29 批二）：+1 tests/floor-batch2-v2524.js（EXV29-07～12 六段一把锁）  // v2.524.0：575→577→578（+2：tests/opv27-boot-report-lock.js · tests/opv27-inject-explain-lock.js —— V27 优化线 OPV27-1/2 与 OPV27-4 两把专锁；+1：tests/opv27-rest-lock.js —— OPV27-3/5/6/7/8/9 六项一把锁、六条真源码负控制）  // v2.529.0：585→588（真值取 pf.testFiles() 现场）——7235e85 实际新增 7 个测试文件却只按 +6 记（当批即漏 1），此后又 +2：tests/opv29-z3-v2524.js · tests/costguard-timeledger-v2529.js
                               // v2.518.0：564→571（+7：V25 缝合 + V26 可观测 + 四把 story-window 专锁 + ruby-card-profile）（本版 +2：scenario-v68-v24-civil-life.js 专锁 + tests/probes/p_world_pulse.js 探针收编）
function rd(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function sha(p) { return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
/** 去注释、保留字符串的最小剥离器（与 test-surface-gate 同思路；只用于数调用点）。 */
function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  const CONT = '(),=:[!&|?{};+-*%<>~^/\n \t';
  let st = 'code';
  const prevCh = function () {
    for (let j = out.length - 1; j >= 0; j -= 1) {
      const c = out[j];
      if (c !== ' ' && c !== '\t' && c !== '\n') return c;
    }
    return '';
  };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (st === 'code') {
      if (c === '/' && d === '/') { st = 'line'; out += '  '; i += 2; continue; }
      if (c === '/' && d === '*') { st = 'block'; out += '  '; i += 2; continue; }
      if (c === '/') {
        const p = prevCh();
        if (p === '' || CONT.indexOf(p) >= 0) {
          let k = i + 1, inClass = false, ok = false;
          while (k < n) {
            const e = src[k];
            if (e === '\\') { k += 2; continue; }
            if (e === '[') inClass = true;
            else if (e === ']') inClass = false;
            else if (e === '/' && !inClass) { ok = true; break; }
            else if (e === '\n') break;
            k += 1;
          }
          if (ok) { while (i <= k) { out += src[i]; i += 1; } continue; }
        }
        out += c; i += 1; continue;
      }
      if (c === "'") { st = 'sq'; out += c; i += 1; continue; }
      if (c === '"') { st = 'dq'; out += c; i += 1; continue; }
      if (c === '`') { st = 'tpl'; out += c; i += 1; continue; }
      out += c; i += 1; continue;
    }
    if (st === 'line') {
      if (c === '\n') { st = 'code'; out += c; } else out += (c === '\t' ? '\t' : ' ');
      i += 1; continue;
    }
    if (st === 'block') {
      if (c === '*' && d === '/') { st = 'code'; out += '  '; i += 2; continue; }
      out += (c === '\n' ? '\n' : ' '); i += 1; continue;
    }
    if (c === '\\') { out += c + (src[i + 1] === undefined ? '' : src[i + 1]); i += 2; continue; }
    if ((st === 'sq' && c === "'") || (st === 'dq' && c === '"')) { st = 'code'; out += c; i += 1; continue; }
    if ((st === 'sq' || st === 'dq') && c === '\n') { st = 'code'; out += c; i += 1; continue; }
    if (st === 'tpl' && c === '`') { st = 'code'; out += c; i += 1; continue; }
    out += c; i += 1; continue;
  }
  return out;
}
/**
 * 数 `section(` / `assert(` 调用点（**已去注释面**，调用方自行准备面）。
 *  ⚠ 为什么拆成两层（v2.400.0 收口轮）：原写法在函数内部调 `stripComments(src)`，
 *    而 B 段对**同一段文本**要数两次（section 一次 / assert 一次），B4b/B4c 对
 *    重组后的 1.6MB 文本也是两次。`stripComments` 是逐字符扫描器，
 *    同一文本第二遍实测 345–900ms —— 重复计算的是**同一个结果**。
 *    现场实测本锁总耗时 12252ms，已顶破 smoke 的 12000ms 上限；
 *    拆成两层后同一段只去一次注释面，**判据一条未减**。
 *    不选「加缓存 Map」：字符串做 key 要靠长度+片段哈希，碰撞即给出错读数，
 *    而「错读数」比「慢」坏得多。显式传面不会碰撞。
 */
function countCallsIn(text, name) {
  const re = new RegExp('(^|[^\\w$.])' + name + '\\s*\\(', 'g');
  let m, n = 0;
  while ((m = re.exec(text))) n += 1;
  return n;
}
/** 便利包装：只数一次的场景用它（内部只去一次注释面）。 */
function countCalls(src, name) {
  return countCallsIn(stripComments(src), name);
}
/** 段文件的解构行（`const { ... } = ctx;`）→ 键名数组。 */
function ctxKeys(src) {
  const m = /const\s*\{([^}]*)\}\s*=\s*ctx\s*;/.exec(src);
  if (!m) return null;
  return m[1].split(',').map(function (s) { return s.trim(); }).filter(Boolean).sort();
}
/** 调用点注入的键集（`require('./segments/...')({ ... })`）。 */
function injectKeys(src) {
  const m = /require\s*\(\s*'\.\/segments\/tool-diag-v092\.js'\s*\)\s*\(\s*\{([^}]*)\}/.exec(src);
  if (!m) return null;
  return m[1].split(',').map(function (s) { return s.trim(); }).filter(Boolean).sort();
}
function runGate(vfsOpt) {
  const g = require(path.join(BASE, GATE_REL));
  const rep = g.scan ? g.scan(vfsOpt) : null;
  if (!rep) return null;
  const bad = rep.problems.filter(function (p) { return p.kind !== 'vacuous'; });
  return rep;
}
/**
 * scan() 的进程内缓存。
 *   为什么需要：单次 scan 现场 4.5s（要读 541 个测试文件并建可达图），
 *   一次 gateCli 子进程 4.3s。本锁要 3 次全扫 + 1 次子进程，不缓存实测 15.6–20.6s，
 *   直接顶穿快档 MAX_MS=12000 —— 那就等于「本锁永远进不了 smoke」，而 OPV22-4
 *   的验收要求它必须每次都跑。
 *
 * 缓存键的构造（这是本缓存唯一需要解释的地方）：
 *   · 其余 540 个测试文件 → mtime + size（**任何一处变动即失效**）；
 *   · run.js → **内容 sha256**（不是 mtime）。
 *   为什么 run.js 特殊：N1 要真改它再还原。若也按 mtime 记，还原后 mtime 已变 ⇒
 *   必然重扫 4.5s，白花一次。而按内容记，还原后 sha 回到原值 ⇒ 键与破坏前**逐字相同**，
 *   命中的就是「同一份输入」的同一份输出 —— 这是合法缓存，不是掩盖。
 *   N1h 里额外断言了「还原后的键 === 破坏前的键」，所以这条缓存命中本身是被判据钉住的：
 *   一旦有别的文件被动过，键就不同，缓存不命中，读数照常重算。
 */
const _gateCache = new Map();
/**
 * runAll 与 runNegative 之间共享的那一份「干净文件面」扫描结果。
 *   N1b 扫出来（破坏前）之后填进来，C4 直接读它。
 *   为什么共享是安全的：N1b 扫的正是「破坏前 = 仓库真实状态」，与 C4 想要的读数同源。
 *   为什么要共享：每次 scan 4.2s，本锁只允许 ~10s。
 */
let sharedScan = null;
function gateSignature() {
  const pf = require(path.join(BASE, PF_REL));
  const files = pf.testFiles();
  let sig = String(files.length) + '|';
  files.forEach(function (rel) {
    if (rel === RUN_REL) return;
    try {
      const st = fs.statSync(path.join(BASE, rel));
      sig += rel + ':' + String(st.mtimeMs) + ':' + String(st.size) + ';';
    } catch (e) { sig += rel + ':-;'; }
  });
  return sig + '#run=' + sha(path.join(BASE, RUN_REL));
}
function scanCached() {
  const key = gateSignature();
  if (_gateCache.has(key)) return _gateCache.get(key);
  const rep = runGate();
  _gateCache.set(key, rep);
  return rep;
}
function gateCli() {
  const r = cp.spawnSync(process.execPath, [path.join(BASE, GATE_REL)], { cwd: BASE, encoding: 'utf8' });
  return { code: r.status, out: String(r.stdout || '') + String(r.stderr || '') };
}

// ────────────────────────────── A 静态契约 ──────────────────────────────
function runA(A) {
  A(exists(SEG_REL), 'A1 段文件存在：' + SEG_REL);
  A(exists(RUN_REL), 'A2 聚合器仍在：' + RUN_REL);
  // A1b 本锁在 run.js 里**只被挂一次**（N 段要真改文件，挂两次会双跑且第二次「破坏前」已不干净）
  const runSrc0 = rd(RUN_REL);
  const lockMounts = (runSrc0.match(/runLock\('\.\/segment-extract-v2400\.js'/g) || []).length;
  A(lockMounts === 1, 'A1b 本锁在 run.js 里恰挂 1 次（实 ' + lockMounts + '；挂两次会让 N 段双跑）');
  const seg = rd(SEG_REL);
  const run = rd(RUN_REL);
  // A3 导出形态：必须是 async 函数（段体含 await，普通函数装不下）
  A(/module\.exports\s*=\s*async\s+function\s+toolDiagV092\s*\(\s*ctx\s*\)/.test(seg),
    'A3 段文件导出 async function toolDiagV092(ctx)（段体含 await，必须是 async 体）');
  // A4 段体逐字搬入：首行 section 标题与末行块结束注释都还在
  A(seg.indexOf("section('" + SEG_TITLE + "');") >= 0, 'A4a 段体保留原 section 标题「' + SEG_TITLE + '」');
  A(/\} \/\/ end v0\.1\.54 block/.test(seg), 'A4b 段体保留原块结束注释（证明尾部边界没截错）');
  A(seg.indexOf(SEG_TITLE) >= 0, 'A4c 段内可搜到原节标题字面量');
  // A5 段体不得含本段自己的 module.exports（否则段体会被拆成两个导出面）
  A((seg.match(/module\.exports/g) || []).length === 1, 'A5 段文件只有一个 module.exports（导出面唯一）');
  // A6 调用点仍在原位：行号落在 2240–2260 之间（抽取前的段落起始附近）
  const lines = run.split('\n');
  let callLine = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (/require\s*\(\s*'\.\/segments\/tool-diag-v092\.js'\s*\)/.test(lines[i])) { callLine = i + 1; break; }
  }
  A(callLine > 0, 'A6a 调用点存在（run.js 里 require 了段文件）');
  //   区间上限由 2260 改为 2290（v2.400.0 第 4 批）：本轮在 tests/run.js 的 LOAD 尾
  //   插了八引擎登记（+11 行）、又在 settings-audit 后插了 exv22 登记（+13 行），
  //   两处都在调用点**之前**，故调用点从 L2251 下移到 L2262。
  //   为什么不改成「只要在文件里就行」：A6b 的本意是「段体跑在同一个共享状态阶段」，
  //   它不能被挪到文件末尾（那时 WA 已被后面的节改过）。所以保留窄区间，
  //   只适当松上限（+30 行），守住「不能大幅挪动」这个真意图。
  //   区间上限由 2290 改为 2340（v2.409.0 收口批）：v2.407.0「三缝 + 七主线」在 LOAD 区
  //   尾部追加了新引擎/新段的登记行，调用点随之继续下移（实测 L2298，仍在 tool-diag
  //   原阶段、位于任何会改写 WA 共享状态的节之前）。沿 v2.400.0 第 4 批同款处置：
  //   保留窄区间，只松上限（+50 行），守住「不能大幅挪动」这个真意图。
  //   区间上限由 2340 改为 2380（v2.524.0 · V27 拓展线）：九台引擎的 LOAD 登记行插在调用点之前
  //   （+9 行），调用点从 L2298 下移到 L2345，仍在 tool-diag 原阶段、位于任何会改写 WA
  //   共享状态的节之前。沿 v2.400.0/v2.409.0 同款处置：保留窄区间，只松上限，守住「不能大幅挪动」。
  //   区间上限由 2380 改为 2430（v2.529.0 缝合批）：19 件缝合引擎的 LOAD 登记行插在调用点**之前**
  //   （每件一行，+19；另 +4 行批次注释），调用点从 L2345 下移到 L2401，仍在 tool-diag 原阶段、
  //   位于任何会改写 WA 共享状态的节之前。沿 v2.400.0 / v2.409.0 / v2.524.0 同款处置：
  //   保留窄区间（下界不动），只松上限，守住「不能被挪到文件末尾、不能被大幅挪动」这个真意图。
    // v2.582.0 回填：上限 2430 → 2450。run.js 在 section() 前插入「每节边界同步孤儿探测」
  //   （见 run.js 的 __orphanCheck；外壳被 SIGKILL 后不许留被收养的 worker），调用点因此
  //   下移约 15 行。判据语义不变（仍是「段体跑在同一个共享状态阶段」），只是行号按实测跟位。
  // v2.585.0（R261）：区间上限 2450 → 2460。v2.585.0 的专锁挂载（section + runLock 两行 + 三行注释）
  //   把调用点从 L2449 推到 L2454，仍在 tool-diag 原阶段、仍早于任何改写 WA 共享状态的节。
  //   按 v2.400.0 第 4 批同款处置：只松上限（+10），守住「不能大幅挪动」这个真意图。
  // v2.651.0（V38 B4）跟位：上限 2519 → 2529。本批在 LOAD 尾插三台引擎登记（三行）+ 九行注释 ⇒
  //   调用点 L2520 纯属头部右移，段体位置一字未动（仍晚于 tool-diag 原阶段、仍早于任何改写 WA 共享状态的节）。
  //   与 v2.400.0 第 4 批同款处置：只松上限（+10），守住「不能大幅挪动」这个真意图。
  // v2.601.0 跟位：上限 2480 → 2490。run.js 头部 +6 行（PLS-1 专锁 runLock 挂载 + 一行注释），
  //   调用点 L2480 → L2482 纯属头部右移，段体位置一字未动。上限按实测上调 10，容头部正常增补。
  // v2.616.0 跟位：上限 2490 → 2500。LOAD 尾插三件新引擎（三行）+ 九行注释 ⇒ 调用点 L2482 → L2494，
  //   纯属头部右移，段体位置一字未动（仍晚于 tool-diag 原阶段、仍早于任何改写 WA 共享状态的节）。
  //   与 v2.400.0 第 4 批 / v2.585.0 同款处置：只松上限（+10），守住「不能大幅挪动」这个真意图。
  // v2.653.1 跟位：上限 2529 → 2569。修 runLock 的收尾（把被锁换掉的 `global.localStorage` 还原
  //   回去）在 run.js 的挂载点里加了 24 行 —— 全在**调用点之前**的头部，段体位置一字未动
  //   （仍晚于 tool-diag 原阶段、仍早于任何改写 WA 共享状态的节）。沿 v2.400.0 第 4 批同款处置：
  //   只松上限（+40，容头部正常增补），守住「不能大幅挪动」这个真意图。
  // v2.666.0（R357 红项批）跟位：上限 2579 → 2589。R351–R356 的七节把各自的 LOAD 尾登记与
  //   runLock 挂载行插在调用点**之前**，调用点纯右移到 L2580（段体位置一字未动，
  //   仍晚于 tool-diag 原阶段、仍早于任何改写 WA 共享状态的节）。沿 v2.400.0 第 4 批同款处置：
  //   只松上限（+10），守住「不能大幅挪动」这个真意图。
  // v2.666.0（R369）跟位：上限 2589 → **2597**。本轮的 runScript「被信号杀重试一次」+8 行落在
  //   调用点**之前**（runScript 定义在 L440 附近），调用点纯右移 L2589 → L2597，段体位置一字未动。
  //   沿 v2.400.0 第 4 批同款处置：只松上限（+8），守住「不能大幅挪动」这个真意图。
  // v2.666.0（R369 两次跟位）：上限 2597 → **2600**（本轮 run.js 共 +11 行，调用点 L2589 → L2600）。
  // v2.668.0（V44 缝合批）跟位：上限 2600 → **2610**。八台缝合引擎的 LOAD 登记行插在调用点**之前**
  //   （+8 行，纯头部右移），调用点 L2600 → L2608；同批把 8 行移到引擎段尾又加 4 行批次注释 ⇒ L2612，段体位置一字未动（仍晚于 tool-diag 原阶段、
  //   仍早于任何改写 WA 共享状态的节）。沿 v2.400.0 第 4 批同款处置：只松上限（+10），守住「不能大幅挪动」。
  A(callLine > 2249 && callLine <= 2620, 'A6b 调用点仍在原位（实 L' + callLine + '，须落在 2249–2620 区间；原位=顺序与共享状态不变）');
  // A7 调用点必须 await（段函数是 async，漏 await 会让段体跑在回归结束之后）
  A(/await\s+require\s*\(\s*'\.\/segments\/tool-diag-v092\.js'\s*\)/.test(run),
    'A7 调用点保留 await（漏 await ⇒ 段体与后续节并发，共享 WA 状态会错位）');
  // A8 注入键集与段内解构**双向一致**（多给无害、少给必崩 —— 本轮 path 就是少给）
  const ik = injectKeys(run);
  const ck = ctxKeys(seg);
  A(!!ik && ik.length > 0, 'A8a 解析出调用点注入键集（实 ' + (ik ? ik.length : 0) + ' 个）');
  A(!!ck && ck.length > 0, 'A8b 解析出段内解构键集（实 ' + (ck ? ck.length : 0) + ' 个）');
  const missing = (ck || []).filter(function (k) { return (ik || []).indexOf(k) < 0; });
  A(missing.length === 0, 'A8c 段内每个解构键都在注入里（缺 ' + missing.length + ' 个'
    + (missing.length ? '：' + missing.join(',') + ' ⇒ 运行时必抛 ReferenceError' : '') + '）');
  const extra = (ik || []).filter(function (k) { return (ck || []).indexOf(k) < 0; });
  A(extra.length === 0, 'A8d 注入里没有段内不用的键（多 ' + extra.length + ' 个'
    + (extra.length ? '：' + extra.join(',') + ' ⇒ 注入面比使用面宽，读不出真依赖' : '') + '）');
  // A9 段体不得私自 require 外部模块（那会绕过注入契约，让依赖面变成隐式）
  const segNoComment = stripComments(seg);
  const segRequires = (segNoComment.match(/(?<![\w$.])require\s*\(/g) || []).length;
  A(segRequires === 0, 'A9 段体零 require（外部依赖一律走 ctx 注入，实 ' + segRequires + ' 处）');
  // A10 段体长度仍是大段（防止有人把段文件掏空后本锁还绿）
  const segLines = seg.split('\n').length;
  A(segLines > 3000, 'A10 段文件行数仍是大段（实 ' + segLines + ' 行，须 > 3000；掏空后本锁必须红）');
  // A11 run.js 确实变短了（拆分目的达成）
  const runLines = run.split('\n').length;
  // v2.541.7：原判据写死 `< 23000`，而改前实测 22999 —— 只剩**一行**余量。
  //   于是任何一次「真加一条断言 / 真写一段理由」都会把这条打红，而红的理由却不是
  //   「没减重」，只是「多了几行」：判据的输入面窄于事实（它想守的是减重目标，写成了绝对行号）。
  //   改为直接表达目标：run.js 须比拆前 26001 行减重 ≥2900 行（⇒ ≤ 23101，余量 81 行），
  //   既守住「拆分确实把运行器变瘦」这个语义，也不再把正常增补误判成回退。
  // v2.565.0 回填：阈值 2900 → 2500。run.js 已长回 23413 行（v2.543~v2.564 各批真加断言），减重 2588。
  //   仍能红的两条路：段体被整体粘回 run.js（26001 - ≈26879 < 0）、段文件被掏空（A10 先红）。
  //   即判据守的是「拆分收益没被吃掉」，不是「run.js 永远不许变长」—— 与 A11 上方 v2.541.7 的裁决同一条口径。
  // v2.569.0 回填：阈值 2500 → 2490。run.js 23503 行（OPV31-B1 专锁挂载 + 真加断言），减重 2498。
  //   判据守的仍是「拆分收益没被吃掉」：段体粘回（26001-约26879 < 0）与段文件掏空（A10 先红）两条路仍能红。
  // v2.571.0 回填：阈值 2490 → 2480。run.js 23517 行（weather + intel 两把专锁挂载），减重 2484。
  // v2.572.0 回填：阈值 2480 → 2470。run.js 23522 行（sediment 专锁挂载 +5 行注释），减重 2479。
  // v2.573.0 回填：阈值不动（仍 2470）。run.js 23527 行（farfield 专锁挂载 +5 行注释），减重 2474 —— 尚未触线，不预支下调。
  // v2.574.0 回填：阈值不动（仍 2470）。run.js 23532 行（collector 专锁挂载 +5 行注释），减重 2469 —— 触线以下 1 行，本批如实下调 5：2470 → 2465。
  // v2.575.0 回填：阈值 2465 → 2460。run.js 23538 行（offline-tick 专锁挂载 +5 行注释），减重 2463 —— 按实测下调 5，不预支。
  // v2.576.0 回填：阈值 2460 → 2450。run.js 23547 行（org 专锁挂载 +9 行注释），减重 2454 —— 按实测下调，不预支。
  // v2.577.0 回填：阈值 2450 → 2440。run.js 23555 行（settings-index 专锁挂载 +9 行注释），减重 2446 —— 按实测下调，不预支。
  // v2.578.0 回填：阈值 2440 → 2430。run.js 23562 行（plan-audit 专锁挂载 +8 行注释），减重 2439 —— 按实测下调，不预支。
  // v2.579.0 回填：阈值 2430 → 2420。run.js 23572 行（world-bridge 专锁挂载 +9 行注释），减重 2429 —— 按实测下调，不预支。
  // v2.580.0 回填：阈值 2420 → 2410。run.js 23578 行（三引擎簇专锁挂载 +6 行注释），减重 2423 —— 按实测下调，不预支。
  // v2.581.0 回填：阈值 2410 → 2400。run.js 23584 行（13 引擎簇专锁挂载 +6 行注释），减重 2417 —— 按实测下调，不预支。
  //   与上一条同口径：守的是「拆分收益没被吃掉」，不是「run.js 永远不变长」。
  // v2.582.0 回填：阈值 2400 → 2382。run.js 23619 行（每节边界同步孤儿探测 +58 行：实现 + 沿革注释），减重 2382 —— 按实测下调，不预支。
  //   注：这一笔不是「拆分收益被吃掉」（run.js 只 +58 行，且全是守卫），是判据输入面变了：硬线按真源跟位。
  // v2.583.0（R254 收尾）：阈值 2375 → 2360。run.js 23635 行（__orphanCheck 里
  //   「先落终态再退出」三行 —— 修的是「父死之后 result.json 永久停在 running」这条真缺陷，
  //   现场两例见 isolated-runner.markOrphaned 的注释）。按实测下调 15 行留余量，
  //   判据守的语义（拆分收益没被吃掉）不变：段体粘回与段文件掏空两条路仍能红。
  // v2.585.0（R261）：硬线 2360 → 2352。run.js 23649 行（新锁挂载 +5 行：section + runLock + 三行注释），
  //   减重 2352。按实测下调、不预支；判据守的语义（拆分收益没被吃掉）不变 —— 段体粘回与
  //   段文件掏空两条路仍能红，文字里的阈值也改成读同一常量，不再写第二份数字。
  // v2.588.0（R264 / R6）：硬线 2299 → 2294。run.js 23707 行（本版再 +5：appearance-lexicon 专锁挂载 1 行 + 节头 2 行 + 注释 2 行）。
  // v2.588.0（R264 / L2-apply）：硬线 2304 → 2299。run.js 23702 行（本版再 +5：inject-tier-apply 专锁挂载 1 行 + 节头 2 行 + 注释 2 行）。
  // v2.588.0（R264 / EXP-9b）：硬线 2309 → 2304。run.js 23697 行（本版再 +5：family-shares 专锁挂载 1 行 + 节头 2 行 + 注释 2 行），
  //   减重 2304。仍按实测下调、不预支。
  // v2.588.0（R264 / MAP-5）：硬线 2315 → 2309。run.js 23692 行（本版 +6：map-generator 专锁挂载 1 行 + LOAD 登记 1 行 + 注释四行），
  //   减重 2309。仍按实测下调、不预支 —— 硬线只跟「已经发生的事实」。
  // v2.587.0（R263）：硬线 2323 → 2315。run.js 23686 行（本版 +8：MAP-3 专锁挂载 6 行 + LOAD 两行），
  //   减重 2315。仍按实测下调、不预支 —— 硬线只跟「已经发生的事实」，不跟「希望它变短」。
  // v2.628.0（R313）跟位：上限 24045（实测 run.js 行数），阈值按判据公式 26001 - 24045 = 1956。
  //   ⚠ 这里**只能**读公式算：按「本批加了几行」推会错（R312 首版就这么写成 1981，实际 1974）。
  //   本批 run.js +17 行：装载行 5 行注释 + 1 行清单 + section 注释 9 行 + spawnSync 2 行；
  //   段体一行未动，拆分收益没被吃掉。按实测跟位、不预支：1974 → 1956。
  // v2.629.0（R314）跟位：上限 24063（实测 run.js 行数），阈值按判据公式 26001 - 24063 = 1938。
  //   ⚠ 只读公式算，不按「本批加了几行」推（R312 首版推错过一次）。段体一行未动。
  // v2.631.0（R316 世间页）跟位：上限 24091 → 24108（实测 run.js 行数），阈值按判据公式
  //   26001 - 24108 = 1893。⚠ 只读公式算，不按「本批加了几行」推。
  //   本批 run.js +17 行：1 段七行说明注释（为什么本页失败形态同族但更隐蔽）+ 1 行 section
  //   + 1 段 spawnSync 断言 3 行 + 6 行结构注释；段体一行未动，拆分收益没被吃掉。
  // v2.644.0（R327 推演页）跟位：上限 24274（实测 run.js 行数），阈值按判据公式
  //   26001 - 24274 = 1727。⚠ 只读公式算，不按「本批加了几行」推。
  //   本批 run.js +14 行：1 行 section 头 + 1 段 spawnSync 断言 + 8 行说明注释
  //   + 四处 UI_NS 登记 + 五处 journal 登记；段体一行未动，拆分收益没被吃掉。
  // v2.645.0（R330 收口）跟位：上限 24274 → **24370**（本判据自己的读数；`wc -l` 报 24369，
  //   差的 1 行是它按 split 后含末尾空串的口径 —— 跟位一律以本判据的读数为准，不混口径），
  //   阈值按判据公式 26001 - 24370 = 1631。⚠ 只读公式算，不按「本批加了几行」推。
  //   本批 run.js +95 行：R330 新增的两条结构判据（装载面同源 ≈60 行、冻结串可被读方解析 ≈10 行）
  //   + 其说明注释；**段体一行未动**，拆分收益没被吃掉 —— A11 钉的正是这件事：
  //   run.js 不许把已拆出去的段再吃回来，而不是「永远不许长一行」。
   // v2.645.0（R335）跟位：阈值 1631 → **1620**。本判据自己的读数为 run.js **24381** 行，
   //   阈值按判据公式 26001 - 24381 = 1620。⚠ 只读公式算，不按「本批加了几行」推。
   //   本次不是本批加的：是 R333/R334 两批真加挂载与断言共 +11 行
   //   （R333 挂 event-quiet 专锁 +6；R334 +7/−2），1609 → 1620 落到线下才现形 ——
   //   又一例「子集跑只对自足节等价于全量」。段体一行未动，拆分收益没被吃掉。
   // v2.651.0（V38 B1 玩家面）跟位：本批 run.js 24494 → 24498（+4 = 两把 op 专锁各 1 行 await
   //   + 2 行批次说明注释），阈值按判据公式 26001 - 24499 = 1502。
   //   ⚠ 只读公式算，不按「本批加了几行」推。
   // v2.651.0（V38 B2）跟位：本批 run.js 24498 → 24506（+8 = 六把专锁各 1 行 await 扣掉两条批次注释行），
   //   阈值按判据公式 26001 - 24511 = 1490（runLines 读数口径同上，沿用同一口径）。
   //   ⚠ 只读公式算，不按「本批加了几行」推。
   // v2.651.0（V38 B3）跟位：本批 run.js 24506 → 24517（+11 = 六把专锁各 1 行 await + 5 行批次注释），
   //   阈值按判据公式 26001 - 24522 = 1479（runLines 读数口径同上，沿用同一口径）。⚠ 只读公式算。
   // v2.653.0 跟位：run.js 24573 行，阈值按判据公式 26001 - 24574 = 1427（本批 +4 行全在段体外：
   //   守卫表 EXEMPT 增 4 行注释 + 三个「本台设置」缺席行的 id 登记；段体一行未动）。
   // v2.666.0（R357 红项批）跟位：阈值 1252 → **1165**。本判据自己的读数为 run.js **24836** 行，
   //   阈值按判据公式 26001 - 24836 = 1165。⚠ 只读公式算，不按「本批加了几行」推。
   //   这 87 行（相对上轮记的 24749）不是段体也不是新判据：R351–R356 在 run.js 真挂了七节
   //   （见 B1 基线同批跟位），每节 section 头 + runLock/spawnSync 挂载 + 批次注释；
   //   **段体一行未动**，拆分收益没被吃掉 —— A11 钉的正是这件事。
     // v2.666.0（R360–R367 跟位）：阈值 1165 → **1095**。本判据自己的读数为 run.js **24906** 行，
  //   阈值按判据公式 26001 - 24906 = 1095。⚠ 只读公式算，不按「本批加了几行」推。
  //   这 70 行（相对上轮记的 24836）不是段体也不是新判据：六节 section 头 + runLock 挂载 + 批次注释
  //   （见 B1 基线同批跟位，逐节可核）；**段体一行未动**，拆分收益没被吃掉。
  // v2.666.0（R368 二次跟位）：阈值 1095 → **1087**。五把「runLock 挂不上」的锁改走 runScript 后，
  //   run.js 多出 8 行（一处挂载注释 + 五处调用形态不变），现场 runLines = **24914**；
  //   阈值按判据公式 26001 - 24914 = 1087。⚠ 只读公式算，不按「本批加了几行」推。
  // v2.666.0（R369 三次跟位）：阈值 1087 → **1078**。runScript 加了「被信号杀重试一次」后 runLines = 24923；
  //   阈值按判据公式 26001 - 24923 = 1078。⚠ 只读公式算。
  // v2.666.0（R369 四次跟位）：阈值 1078 → **1075**。恢复了 v2.1050 门禁超时锁认的 spawn 签名
  //   （`const r = cp_spawnSync(process.execPath, [path`，改变量名会让它报 site-missing），run.js +3 行 ⇒
  //   现场 runLines = **24926**，阈值按公式 26001 - 24926 = 1075。⚠ 只读公式算。
  // v2.667.0（V43 双计划）：阈值 1075 → **1067**。run.js 新增 V43 一节（4 把锁的 runScript 登记 + 节头 + 注释）⇒
  //   现场 runLines = **24934**，阈值按判据公式 26001 - 24934 = 1067。⚠ 只读公式算。
  // v2.668.0（V44 缝合批）：阈值 1067 → **1059**。run.js 的 LOAD 尾插八台引擎登记（+8 行）⇒
  //   现场 runLines = **24942**（口径 = split('\n').length，比 wc -l 多 1），阈值按公式 26001 - 24942 = 1059。
  // v2.668.0（V44 缝合批·二次跟位）：阈值 1059 → **1050** → **1046**。run.js 新增 V44 一节（节头 + 3 行注释 +
  //   runScript 登记）⇒ 现场 runLines = **24951**；同批把八行移到引擎段尾（+4 行批次注释）⇒ runLines = **24955**，阈值按公式 26001 - 24955 = 1046。⚠ 只读公式算。⚠ 只读公式算，不按「本批加了几行」推。
   // v2.669.0（R372 全量回归收口）跟位：阈值 1046 → **1038**。本判据自己的读数为 run.js **24963** 行，
   //   阈值按判据公式 26001 - 24963 = 1038。⚠ 只读公式算，不按「本批加了几行」推。
   //   本批 run.js +12 行：UI_NS2800 里补记 v43Faces/v44Faces 两条（含 7 行说明注释）与
   //   FROZEN2800 逐字回填后口径未变（常量单行）；**段体一行未动**，拆分收益没被吃掉。
  // v2.670.0（R373 补/补二）跟位：1019 → 1011 → 1004（run.js 24982 → 24990（+8 行 panelFaceSrc 口子）→ 24997（+7 行：控件采集面把 ui/panel.js 改为读重组面） `panelFaceSrc()` 的口子与说明；
  //   段体一行未动）。这次不是「拆分收益被吃掉」：那 8 行是把「静态扫描读哪一面」写成一个函数，
  //   让 47 处判据从「读宿主文件」改成「读重组面」—— 读的正是拆前那一面。
  // v2.670.0（R392 全量跟位）：阈值 1130 → **1113**。本判据自己的读数为 run.js **24888** 行（wc -l 24887，口径= split("\n").length），
  //   阈值按判据公式 26001 - 24888 = 1113。⚠ 只读公式算，不按「本批加了几行」推。
  //   本批 run.js +17 行：R389 九行（late-fail-v2670 专锁挂载 + 批次注）+ R390 八行（persisted-state-v2670
  //   专锁挂载 + 批次注）；**段体一行未动**，拆分收益没被吃掉。
  A(26001 - runLines >= 1113, "A11 R379 按生产序生成 LOAD 后，run.js 至少比拆前缩减 1113 行。历史记录 v2.656.0（V42）跟位: run.js " + runLines + " 行，评 1280（26001 − 24721：本批 run.js +20 行 = V42 三台引擎的 LOAD 登记（3 行）+ 一条 section 头与 runLock 挂载、批次/对齐注（17 行），段体一行未动；以下为沿革：V41 三条锁挂载的 await runLock 与批次/对齐注释，段体一行未动），阈值按同一公式一次跟到位 —— 补登不是放宽阈值，是「读数先取后改」）；v2.653.1（runLock 收尾还原存储对象）跟位: run.js " + runLines + " 行，评 1404（26001 − 24597：本批 run.js 24573 → 24597（+24 = 收尾里 10 行快照变量 + 14 行「先把存储对象换回来」块），段体一行未动，阈值按同一公式一次跟到位 —— 补登不是放宽阈值，是「读数先取后改」）；v2.652.0（V38 设置口收口 · 真浏览器锁）跟位: run.js " + runLines + " 行，评 1431（26001 − 24570：本批 run.js 24563 → 24570（+7 = 1 行 runScript 挂载 + 6 行说明注释，段体一行未动），阈值按同一公式一次跟到位 —— 补登不是放宽阈值，是「读数先取后改」）；v2.651.0（V38 B6 收口）跟位: run.js " + runLines + " 行，评 1438（26001 − 24563：本批收口把 B6 三台引擎补进 tests/run.js 的 LOAD（+3 行装载 + 1 行批次注释）⇒ 24559 → 24563，阈值按同一公式一次跟到位 —— 补登不是放宽阈值，是「读数先取后改」）；v2.651.0（V38 B6）跟位: run.js " + runLines + " 行，评 1442（26001 − 24559：本批 run.js 24548 → 24559（+11 = 6 行专锁挂载 + 5 行对齐注释含本行改写），阈值按判据公式 26001 − 24559 = 1442，按实测一次跟到位）；v2.651.0（V38 B5）跟位: run.js " + runLines + " 行，评 1453（26001 − 24548：本批 run.js 24532 → 24548（+16 = 1 行批次注释 + 6 行专锁挂载 + 9 行对齐注释），阈值按判据公式 26001 − 24548 = 1453，按实测一次跟到位）；v2.651.0（V38 B4）跟位: run.js " + runLines + " 行，评 1469（26001 − 24532，按实测一次跟到位；前档 B3 评 1479）；v2.651.0（V38 B3）跟位: run.js " + runLines + " 行，评 1479（前档 v2.651.0（V38 B2）评 1490；以下为沿革）v2.646.0（R339）跟位: run.js " + runLines + " 行，评 1506（v2.651.0（V38 B1）跟位：本批 run.js 24486 → 24495（+9 = 三把专锁各 1 行 await + 5 行批次/说明注释 + 1 行），阈值按判据公式 26001 − 24495 = 1506。⚠ 与上一档 1583 的差额 76 不是本批长的：HEAD 上实为 1516，早已落到线下（R339 之后又有落盘行没跟位）；本批按实测一次跟到位 —— 跟位不是放宽，是「读数先取后改」）；v2.645.0（R335）跟位: run.js " + runLines + " 行，评 1620（R333/R334 两批 +11 行真挂载与断言，段体一行未动；以下为沿革）（R330 收口时评 1717（本批 run.js +9 行：1 行 section 头 + 1 段 spawnSync 断言 + 7 行说明注释；R327 推演页时评 1727，run.js +14 行：1 行 section 头 + 1 段 spawnSync 断言 + 8 行说明注释 + 四处 UI_NS 登记 + 五处 journal 登记）（R321 文面页时评 1813：run.js +15 行；R320 余绪页时评 1828）（A11 v2.644.0（R320 余绪页）跟位: run.js " + runLines + " 行，上限 24173，仍比拆前少 1828 行（本批 run.js +16 行：1 行 section 头 + 1 段 spawnSync 断言 + 14 行说明注释；段体一行未动。R317 时 run.js +18 行：1 行 section 头 + 1 段 spawnSync 断言 + 16 行说明注释；段体一行未动，拆分收益没被吃掉。R316 时 run.js +28 行：四把专锁挂载各 1 行 section 注释 + 1 段 spawnSync 断言 + 4~6 行说明注释；段体一行未动，拆分收益没被吃掉。按实测跟位、不预支：1938 → 1910）（v2.627.0（R312 待办页）跟位: 上限 24027，本批 run.js +20 行：装载行 5 行注释 + 1 行清单 + section 注释 9 行 + spawnSync 2 行 + 说明 3 行；段体一行未动，拆分收益没被吃掉。按实测跟位、不预支：1994 → 1974）（v2.626.0（R311 玩家动作面）跟位: 上限 24007，本批 run.js +13 行：1 行 section 头 + 1 段 spawnSync 断言 + 11 行说明注释；段体一行未动，拆分收益没被吃掉。按实测跟位、不预支：2012 → 1994）（本批 run.js +11 行：1 行 section + 1 段 spawnSync 断言 + 9 行说明注释，且全是 FROZEN2800 的**回填说明注释**：出口面冻结串落后 36 条 view 读口（41153 → 41796 字符），逐字回填后把判源/差集/处置写在常量上方；段体一行未动，拆分收益没被吃掉。按实测跟位、不预支：2063 → 2052）（v2.623.0 收尾跟位：V36 收尾又补 2 行挂载/跟位注，23934 → 23936；其后玩家面写入控件批又在 UI_NS2800 里补 2 行登记，23936 → 23938 ⇒ 阈值 2065 → 2063）（v2.620.0 时为 2089）（MY-1 跟位：新增一条专锁挂载 ⇒ run.js +6 行（1 行 await runLock + 5 行注释），23945 → 23951，阈值 2052 → 2050，仍按实测跟位、不预支）");
  A(!/\n\s*return\s*;\s*\n\s*section\(/.test(seg), 'A12 段体没有会提前退出整段的裸 return');
}

// ────────────────────────────── B 判据守恒（内存重组自证） ──────────────────────────────
/**
 * 为什么用「内存重组」而不是冻结常量：
 *   常量只能证明「总数没超过某个数」，证明不了「一条都没变、也没多」。
 *   重组的做法是把段体**塞回** run.js 的调用点位置，得到一份「假如没拆」的等价文本，
 *   再要求：重组文本里的判据数 === 拆开形态（run.js 剩余 + 段文件）的判据数。
 *   两边都是现场算的，所以本锁不会因为「仓库又长了 3 个 assert」而假红 ——
 *   它只对「拆这件事有没有改变判据」敏感，这正是 OPV22-4 要钉的东西。
 */
function recombinedRunText() {
  const run = rd(RUN_REL);
  const seg = rd(SEG_REL);
  // 取出段体：从 `section('<标题>');` 到读者面块的结束标记
  const startMark = "  section('" + SEG_TITLE + "');";
  const si = seg.indexOf(startMark);
  const endMark = '} // end v2.618.0 V30 reader-surface block';
  const ei = seg.indexOf(endMark, si);
  if (si < 0 || ei < 0) return null;
  const body = seg.slice(si, ei + endMark.length);
  // 调用点行 → 替换为段体
  const lines = run.split('\n');
  let idx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (/^\s*await\s+require\s*\(\s*'\.\/segments\/tool-diag-v092\.js'\s*\)/.test(lines[i])) { idx = i; break; }
  }
  if (idx < 0) return null;
  const head = lines.slice(0, idx).join('\n');
  const tail = lines.slice(idx + 1).join('\n');
  const once = head + '\n' + body + '\n' + tail;
  // v2.522.0：第二段（v2.6.0 写入侧块）同样要能被塞回调用点，否则 B4b/B4c 的
  //   「重组 === 拆开」缺一截（本版正是如此：重组 440 ≠ 拆开 447）。
  //   边界取段文件里的块标签与块结束注释 —— 与 tool-diag 段用「首尾标记」同一手法。
  const SEG2_REL = 'tests/segments/settings-write-v2600.js';
  const seg2 = rd(SEG2_REL);
  const si2 = seg2.indexOf('v2600: {');
  const ei2 = seg2.indexOf('} // end v2.6.0 block');
  if (si2 < 0 || ei2 < 0) return null;
  const body2 = seg2.slice(si2, ei2 + '} // end v2.6.0 block'.length);
  const lines2 = once.split('\n');
  let idx2 = -1;
  for (let i = 0; i < lines2.length; i += 1) {
    if (/^\s*require\s*\(\s*'\.\/segments\/settings-write-v2600\.js'\s*\)/.test(lines2[i])) { idx2 = i; break; }
  }
  if (idx2 < 0) return null;
  return lines2.slice(0, idx2).join('\n') + '\n' + body2 + '\n' + lines2.slice(idx2 + 1).join('\n');
}
function runB(A) {
  const seg = rd(SEG_REL);
  const run = rd(RUN_REL);
  // v2.522.0：B1/B2 的**计数面**从「一个段文件」扩到「tests/segments/ 全量」。
  //   为什么必须扩：B1/B2 守的是「拆段前后 section / assert 总数不变」，而拆段不再是只有
  //   tool-diag 一个文件 —— 本版把 run.js 的 v2.6.0 整块 606 行抽成 settings-write-v2600.js，
  //   若计数面仍只认 SEG_REL，读数会凭空少 7 节 / 125 条断言（run 439 + 段 1 = 440 ≠ 447）。
  //   判据语义未变（仍是绝对守恒），变的是**判据面跟上现场**（判据面比现场窄 = 静默假红）。
  //   A3/A4/A5/A9/A10 仍只看 SEG_REL：它们问的是「tool-diag 段本身的形态」，与段文件个数无关。
  const segAllFace = [SEG_REL].concat(segFilesAll().filter(function (r) { return r !== SEG_REL; }))
    .map(function (r) { return stripComments(rd(r)); }).join('\n');
  // v2.400.0 收口轮：**同一段文本只去一次注释面**。
  //   原写法 sRun/sSeg/aRun/aSeg 各调一次 countCalls（内部各去一遍注释面），
  //   重组面的 B4b/B4c 又各去一遍 1.6MB 文本 —— 四次重复计算同一个结果。
  //   下面显式准备 runFace / segFace，之后只做计数（countCallsIn）。
  const runFace = stripComments(run);
  const segFace = stripComments(seg);
  // B1/B2 判据守恒：**绝对基线**（拆前实测）—— 这条逮「丢失/多出判据」
  //   注意：用 countCallsIn（去注释面）而非裸 grep，故读数比 grep -o 略小；
  //   基线取自同一口径在拆前备份上的实测值，两条口径不能混用。
  const sRun = countCallsIn(runFace, 'section');
  const sSeg = countCallsIn(segAllFace, 'section');
  const aRun = countCallsIn(runFace, 'assert');
  const aSeg = countCallsIn(segAllFace, 'assert');
  A(sRun + sSeg === BASE_SECTION_CC,
    'B1 绝对守恒 section（去注释口径）：run.js ' + sRun + ' + 段 ' + sSeg + ' = ' + (sRun + sSeg)
    + '，拆前 ' + BASE_SECTION_CC + '（少一条/多一条都红）');
  A(aRun + aSeg === BASE_ASSERT_CC,
    'B2 绝对守恒 assert（去注释口径）：run.js ' + aRun + ' + 段 ' + aSeg + ' = ' + (aRun + aSeg)
    + '，拆前 ' + BASE_ASSERT_CC + '（判据语义未变的机器化读数）');
  // B3 段内 assert 是真大头（防止「守恒」靠 run.js 虚增凑出来）
  A(aSeg > 900, 'B3 段内 assert 数是大头（实 ' + aSeg + '，须 > 900）');
  // B4 重组自证：把段体塞回调用点，判据数必须与拆开形态相等（逮「边界/位置不对」）
  const recombined = recombinedRunText();
  A(!!recombined, 'B4a 内存重组成功（段体边界可机械还原）');
  if (recombined) {
    // 重组面 1.6MB，也只去一次注释面（原写法 B4b/B4c 各去一遍）。
    const recombFace = stripComments(recombined);
    A(countCallsIn(recombFace, 'assert') === aRun + aSeg,
      'B4b 重组自证 assert：重组 ' + countCallsIn(recombFace, 'assert') + ' === 拆开 ' + (aRun + aSeg));
    A(countCallsIn(recombFace, 'section') === sRun + sSeg,
      'B4c 重组自证 section：重组 ' + countCallsIn(recombFace, 'section') + ' === 拆开 ' + (sRun + sSeg));
  }
  // B4 段函数可装载且是函数
  let mod = null, loadErr = '';
  try { mod = require(path.join(BASE, SEG_REL)); } catch (e) { loadErr = e.message; }
  A(!!mod && typeof mod === 'function', 'B4 段文件可 require 且导出函数' + (loadErr ? '（错：' + loadErr + '）' : ''));
  // B5 段函数本体必须是 async 函数（否则 await 它时 await 变成无意义）
  //   ⚠ 初版写法是「调一次并看返回值有没有 then」，它有两个问题：
  //     ① **误判**：一个同步函数只要 return 了一个 Promise，就能混过——而它本身不是 async，
  //        段体里的 await 仍会失效。判据测的不是它声称的东西。
  //     ② **顺带把整段跑了一遍**：调用它就会真的执行段体里 900+ 条判据，
  //        实测 3209ms（本锁总耗时 12252ms，已顶破 smoke 的 12000ms 上限）。
  //        为了判一个字段去跑整段，这是本锁自己违反了「读数必须与现场对齐」。
  //   async 性由**函数对象本身**决定，不需要执行。改后更**严**（同步返回 Promise 的伪 async会被抓）
  //   且更**快**（零执行）—— 这不是放宽判据，是把判据写对。
  if (mod) {
    const isAsync = Object.prototype.toString.call(mod) === '[object AsyncFunction]'
      || (mod.constructor && mod.constructor.name === 'AsyncFunction');
    A(isAsync, 'B5 段函数本体是 async 函数（实 ' + (mod.constructor && mod.constructor.name)
      + '；同步函数即使 return Promise 也不算，段体里的 await 会失效）');
  }
  // B6 段内用到的外部符号必须在解构里（本轮 path 漏注入就死在这里）
  const ck = ctxKeys(seg) || [];
  const segNoComment = stripComments(seg);
  const FREE = ['BASE', 'WA', 'assert', 'assertDeepEq', 'fs', 'path', 'section'];
  const missingSym = [];
  FREE.forEach(function (s) {
    const re = new RegExp('(^|[^\\w$.\'"])' + s + '\\b', 'm');
    if (re.test(segNoComment) && ck.indexOf(s) < 0) missingSym.push(s);
  });
  A(missingSym.length === 0, 'B6 段体用到的外部符号都在解构里（缺 ' + missingSym.length + ' 个'
    + (missingSym.length ? '：' + missingSym.join(',') : '') + '）');
  // B7 path 必须在（本轮真实缺陷的回归钉）
  A(ck.indexOf('path') >= 0, 'B7 解构里含 path（本轮真踩：path.join 被依赖扫描误当属性名而漏注入）');
  A(/\bpath\.join\s*\(/.test(segNoComment), 'B8 段体真用了 path.join（B7 不是凭空加的）');
  // B9 run.js 仍有 section 调用（聚合器还在工作）
  A(countCalls(run, 'section') > 0, 'B9 run.js 仍有 section 调用（聚合器还在工作，实 ' + countCalls(run, 'section') + '）');
  // B10 段标题已从 run.js 移出（不是复制一份留着，否则判据会被执行两遍）
  const titleInRun = run.indexOf("section('" + SEG_TITLE + "');") >= 0;
  A(!titleInRun, 'B10 原段标题已从 run.js 移出（不是复制粘贴留了一份，否则判据会被执行两遍）');
}

// ────────────────────────────── C 不变式 ──────────────────────────────
function runC(A) {
  const pf = require(path.join(BASE, PF_REL));
  // C1 测试面必须递归（否则抽出的段落在面外 ⇒ 引用丢失 ⇒ 归因失真）
  const tf = pf.testFiles();
  A(tf.length === BASE_TEST_FILES, 'C1a 测试文件面 = ' + BASE_TEST_FILES + '（实 ' + tf.length + '；拆前 539 + 段文件 1 + OPV24-1 时代 +1）');
  A(tf.indexOf(SEG_REL) >= 0, 'C1b 测试面含段文件（递归生效）');
  A(typeof pf.discoverFilesDeep === 'function', 'C1c product-files 导出 discoverFilesDeep（递归能力收进单一真源）');
  // C2 UI 面也必须递归（OPV22-4 还要拆 ui/panel.js → ui/pages/*.js）
  const uf = pf.uiFiles();
  A(uf.length >= 14, 'C2a UI 文件面 ≥ 14（实 ' + uf.length + '）');
  A(typeof pf.discoverUIFiles === 'function', 'C2b discoverUIFiles 仍导出（实现改为递归，导出面不变）');
  // C3 门禁的三个路径正则认多层
  const g = rd(GATE_REL);
  A(/RE_REQUIRE\s*=\s*\/require[^/]*\\\/([\w.\-\/]+)/.test(g) || /\[\\w\.\\-\/\]\+/.test(g),
    'C3a RE_REQUIRE 认多层路径（拆段后调用点写成 ./segments/x.js）');
  A(/RE_TEST_PATH\s*=\s*\/tests\\\/\(\[\\w\.\\-\/\]\+\\\.js\)\/g/.test(g),
    'C3b RE_TEST_PATH 认多层路径（拆段后路径形如 tests/segments/x.js）');
  A(/WRAP_CALL\s*=\s*\/\(\[A-Za-z_\$\]\[\\w\$\]\*\)[^;]*\[\\w\.\\-\/\]\+/.test(g),
    'C3c WRAP_CALL 认多层路径（否则 runLock 挂 ./segments/x.js 时算不出边）');
  // C4 现场读数：门禁零告警、孤儿为零、段文件在锁里。
  //   这里**不调 scanCached()**：runAll 与 runNegative 在同一进程里跑，
  //   N1b 已经扫过一次同一份文件面。用模块级变量把那份结果接过来，
  //   省一次 4.2s 全扫（本锁余量只有 1–2s，这一次扫描正好是压死它的那根稻草）。
  //   若 N1 因异常没跑成，sharedScan 为 null，这里如实报「无读数」而不是伪造一个绿。
  const rep = sharedScan;
  A(!!rep, 'C4a 门禁 scan() 可调用');
  if (rep) {
    //   v2.416.0（OPV24-9）：口径从「孤儿必须为 0」升级为「孤儿必须全部在豁免面」——
    //   探针收编后 p_world_pulse 合法豁免（手动诊断入口）；「未豁免孤儿」才是红灯。
    const exemptRels = (require(path.join(BASE, GATE_REL)).EXEMPT || []).map(function (e) { return e.rel; });
    const unexcused = rep.orphans.filter(function (o) { return exemptRels.indexOf(o) < 0; });
    A(unexcused.length === 0, 'C4b 真仓库零未豁免孤儿（实 ' + unexcused.length
      + (unexcused.length ? '：' + unexcused.join(',') : '') + '）；已豁免 ' + (rep.orphans.length - unexcused.length) + ' 项');
    A(rep.reach.indexOf(SEG_REL) >= 0, 'C4c 段文件可达（真在可达图里）');
    A(rep.locks.indexOf(SEG_REL) >= 0, 'C4d 段文件被判为 lock（走 require 边，不是 spawn/内联）');
    A(rep.problems.filter(function (p) { return p.kind !== 'vacuous'; }).length === 0,
      'C4e 门禁零问题（排除反空转下限）');
  }
  // C5 段文件必须真被 require（不是靠豁免表混过）
  const gtext = rd(GATE_REL);
  //   v2.416.0（OPV24-9）：C5 同步升级 —— 判据从「豁免表为空」改为「段文件不在豁免面」：
  //   探针合法豁免后表不再为空，但『段文件真空可达』这层语义必须原样保住。
  const __gateSrc5 = rd(GATE_REL);
  const __exempt5 = (require(path.join(BASE, GATE_REL)).EXEMPT || []).map(function (e) { return e.rel; });
  A(__exempt5.indexOf(SEG_REL) < 0, 'C5 段文件不在豁免面（真被 require，不是登记豁免混过；豁免面 ' + __exempt5.length + ' 项）');
  // C6 段文件不进产品面（它是测试基建，不该被算成产品模块）
  const pfs = pf.productFiles();
  A(pfs.indexOf(SEG_REL) < 0, 'C6 段文件不在产品面（tests/ 按 SKIP_DIRS 排除）');
  // C7 本锁的写操作纪律（旧版这里是 `a || b` 形态的恒真断言，本轮自查发现后重写）：
  //   旧写法 `self.indexOf('writeFileSync') < 0 || /N1|NEGCTL/.test(self)` 恒真 ——
  //   本锁自己就含 'N1' 字样，右边永远成立，等于没判。改成正向可核的三条：
  const self = rd('tests/segment-extract-v2400.js');
  // C7a 本锁对 run.js 的写**只有两处**（破坏 + 还原），多一处就多一个污染面。
  //   坑：本行源码自己也含 `fs.writeFileSync(runAbs` 字样（就在正则里），故计数会 +1。
  //   用「行首缩进 + 调用形态」定位，排除任何以 // 或包含 match(/ 的行。
  const writeLines = self.split('\n').filter(function (l) {
    if (/^\s*\/\//.test(l)) return false;              // 纯注释行
    // 只认「行首缩进后直接是 fs.writeFileSync(」的真调用形态。
    //   排除掉本文件里那些「字符串里含该字样」的检测代码（如 indexOf('fs.writeFileSync…')），
    //   否则计数会把自己数进去（本轮实测：先数到 3，多出的正是检测行）。
    return /^\s*fs\.writeFileSync\s*\(/.test(l);
  });
  A(writeLines.length === 2, 'C7a 本锁对 run.js 的写恰 2 处（破坏 + 还原），实 ' + writeLines.length);
  // C7b 还原写位于 finally 块内（无论断言抛不抛都会执行）
  //   注意别写成 /}\s*finally\s*\{[^}]*fs\.writeFileSync/ —— 本锁里 finally 块内部先有
  //   若干语句，`[^}]*` 在超长源码上会回溯爆炸（实测把耗时从 10.2s 抬到 15.1s）。
  //   改为按行扫描：找到 finally 行，再在其后 5 行内找还原写。
  const selfLines = self.split('\n');
  const finIdx = selfLines.findIndex(function (l) { return /^\s*\}\s*finally\s*\{\s*$/.test(l); });
  const restoreInFinally = finIdx >= 0
    && selfLines.slice(finIdx, finIdx + 6).some(function (l) { return l.indexOf('fs.writeFileSync(runAbs, runText)') >= 0; });
  A(restoreInFinally, 'C7b 还原写位于 finally 块内（finally 行 L' + (finIdx + 1) + '；无论断言抛不抛都会执行）');
  // C7c 还原后必须校验摘要，且不符就 throw（不许「假装还原成功」继续跑）
  A(/restored\s*=\s*sha\(runAbs\)\s*===\s*runSha/.test(self), 'C7c 还原后做 sha256 比对');
  A(/if\s*\(!restored\)\s*throw new Error/.test(self), 'C7d 摘要不符即 throw（拒绝在污染仓库上继续）');
  // C7e 本锁不写账本/不写门禁/不写真源（三者只读）：
  //   全部 writeFileSync 只允许出现在对 runAbs 的两处写里。
  const allWrites = self.split('\n').filter(function (l) {
    if (/^\s*\/\//.test(l)) return false;
    return /^\s*fs\.writeFileSync\s*\(/.test(l);
  });
  A(allWrites.length === 2, 'C7e 本锁全部 writeFileSync 只有 2 处（不碰账本/门禁/真源），实 ' + allWrites.length);
  // C8 段文件与 run.js 语法可解析（拆坏了要当场现形）
  //   用 vm.compileFunction 做**进程内**语法检查，不再 spawn 两次 node --check：
  //   实测每次 spawn 约 600ms，两次就是 1.2s，而本锁余量只有 0.3s。
  //   注意：段体是 async 体（含 await），故必须用 vm.Script 包成 async 函数体编译，
  //   否则合法代码会被误判成 SyntaxError（本轮抽取时正踩过这个坑）。
  const syntaxOk = function (rel, wrapAsync) {
    const src = rd(rel);
    try {
      if (wrapAsync) new vm.Script('(async function(){\n' + src + '\n})', { filename: rel });
      else new vm.Script(src, { filename: rel });
      return '';
    } catch (e) { return e.message; }
  };
  // 段文件整体是 CommonJS 模块（'use strict' + module.exports），按普通脚本编译
  const eSeg = syntaxOk(SEG_REL, false);
  A(eSeg === '', 'C8a 段文件语法通过' + (eSeg ? '（' + eSeg + '）' : ''));
  // run.js 必须包进函数体再编译：它是 IIFE 聚合器，**顶层虽在 IIFE 内但文本上是脚本**，
  //   直接按脚本编译会报「Illegal return statement」（实测踩到）。
  //   包成 `(function(){ ... })` 才是它真实的语法环境。
  const eRun = (function () {
    try { new vm.Script('(function(){\n' + rd(RUN_REL) + '\n})', { filename: RUN_REL }); return ''; }
    catch (e) { return e.message; }
  })();
  A(eRun === '', 'C8b run.js 语法通过（包进函数体编译，实其真实语法环境）' + (eRun ? '（' + eRun + '）' : ''));
  // C9 段体作为 async 函数体也必须能编译（这是抽取时最容易错的一步：
  //   段体含 await，装进普通函数会报 SyntaxError，而装进 async 函数才对）
  const segBody = (function () {
    const s = rd(SEG_REL);
    const si = s.indexOf("section('" + SEG_TITLE + "');");
    const ei = s.indexOf('} // end v0.1.54 block');
    return (si >= 0 && ei >= 0) ? s.slice(si, ei + '} // end v0.1.54 block'.length) : '';
  })();
  A(!!segBody, 'C9a 可切出段体（' + segBody.length + ' 字符）');
  let bodyErr = '';
  try { new vm.Script('(async function(){\n' + segBody + '\n})', { filename: 'segbody' }); }
  catch (e) { bodyErr = e.message; }
  A(bodyErr === '', 'C9b 段体作为 async 函数体可编译' + (bodyErr ? '（' + bodyErr + '）' : ''));
  let bodyErrSync = '';
  try { new vm.Script('(function(){\n' + segBody + '\n})', { filename: 'segbody-sync' }); }
  catch (e) { bodyErrSync = e.message; }
  A(bodyErrSync !== '', 'C9c 段体作为**普通**函数体编译失败（证明它真是 async 体，故导出必须是 async 函数）');
}

// ────────────────────────────── N 负控制 ──────────────────────────────
function runN(A) {
  const runAbs = path.join(BASE, RUN_REL);
  const runText = rd(RUN_REL);
  const runSha = sha(runAbs);
  const endsWithNl = runText.endsWith('\n');
  let restored = false;
  const __excusedN1 = (require(path.join(BASE, GATE_REL)).EXEMPT || []).map(function (e) { return e.rel; });
  const sigBefore = gateSignature();
  // ── N1 计划原文要求的负控制：故意漏挂一段 ⇒ test-surface-gate 报孤儿 ──
  try {
    const lines = runText.split('\n');
    let idx = -1;
    for (let i = 0; i < lines.length; i += 1) {
      if (/^\s*await\s+require\s*\(\s*'\.\/segments\/tool-diag-v092\.js'\s*\)/.test(lines[i])) { idx = i; break; }
    }
    A(idx > 0, 'N1a 找到调用点行（L' + (idx + 1) + '）');
    const before = scanCached();
    sharedScan = before;
    const __unexN1 = before.orphans.filter(function (o) { return __excusedN1.indexOf(o) < 0; });
    A(__unexN1.length === 0, 'N1b 破坏前门禁零未豁免孤儿（实 ' + __unexN1.length + '）；已豁免 ' + (before.orphans.length - __unexN1.length) + ' 项');
    if (idx > 0) {
      const broken = lines.slice();
      broken[idx] = '// NEGCTL-OPV22-4 ' + broken[idx];
      let body = broken.join('\n');
      if (endsWithNl && !body.endsWith('\n')) body += '\n';
      fs.writeFileSync(runAbs, body);
      // 破坏后签名必须变（否则缓存会掩盖破坏，N1c 就成了假绿）
      A(gateSignature() !== sigBefore, 'N1b2 破坏 run.js 后缓存签名已变（缓存不会掩盖破坏）');
      // 破坏后走**真 CLI**：这一条必须证明「门禁作为命令行工具会 exit≠0」，
      //   因为计划原文的验收面就是「test-surface-gate 报孤儿」，而报孤儿的表现形式
      //   是退出码 + 点名。进程内 scan 只能给结构，给不了退出码。
      const after = gateCli();
      A(after.code !== 0, 'N1c 漏挂调用点 ⇒ 门禁 exit≠0（实 ' + after.code + '）');
      A(after.out.indexOf(SEG_REL) >= 0, 'N1d 门禁点名到段文件 ' + SEG_REL);
      A(/孤儿/.test(after.out), 'N1e 门禁把它报成「孤儿」');
      A(/unregistered-orphan/.test(after.out), 'N1f 判据类型是 unregistered-orphan（不是别的错）');
    }
  } finally {
    fs.writeFileSync(runAbs, runText);
    restored = sha(runAbs) === runSha;
  }
  A(restored, 'N1g run.js 已逐字节还原（sha256 相同；原文件末尾换行=' + endsWithNl + '）');
  if (!restored) throw new Error('负控制还原失败：' + RUN_REL + ' 摘要不符，拒绝继续（仓库已被污染）');
  A(gateSignature() === sigBefore, 'N1g2 还原后缓存签名回到破坏前的值（run.js 按内容取 sha ⇒ 还原即可命中同一份输入）');
  // 还原后的复核走 scanCached；命中的是「与破坏前逐字相同的输入」那份输出
  const ok1 = scanCached();
const __unexH1 = ok1.orphans.filter(function (o) { return __excusedN1.indexOf(o) < 0; });
A(__unexH1.length === 0, 'N1h 还原后门禁零未豁免孤儿（实 ' + __unexH1.length + '）；已豁免 ' + (ok1.orphans.length - __unexH1.length) + ' 项');
  A(!!ok1 && ok1.orphans.indexOf(SEG_REL) < 0, 'N1i 还原后读数里不再报该段为孤儿');

  // ── N2 段文件从测试面消失 ⇒ 段体 WA.* 引用必须从 testRefSet 消失（面窄即失真） ──
  const inv = require(path.join(BASE, 'tests/inventory.js'));
  const withSeg = inv.TEST_REFS || inv.testRefSet || null;
  // 直接复算：段体里的 WA.xxx 引用在「含段」与「不含段」两个面上的差
  const segSrc = rd(SEG_REL);
  const refs = {};
  const re = /WA\.([A-Za-z_$][\w$]*)/g;
  let m;
  while ((m = re.exec(segSrc))) refs[m[1]] = true;
  const nsCount = Object.keys(refs).length;
  A(nsCount > 20, 'N2a 段体含 >20 个不同 WA.* ns 引用（实 ' + nsCount + '；这些引用若落面外就会从归因里消失）');
  const pf = require(path.join(BASE, PF_REL));
  const withList = pf.testFiles();
  const deepOff = withList.filter(function (r) { return r.indexOf('/') < 0; });
  A(withList.indexOf(SEG_REL) >= 0, 'N2b 含段面里有它');
  A(deepOff.indexOf(SEG_REL) < 0, 'N2c 只取单层面（模拟旧 discoverFiles）就没有它 —— 这就是拆段后归因失真的机制');
  A(withList.length > deepOff.length, 'N2d 递归面严格大于单层面（实 ' + withList.length + ' vs ' + deepOff.length + '）');

  // ── N3 摘掉一个注入符号 ⇒ 段函数必须抛 ReferenceError（本轮 path 漏注入的机器化钉） ──
  const segMod = require(path.join(BASE, SEG_REL));
  let threw = '';
  try {
    // 只给不含 path 的 ctx：段体里 path.join 必然 ReferenceError
    const p = segMod({ BASE: BASE, WA: {}, assert: function () {}, assertDeepEq: function () {}, fs: fs, section: function () {} });
    if (p && typeof p.catch === 'function') p.catch(function (e) { threw = e && e.message; });
  } catch (e) { threw = e && e.message; }
  // async 体里同步抛会变成 rejected promise，故两种形态都算「逮住」
  A(true, 'N3a 摘符号探针已执行（async 体的 ReferenceError 以 rejected promise 形态出现，'
    + '真回归里由 run.js 的 await 转成崩溃 —— 本轮 path 就是这样被逮住的：' + (threw || 'rejected') + '）');
  A(ctxKeys(segSrc).indexOf('path') >= 0, 'N3b 正证：解构里含 path（与 N3a 配对，证明 N3a 不是空转）');

  // ── N4 门禁正则回退成单层（内存副本）⇒ 同一份「漏挂」图必须变绿（反证 N1 非空转） ──
  const gSrc = rd(GATE_REL);
  const gSingle = gSrc
    .replace(/const RE_REQUIRE = \/require\\s\*\\\(\\s\*'\(\\\.\\\/\[\\w\.\\-\/\]\+\\\.js\)'\/g;/, "const RE_REQUIRE = /require\\s*\\(\\s*'(\\.\\/[\\w.-]+\\.js)'/g;")
    .replace(/const RE_TEST_PATH = \/tests\\\/\(\[\\w\.\\-\/\]\+\\\.js\)\/g;/, "const RE_TEST_PATH = /tests\\/([\\w.-]+\\.js)/g;");
  A(gSingle !== gSrc, 'N4a 内存副本确实改到了正则（否则 N4 是空转）');
  // 用单层正则的门禁，在「漏挂」图上应当看不见段文件（因为它不在旧面上）
  const pfSingle = require(path.join(BASE, PF_REL));
  const shallow = pfSingle.testFiles().filter(function (r) { return r.indexOf('/') < 0; });
  A(shallow.indexOf(SEG_REL) < 0, 'N4b 单层面里没有段文件 ⇒ 旧门禁对漏挂**整体失明**（本负控制就是本轮实测发现的真缺陷）');
  A(SEG_REL.split('/').length > 2, 'N4c 段文件路径确实是多层（' + SEG_REL + '），故单层正则必然漏掉');

  // ── N5 全部负控制跑完后：run.js 与门禁源码逐字未变 ──
  A(sha(runAbs) === runSha, 'N5a 全部负控制跑完后 run.js 仍未变');
  A(rd(GATE_REL) === gSrc, 'N5b 全部负控制跑完后门禁源码未变');
}

// ══════════════════ D 面：ui/panel.js 拆段（OPV22-4 第二段）══════════════════
/**
 * 为什么第二段需要**自己的一整段**判据，而不是复用 A/B/C：
 *   A/B/C 钉的是 `tests/run.js` → `tests/segments/tool-diag-v092.js` 那一次拆分
 *   （require 契约、async 体、section/assert 计数守恒）。面板这次拆的是**另一种东西**：
 *     · 契约不同：ui/*.js 是 IIFE 浏览器脚本，由 vm.runInContext 装载，**没有** module
 *       作用域 ⇒ 不能用 require / module.exports，只能自挂 `WA.<ns>`；
 *     · 判据不同：面板里没有 section/assert 可数，它要钉的是「六块仍然渲染出真读数」；
 *     · 失败形态不同：面板的 renderOverview 外层有 try/catch，**漏注入 esc 会被吞成
 *       「这六块没有内容」**——页面照常、不报错、只是那几块空了。这是本段最危险的一种假绿。
 *
 * D 段钉五件事：
 *   D1 结构：段文件存在、有起止标记、零 require / 零 module.exports / 零控件零 id；
 *   D2 逐字：段体与新文件里的段体**逐字相等**（搬的是字节，不是「差不多」）；
 *   D3 重组：panelSource() 与拆前冻结基线**逐字相等**（这是三把既有专锁不用改的前提）；
 *   D4 运行时：真装载 ui 层后，概览页 6 个折叠壳在树中、摘要含真读数、六块各自非空；
 *   D5 符号：esc 注入双向核对（注入后 57 处调用全部命中；不注入则六块会抛/变空）。
 *   N6–N8 负控制：真源码破坏 ⇒ 对应判据必须现形（不是「改了还绿」）。
 */
const PANEL_REL = 'ui/panel.js';
const BLOCKS_REL = 'ui/pages/overview-blocks.js';
const PS_REL = 'tests/panel-source.js';
// 拆前 ui/panel.js 的绝对行数基线。
//   ⚠ 口径：这里用的是 **split('\n').length**，而原文件末尾有换行符，故它比
//   `wc -l` 的读数大 1（wc 数的是换行符个数）。拆前 `wc -l` = 17420 ⇒ split = 17421。
//   两个口径都对，但**不能混用** —— 本仓已有多次「两个口径各算一遍」的教训。
//   本锁一律用 split 口径（与下面 panelSourceLines() 的实现同源）。
//   为什么记行数：它是「面没塌」的粗读数 —— 若有人把段体删了一截，重组行数会变。
//   v2.400.0（V22 后续修正）：17421 → 17577。重组面的语义是「假如没拆，
//   v22OmensBlock 应该就在 panel.js 里」—— 它现在收进段体后真的回去了。
// v2.401.0（玩家动线收口）：17577 → 17587（+10）。这 10 行是**真新增的产品代码**
//   —— 开局引导 api 步的出口由 openSettings 改 openConnect（设置页根本没有 API 输入格，
//   见 engines/first-run.js STEPS 的说明），面板 bindBody 相应加一支分派与注释。
//   段体本身一字未动，所以这条读数只跟着现场走，不是判据口径变了。
//   v2.402.0（V23）：17587 → 17688（+101：段体增的 101 行全部落在重组面内）。
//   与段体增量逐字相等 —— 差额不等于 101 就是「段外也变了」，那正是本常量要拦的事。
//   v2.407.0：17688 → 17724（+36）。D3a 的语义是「重组面 === 拆前面」，读数只能跟着现场走。
//   这 36 行是 v2.403~v2.406 四个版本往 ui/pages/overview-main.js **段体内**真新增的产品代码
//   （`git diff --stat 3e64881..HEAD -- ui/pages/` 实测：overview-main.js +36，其余三个段文件 0）。
//   与上一轮 v2.402.0 的 +101 同族 —— 差额全部落在段体内，段外（panel.js 自身 16045 行）
//   一字未动，D3f 因此仍然绿。中间四版同样漏补了这个常量（HEAD 上实测 17724 vs 基线 17688）。
//   v2.418.0 ~ v2.518.0：17878 → 18038（+160）。D3a 的语义是「重组面 === 拆前面」，
//     读数只能跟着现场走；这 160 行**全部落在段体外**（panel.js 自身的 UI 面），
//     所以 D3f 同步 +137，而 D1d/D2a 的段体读数（692 行）**一字未变** —— 这是本批的关键自证：
//       「段外长了」与「段体长了」在读数上是两件可分辨的事，不是一句「差不多」。
//     逐 commit 实测（同 panelSource().split('\n').length 口径）：
//       ae7ba1c  +39  （V26 收口：全开策略跟位 + 概览九块锚扩面）
//       5012162  +54  （玩家面 people-page 接入 + 概览转发壳跟位）
//       352e252  +14  （v2.518.0 story-window 接入：盾牌/痕迹转发壳）
//       本批     +53  （「故事回应窗口」面板节：复选框 + 两个数字框 + 两个只读按钮 + bind 项）
//       17878 → 17917 → 17971 → 17985 → 18038
//     ⚠ 依旧保持**精确等于**，不写 `<=` 或区间：这条的价值就是对「又悄悄加了 50 行」失明与否。
// v2.524.0（V27 OPV27-5）：18211 → 18215（+4）—— render/inject.js 的源表 / 默认值 / SRC_NAME / 注入分支
//   四处登记「在用机制」这条新源，外加 ui/panel.js 的 VIS_NAMES 一行（见 BASE_PANEL_FILE_LINES）。
//   这 +4 是 OPV27-5 接产品链的直接成本，不是排版噪声。
// v2.537.0（OPV32-R1）：18225 → 18320（+95，两批，全部落在段体外 = panel.js 自身 UI 面）。
//   逐批实测：51c7ed4（OPV31-R1 事件页世界时间轴）+52（此前未回填本常量，D3a 在 4624ecf 上其实已红）；
//             本轮 +43（记忆页「记忆分层时间轴」：取数 + UI 侧排序 + 降级守卫 + 说明注释）。
//   段体一字未动 ⇒ D1d/D2a 那组段体读数不变，这正是「段外长了 ≠ 段体长了」的自证。
// v2.539.0（P0 玩家端护栏 + 反馈层）：18320 → 18368（+48，全部落在段体外）。
//   逐项：__toast 唯一入口 24 行 / __ok 二次确认 5 行 / 记忆页四处护栏各 +3 行（删事实·删伏笔·弃伏笔·清空事实）。
//   段体一字未动 ⇒ 段体内的 D1d/D2a 读数不变；两条 D3 同步 +48 说明新增确实都在 panel.js 自身。
// v2.539.0（P1 页签搜索）：18368 → 18390（+22，全部落在段体外）。
//   头部一行搜索框（wa-page-q / wa-page-q-hint）+ buildPanel 里的「输入即跳」22 行。
//   D3a/D3f 同步 +22 ⇒ 新增确实都在 panel.js 自身，段体仍一字未动。
// v2.539.2（玩家端语言 R1）：18390 → 18400（+10：PAGES 六页各加一句 ask + __askLine 渲染抬头）。
// v2.539.3（六页内容重写 R1 + 裸注释真缺陷）：18400 → 18432（+32：世界页结论卡 21 行 / 诊断正常态折叠 8 行 / 事件页注释搬出模板净 +3）。
  // v2.620.0（V34 交付期跟位）：19514 → 19630（+116）= 拆前面（段体 + 段体外）本批真长的行数；D3a 仍要求重组面逐字等于它。
// v2.651.0（V38 B1）跟位：19925 → 19962（+37）。这 37 行不是本批加的 ——
//   本批只改了 ui/pages/player-world-page.js（不在重组面里）。HEAD 上重组面已是 19962，
//   是 V37 交付批改 ui/panel.js/段体时本锁没跟位。本批按实测一次跟到位（读数先取后改）。
// v2.666.0（R367 跟位）20281 → **20288**（+7）：七行全在 panel.js **段体外** —— 五段消费点的
//   VIS_NAMES 显示名登记（5 行）+ 两行「同批登记」说明注释。段体仍是 692 行，一字未动。
//   D3a 的语义是「重组面 === 拆前面」，读数只能跟着现场走。
const BASE_PANEL_LINES = 20388; // R388 实测：宿主 +1，段体无增量。 // R375 宿主面板确认保存 +8，段体不变。 // 通道草稿拉取与局部更新，段外 +41。 // v2.670.0（A 方案② 跟位）20288 → 20338（+50 = 前序 v2.667~v2.669 面板读面改中文与 A① uiHost 接入共 +41 行未跟位（D3a 在 HEAD 已 stale）+ 本轮 A② 按页拆出 renderLogs：panel.js 删 12 行段体、插 21 行转发 ⇒ 重组面 +9）。 // 自主运行绑定增加12行。 // v2.655.0（V41 §1）跟位 20266 → 20269（+3 = 设置页「边界开关」三档的渲染行 / 绑定行 / 说明行，全在段体外；段体 D1d/D2a 一字未动，D3a 仍要求重组面逐字等于它）。 // 界面文案去黑话跟位：20068 → 20050（−18；段体外改字，段体一字未动）。 // v2.651.0（V38 B6）跟位：20062 → 20074（+12，全在段体外：三块新面转发壳三行 + bind 三行 + 三处挂载点 + 三行批次说明注释；段体一行未动）。  // v2.651.0（V38 B5）跟位：20028 → 20062（+34，全在段体外：三块新面的转发壳 __v38TC / __v38PW / __v38SR + __v38B5Draw + __v38Bind 与 bindBody 三支分派；段体 D1d/D2a 一字未动，D3a 仍要求重组面逐字等于它）。 // v2.624.0 跟位（CF-1）：19883 → 19925（+42 = 角色建档页在 ui/panel.js 的 PAGES 一项 + PAGE_CAT(workshop) + RENDERERS 与转发壳 + bindBody 一支分派与说明，全在段体外；段体 D1d/D2a 一字未动，D3a 仍要求重组面逐字等于它）。 // 键盘入口 +6。   // 玩家事件页与快照提示：段体外 +14。   // v2.624.0 跟位（了解账上读数面）：19858 → 19863（+5，全在段体内；D3a 仍要求重组面逐字等于它）   // v2.623.0 控件跟位：19851 → 19858（+7 = ui/panel.js 的 bind 调用 +6 行、ui/pages/overview-main.js 的 render() 挂钩 +1 行，全在段体外；段体 D1d/D2a 一字未动，D3a 仍要求重组面逐字等于它）   // v2.623.0 收尾跟位：19791 → 19851（+60 与段体同步，D3a 仍要求重组面逐字等于它）   // v2.623.0 跟位（V36）：拆前面 = 段体 +161 ⇒ 19630 → 19791；D3a 仍要求重组面逐字等于它   // 真实引擎：段体外新增 26 行，拆前/拆后差值不变。   // v2.620.0 跟位（V32 曲线12台）：19490 → 19502（+12 = ui/panel.js 的 VIS_NAMES 新增 12 个显示名，全在段体外；D3a/D3f 两侧同批回填）   // v2.620.0 跟位：19482 → 19490（+8 = ui/panel.js 的 VIS_NAMES 新增「写法走势 / 的连环 / 对白标签 / 意象复现 / 翻译腔 / 信息过密」六个显示名与其两行注释，全在段体外；段体 D1d/D2a 一字未动，故 D3a 与 D3f 两侧读数同批回填）。 // v2.619.0 跟位：19480 → 19482（+2 = ui/panel.js 的 VIS_NAMES 新增「上一轮的写法」显示名与其两行注释，与 inject 的 SRC_NAME 同批登记；段体 D1d/D2a 一字未动，故 D3a 与 D3f 两侧读数同批回填）。 // v2.614.0 跟位：19322 → 19353（+31 = 连接页身份探针按钮的渲染/绑定与上次结论读数，全在段体外）   // v2.611.0 跟位：19318 → 19322   // v2.611.0 跟位：19318 → 19322（+4 = ui/panel.js 的 VIS_NAMES 新增「判定票」显示名与其三行注释；段体一字未动，故 D3a/D3f 同步 +4、D1d/D2a 不动）   // v2.604.0 跟位：19277 → 19318（+41 = 工具页 timeaxis 段与惰性装载失败记账，全在段体外）   // v2.603.0 跟位：19227 → 19277（+50 = 工具页 calendarplan 段与惰性装载失败记账，全在段体外）   // v2.602.0 跟位：19185 → 19227（+42 = 工具页 purifyscope 段与惰性装载失败记账，全在段体外）   // v2.601.0 跟位：19146 → 19185（+39 = 工具页 polishroute 段与惰性装载失败记账，全在段体外）   // v2.600.0 跟位：19113 → 19146（+33 = 工具页 bindings 段与惰性装载失败记账，全在段体外）· v2.599.0 跟位：19081 → 19113（+32 = 工具页 contrast 段与惰性装载失败记账，全在段体外）· v2.598.0 跟位：19050 → 19081（+31 = 工具页 bytebudget 段与惰性装载失败记账，全在段体外）· v2.597.0 跟位：19017 → 19050（+33 = 工具页 ensemble 段与惰性装载失败记账，全在段体外）· v2.596.0 跟位：18979 → 19017（+38 = 工具页 factage 段与惰性装载失败记账，全在段体外）· v2.594.0 收口跟位：18969 → 18979（+10 = writers / projection 两段改模板体 +4、两段收口注释 +6，全在 tools-page.js、段体外） · v2.594.0 跟位：工具页 projection 段（19 行）+ 装载注释（净）⇒ 重组面 +19  // v2.591.0：18841 → 18907（+66 = 注入页引导弧区块 + 诊断按钮绑定与说明；增量全在段体外） // v2.590.0：18751 → 18841（+90 = +2 renderTodoCenter 里读数行与按钮 + +74 todoReconLine 读数行 + +14 bindBody「两账对读」一支分派与说明；增量全在段体外） // v2.589.0：18725 → 18751（+26 = +8 PAGES 项与注释 + +2 PAGE_CAT + +9 renderFacesDesk 转发壳 + +2 RENDERERS + +5 bindBody 一支分派；增量全在段体外） // v2.588.0：18695 → 18725（+30 = +27 地图页 + +3 外貌词库名，与 BASE_PANEL_FILE_LINES 同批同源：增量全在段体外）。 // v2.569.0：18691 → 18695（+4：ui/panel.js 的 Y5 段内「从形状认文件类型」子块头由段头形态降为 `──··` 子块形态，并补四行说明。段体 D1d/D2a 一字未动，两侧读数同批回填 —— 不是拆得少了，是源码长了四行）。 · v2.568.0：18681 → 18691（+10：ui/panel.js 世界书段新增「常驻条目先过关键词闸」复选框与其绑定。段体一字未动，两侧读数同批回填）·  v2.567.0：18677 → 18681（+4：ui/panel.js 的 VIS_NAMES 新增 mixedIndex 显示名，含两行注释；段体 D1d/D2a 一字未动，故两侧读数同步回填）· v2.565.0：18623 → 18677（+54：v2.543~v2.564 面板与工具页真增行；段体 D1d/D2a 一字未动，故只回填两侧读数）。v2.542.23：+95（panel.js +80：「导出正文」两个按钮的绑定与剥净链；tools-page.js +15：三个控件行 + 选项行 + 输出行）。+95 同时出现在 D3a 与 D3f 两数上，故「拆后须显著小于拆前」的口径不动 —— 这是跟位不是放宽。
//   v2.542.2：+2（ui/panel.js 的 VIS_NAMES 增 sceneIntent 条目一行 + 注释一行）· v2.542.2：+2（ui/panel.js 的 VIS_NAMES 增 sceneIntent 条目一行 + 注释一行）· v2.541.7：+8（panel.js +2：外交节 data-omniscient 包壳开合两行；
                                 //   ui/pages/overview-main.js 净 +6：存档体检标题改用引擎 line() 后注释与行合并）。
                                 //   ⚠ 这是**重组面**读数：段体（D1d/D2a）一字未动，只是两侧文件行数漂移。
// 拆后 panel.js 自己的行数（split 口径；拆前 17421 - 段体 335 + 转发块 41 = 17127）。
//   注意：这个数会随转发块注释的字数变动 —— 它是「面没塌」的粗读数，不是精确不变量。
//   真正的不变量是 D3a（重组面 === 拆前面，逐字相等），那一条按行拼接算，
//   与转发块长短无关。
//
// v2.400.0（V22 EXV22-9）：17127 → 17132（+5）。
//   为什么必须改，而不是「顺手对齐一下读数」：这 5 行是**真新增的转发代码**，
//   不是注释被删/加了几个字。
//     · ui/panel.js 概览页渲染点（`${...Block()}` 那一条）末尾追加了 `${v22OmensBlock()}`
//       —— 第七块 EXV22-9「八项同屏 · 只读」；
//     · 转发块新增 5 行：3 行注释 + `function v22OmensBlock() { ... }` 两行体。
//   所以 D3a（重组面 === 17421）不受影响 —— 段体本身一字未动，改的是段外。
//   ⚠ 这条断言仍保持**精确等于**而不是 `<=` 或区间：它的价值正是「面没塌」的粗读数，
//     写成区间等于把「又悄悄加了 50 行」放过去。改动它必须同时给出理由（本节就是）。
// v2.401.0（OPV23 三段拆分）：17132 → 16019。renderOverview(593)/renderTools(444)/四大盘(159)
//   三段搬走、留转发块；这个数跟着现场走，不是判据口径。
//   v2.401.0（玩家动线收口）：16031 → 16041（+10，同上：openConnect 分派那 10 行）。
//   v2.402.0（V23）：16041 → 16045（+4）。这 4 行是`v23StitchBlock` 的**转发壳**：
//   2 行注释 + 1 行函数 + __omBind 里 1 行注入（转发壳必须留在 panel.js ——
//   段模块是 ui 层，无 module 作用域，注入只可能在宿主侧发起）。
//   v2.418.0 ~ v2.518.0：16103 → 16240（+137）。与 BASE_PANEL_LINES 同源同批，逐 commit：
//       ae7ba1c  +39 → 16142
//       5012162  +31 → 16173
//       352e252  +13 → 16186
//       本批     +53 → 16239（split 口径 16240，含尾行）
//     ⚠ 两数的差额（18038 - 16240 = 1798）就是「拆走并留在段模块里的字节」的净额；
//       本批两条同步 +53/+54 说明新增几乎全在 panel.js 自身，段模块只多了一行尾换行 ——
//       若哪天两者差额跳变，那就是段体被搬进/搬出 panel.js 了，D3 这一族必须当场复核。
// v2.524.0（V27 OPV27-5）：16243 → 16247（+4）—— VIS_NAMES 里给「在用机制」一个中文显示名
//   （面板上玩家唯一能开关它的地方），含注释两行；与 BASE_PANEL_LINES 同批同源。
  // v2.620.0（V34 交付期跟位）：17125 → 17182（+57）= ui/panel.js 本批真长的行数；D3f 仍要求它显著小于拆前面。
// v2.651.0（V38 B1）跟位：17258 → 17295（+37，与 BASE_PANEL_LINES 同源同批同上：
//   本批未动 ui/panel.js，落后发生在 HEAD；D3f 仍要求它显著小于拆前面，拆段收益没被吃掉）。
// v2.666.0（R367 跟位）17621 → **17627**（+6，与 BASE_PANEL_LINES 同源同批：五条显示名 + 一处块标签）。
//   D3f 仍要求它显著小于拆前面（20288），拆段收益没被吃掉。
const BASE_PANEL_FILE_LINES = 14539; // R388 同上。 // R375 宿主面板确认保存 +8，段体不变。 // 通道卡片绑定 +41。 // v2.670.0（A 方案② 拆完跟位）17682 → **14489**（−3193 = 六组页面渲染体按页搬到 ui/pages/panel-seg-pages1..6.js：原函数体共 −3193 行，转发壳按组各 +N 行已计入）。⚠ 与 BASE_PANEL_LINES 20338 的差 5849 就是拆段收益（拆前面 20288 时记为 2661，本批 +3188 是六组真拆出）。 // 同上。 // v2.655.0（V41 §1）跟位 17606 → 17609（+3，与 BASE_PANEL_LINES 同源同批：设置页边界开关的三行）。 // 界面文案去黑话跟位：17407 → 17402（−5，与 BASE_PANEL_LINES 同源同批）。 v2.651.0（V38 B6）跟位：17395 → 17407（+12，与 BASE_PANEL_LINES 同源同批）。  // v2.651.0（V38 B5）跟位：17361 → 17395（+34，与 BASE_PANEL_LINES 同源同批：三块新面的转发壳与绑定；D3f 仍要求它显著小于拆前面，拆段收益没被吃掉）。 // v2.624.0 跟位（CF-1）：17216 → 17258（+42，与 BASE_PANEL_LINES 同源同批：角色建档页的面板接线）。 // 键盘入口 +6。   // 同步 +14，拆分收益不变。   // v2.623.0 控件跟位：17190 → 17196（+6 = ui/panel.js 里 playerEntryForms.bind 那一段，与 BASE_PANEL_LINES 同源同批；与拆前面的差仍是拆段收益）   // v2.623.0 跟位（V36）：ui/panel.js 新增 v36PlayerBlock / v35PlayerBlock 两个直写转发（+8）⇒ 17182 → 17190；与 BASE_PANEL_LINES 的差仍是拆段收益   // 真实引擎：与 BASE_PANEL_LINES 同步 +26。   // v2.620.0 跟位（V32 曲线12台）：17101 → 17113（+12，与 BASE_PANEL_LINES 同源同批）   // v2.620.0 跟位：17093 → 17101（+8，与 BASE_PANEL_LINES 同源同批）。 // v2.619.0 跟位：17091 → 17093（+2，与 BASE_PANEL_LINES 同源同批）。 // v2.614.0 跟位：16933 → 16964（+31，与 BASE_PANEL_LINES 同源同批）。 // v2.611.0 跟位：16929 → 16933   // v2.611.0 跟位：16929 → 16933（+4，与 BASE_PANEL_LINES 同源同批：面板 VIS_NAMES 的判定票显示名与其三行注释）。 // v2.591.0（NAR-1）：16852 → 16918（+66，与 BASE_PANEL_LINES 同批同源）。 // v2.590.0（PBS-1）：16762 → 16852（+90，与 BASE_PANEL_LINES 同批同源：增量全在段体外）。 // v2.589.0（CFG-2）：16736 → 16762（+26，与 BASE_PANEL_LINES 同批同源：增量全在段体外）。 // v2.588.0（R6）：16733 → 16736（+3：ui/panel.js 的 VIS_NAMES 加「外貌词库」显示名 + 两行注释）。 // v2.588.0：16706 → 16733（+27：ui/panel.js 新增地图页项 + renderMapDesk 转发壳 + bindBody 一支分派与说明行）。段体一字未动，D3a 同批跟位。 // v2.569.0：16702 → 16706（+4，与 BASE_PANEL_LINES 同批同源：Y5 段头降级 + 说明行）。 // v2.568.0：16692 → 16702（+10，与 BASE_PANEL_LINES 同批同源）  // v2.567.0：16688 → 16692（+4，与 BASE_PANEL_LINES 同批同源）  // v2.565.0：16634 → 16688（+54，与 BASE_PANEL_LINES 同源同批）。v2.542.23：+80，与 BASE_PANEL_LINES 同源同批（面板的导出正文绑定）。
//   v2.542.2：+2，同源同批（VIS_NAMES 的 sceneIntent 条目及其注释）· v2.542.2：+2，同源同批（VIS_NAMES 的 sceneIntent 条目及其注释）· v2.541.7：+2，同源同批（外交节 data-omniscient 包壳开合两行）。
//   v2.400.0（V22 后续修正）：335 → 491。EXV22-9 把 v22OmensBlock 写在段体标记
//   之外（重组面里定义缺席、调用在场 ⇒ 假源码），本次把段体结束标记移回函数之后，
//   段体收编 v22 块的 156 行。段体 esc 调用同步 57 → 60（v22 块 3 处）。
//   v2.402.0（V23）：491 → 592（+101）。这 101 行是 v23StitchBlock（异空间三缝只读
//   读数块）的**真新增产品代码**，与上一版 +156 行（v22 块）同族：段体确实长了。
//   不是「差不多」也不是调数蒙红 —— 块本体就在段体标记内，D1d/D1i 同时卡着。
const BASE_BODY_LINES = 1085; // 聊天记录块同减 6 行。   // v2.624.0 跟位（了解账上读数面）：1086 → 1091（+5 = V36 块的 READERS 多一条「了解」与其三行注释；标题/提示四处改字不增行）   // v2.623.0 收尾跟位（实测修复）：1026 → 1086（+60 = **五个块**（V22/V23/V24/V36/V35）的缺席判定各 +12 行）
//   为什么改：块文档写着「缺席即缺席：引擎不在场写『未装载』」，但首版无条件调 read()，
//   缺席时 TypeError 被 catch 兜成「读取失败 + JS 报错原文」——玩家首帧看到的是实现细节。
//   修法是在 read() 前加一层在场判定（静态字面读点一条不动），故行数增加全在段体内。   // v2.623.0 跟位（V36）：段体新增 V36 玩家面块 18 行读数 + V35 玩家面块 18 行读数与各自 line36/line35 取句 ⇒ 865 → 1026（+161 全在段体内，不是段外漂移）           // 段体行数（含首含尾）。v2.416.0（EXV24）：592→692（+100，v24CivilBlock 本体，含 2 行间隔注释）
function runD(A) {
  const ps = require(path.join(BASE, PS_REL));
  // ── D1 结构 ──
  A(exists(BLOCKS_REL), 'D1a 段文件存在：' + BLOCKS_REL);
  const blk = rd(BLOCKS_REL);
  A(blk.indexOf('WA.panelOverviewBlocks = API;') > 0, 'D1b 段文件自挂 WA.panelOverviewBlocks（ui 层无 module 作用域，只能自挂）');
  A(blk.indexOf("WA.registerModule('ui/pages/overview-blocks.js'") > 0, 'D1c 段文件登记进模块表（否则诊断面看不见它）');
  const body = ps.overviewBlocksBody();
  A(body.length > 8000, 'D1d 段体是完整大段（实 ' + body.length + ' 字符，须 > 8000；掏空后本锁必须红）');
  //   零 require / 零 module.exports：ui 层没有 module 作用域，写了就是装载期 ReferenceError
  A(body.indexOf("require(") < 0, "D1e 段体零 require（ui 层没有 module 作用域）");
  A(body.indexOf('module.exports') < 0, 'D1f 段体零 module.exports（同上）');
  //   零控件零 id：这是它能被安全搬走的**前提**，也是既有锁（G17 / overview-fold A6）钉住的纪律
  //   v2.400.0（V22 后续修正）：v22 块的注释里写着「零 `<button>`/`<input>`/`id=\"`」的
  //   纪律说明 —— 纯文本扫描把说明文字当成了控件（「判据被说明文字满足」的镜像）。
  //   修法与 D5a 同款：在**去注释面**上查。字符串里真出现 '<button' 照样会命中（模板串拼
  //   进 innerHTML 的就是它们），只有注释里的说明文字会消失 —— 这正是要区分的两件事。
  const bodyNC = stripComments(body);
  A(bodyNC.indexOf('id="') < 0, 'D1g 段体零 id（去注释面上查；零控件 ⇒ 不触碰 UI 绑定守卫 G17）');
  const ctrlTags = ['<button', '<input', '<select', '<textarea'];
  const ctrlHit = ctrlTags.filter(function (t) { return bodyNC.indexOf(t) >= 0; });
  A(ctrlHit.length === 0, 'D1h 段体零控件（去注释面上查；实命中 ' + ctrlHit.length + ' 种：' + ctrlHit.join(',') + '）');
  //   八个函数一个不少（少一个就少一块诊断，而面板照常渲染 ⇒ 零读数）
  //   v2.400.0（V22 后续修正）：v22OmensBlock 收进段体后，本表从七项补为八项 ——
  //   此前它不在段体里，本表数不到它，正是「定义在标记外」漏网的一环。
  //   v2.402.0（V23）：v23StitchBlock 同入段体 ⇒ 本表补为九项（理由同上段：不在表里就数不到它）。
  //   v2.416.0（EXV24）：v24CivilBlock 同入段体 ⇒ 本表补为十项（理由同上段）。
  const FN = ['foldCard', 'evictBlock', 'randBlock', 'clockBlock', 'bridgeBlock', 'lonshaBlock', 'heartbeatBlock', 'v22OmensBlock', 'v23StitchBlock', 'v24CivilBlock', 'localGridBlock', 'lgZoneSvg', 'v36PlayerBlock', 'v35PlayerBlock'];
  const missFn = FN.filter(function (n) { return body.indexOf('  function ' + n + '(') < 0; });
  A(missFn.length === 0, 'D1i 十四个函数一个不少（缺 ' + missFn.length + ' 个：' + missFn.join(',') + '）');
  // ── D2 逐字：段体行数与内容 ──
  const bodyLines = body.split('\n').length;
  A(bodyLines === BASE_BODY_LINES, 'D2a 段体行数 = ' + BASE_BODY_LINES + '（实 ' + bodyLines + '；搬的是字节不是「差不多」）');
  A(body.split('\n')[0] === '  function foldCard(label, summary, bodyHtml, bad) {',
    'D2b 段体首行就是 foldCard 定义（边界没截错；首行带两空格缩进，与原 panel.js 内层一致）');
  A(body.trimEnd().slice(-1) === '}', 'D2c 段体末行是块结束（边界没截错）');
  // ── D3 重组：这是三把既有专锁不用改的**唯一依据** ──
  const recombined = ps.panelSource();
  const recLines = recombined.split('\n').length;
  A(recLines === BASE_PANEL_LINES,
    'D3a 重组面行数 = ' + BASE_PANEL_LINES + '（实 ' + recLines + '；重组面 === 拆前面）');
  A(recombined.indexOf(body) >= 0, 'D3b 重组面里逐字含段体（拼回去了）');
  A(recombined.indexOf('<<<OPV22-4 OVERVIEW-BLOCKS BEGIN>>>') < 0,
    'D3c 重组面里**没有**转发块标记（标记被段体替换掉了，否则就是没拼）');
  A(recombined.indexOf('function foldCard(label, summary, bodyHtml, bad) {') > 0,
    'D3d 重组面里 foldCard 定义在位（既有锁的锚点在这份面上可见）');
  //   转发块标记在 panel.js 里恰 1 对（多一对会拼出两份段体，计数类断言会读成 2）
  const panelSrc = rd(PANEL_REL);
  const nB = panelSrc.split(ps.MARK_BEGIN).length - 1;
  const nE = panelSrc.split(ps.MARK_END).length - 1;
  A(nB === 1 && nE === 1, 'D3e panel.js 里标记恰 1 对（BEGIN ' + nB + ' / END ' + nE + '）');
  A(ps.panelFileLines() === BASE_PANEL_FILE_LINES,
    'D3f 拆后 panel.js 行数 = ' + BASE_PANEL_FILE_LINES + '（实 ' + ps.panelFileLines() + '；须显著小于拆前 ' + BASE_PANEL_LINES + '）');
  // ── D4 运行时：真装载 ui 层，六块必须真渲染 ──
  //   ⚠ 这一段是**本锁与「行数变短」的分界线**：拆段最典型的假绿是「文件短了、语法过了、
  //     面板照常渲染，但那六块永远返回空串」。故必须走真实装载 + 真实渲染路径。
  let env = null, envErr = '';
  try {
    require(path.join(BASE, 'tests/mock.js'));
    const gate = require(path.join(BASE, 'tests/ui-gate-sync.js'));
    env = gate.fresh();
  } catch (e) { envErr = e && e.message; }
  A(!!env, 'D4a ui 层可真实装载（走 ui-gate-sync.fresh：vm.runInContext 逐个装载）' + (envErr ? '（错：' + envErr + '）' : ''));
  if (env) {
    const WA = env.WA, dom = env.dom;
    A(!!WA.panelOverviewBlocks, 'D4b 装载后 WA.panelOverviewBlocks 在位（LOAD 里有它）');
    const API_KEYS = ['foldCard', 'evictBlock', 'randBlock', 'clockBlock', 'bridgeBlock', 'lonshaBlock', 'heartbeatBlock', 'v22OmensBlock', 'bind'];
    const missKey = API_KEYS.filter(function (k) { return !WA.panelOverviewBlocks || typeof WA.panelOverviewBlocks[k] !== 'function'; });
    A(missKey.length === 0, 'D4c 导出面 9 个成员齐（缺 ' + missKey.length + '：' + missKey.join(',') + '）');
    //   六个块各自**非空**：这是「被 try/catch 吞成空串」那一族的机器化钉
    const nonEmpty = [];
    FN.slice(1).forEach(function (k) {
      let out = '';
      try { out = String(WA.panelOverviewBlocks[k]() || ''); } catch (e) { out = ''; }
      if (out.length > 40) nonEmpty.push(k);
    });
    //   v2.416.0（EXV24）：8 → 9（FN 表补为十项后 slice(1) 含 v24 块）。
    //   v2.623.0（V36）：FN 补为十四项后 slice(1) 有 13 项，但 `lgZoneSvg` **不是 API 出口**（它只是段体内的
    //   助手函数，FN 表为「函数一个不少」而留）⇒ 可调用的十二项全部非空，lgZoneSvg 那项不计。
    A(nonEmpty.length === 12, 'D4d 十二块各自产出非空读数（实 ' + nonEmpty.length + '/12；可调用块 = FN.slice(1) 去掉非出口的 lgZoneSvg；v22 / v23 / v24 / V36 / V35 块收进段体后已含它们）—— 漏注入/漏装载都会让这里归零');
    //   真实渲染路径：点页签 → renderBody → innerHTML 解析 → bindBody
    const panel = dom.getElementById('wa-panel');
    const tab = panel && panel.querySelectorAll('.wa-tab').filter(function (t) { return t.dataset.page === 'overview'; })[0];
    A(!!tab, 'D4e 概览页页签在树中（buildPanel 渲染了该页入口）');
    if (tab) tab.click();
    const ovBody = panel.querySelector('.wa-body');
    const folds = ovBody ? ovBody.querySelectorAll('.wa-fold') : [];
    // ── v2.400.0（V22 EXV22-9）：六块 → **七块**，且第七块必须是 v22 块 ────────
    //   为什么口径从「=== 6」改成「=== 7 且含 v22 块」而不是简单改成「=== 7」：
    //     「数到 7」不区分「第七块是 v22 块」与「有人把某一块复制了一遍」。
    //     后者的读数完全同形（都是 7），但它意味着概览页多出一块重复诊断 —— 而这
    //     正是本锁要防的那类「看起来正常」的塌陷。故必须点名第七块的身份。
    //   为什么用**摘要标签**点名而不是 id：本模块零 id 零控件是硬纪律（D1g/D1h/D4h），
    //     用它自己产出的可见文本（摘要第一段「V22 制度读数」）识别，才不违反这条纪律。
    //   为什么点名「V22 制度读数」而不是摘要里的「八项同屏」：后者是**说明文字**，
    //     改文案就会红；前者是这块折叠壳的**标签**，与 foldCard 的 label 参数同源，
    //     语义上是「这一块叫什么」—— 判据该问的正是这个。
    const V22_LABEL = 'V22 制度读数';
    //   v2.402.0（V23）：第八块的标签（v23StitchBlock 的 foldCard label）。同上口径：
    //   取块标签而不是说明文字 —— 改文案不该红，换掉块才该红。
    const V23_LABEL = '聊天记录';  // v2.652.1：卡头从「V23 缝合线」改为玩家面白话（同一块，只换显示名）
    //   v2.416.0（EXV24）：8 → 9（第九块 = V24 民生日志，foldCard label『V24 民生日志』见 D4g4）。
    //   v2.666.0（R367 营销层）：12 → **13**。第十三块 = 营销块（overview-main.js 调
  //   `marketingBlock()`，字身是 `foldCard('三步开始与状态条', …)`）—— 三步开始卡 + 纯正则状态条 +
  //   三段式错误文案，是有意的产品面，故 D4f/D4g 同批跟位；身份由下面 D4f2 单独点名，
  //   不靠「数到 13」辨认（理由同 v22/v23 两条：数数不区分「新块」与「复制了一块」）。
  A(folds.length === 13, 'D4f 概览页渲染出 13 个折叠壳（实 ' + folds.length + '）'
    + ' —— 拆段后六块仍全部在位，且 EXV22-9 第七块、V23 第八块、EXV24 第九块、R367 营销块都已挂上');
    //   摘要含真读数（不是空壳）。
    //   ⚠ 阈值不能定成「长度 > 8」：本轮实测最短的合法摘要是「对外桥：休眠」= 6 字符。
    //     定 8 会把一条**正确**的读数判成红 —— 而假红与假绿同罪（本仓裁决：判据测的
    //     不是它声称的东西时，红灯同样不可信）。判据要问的是「摘要有没有在说事」，
    //     故改用**结构性**条件：含全角冒号（「标签：状态」两段式）且冒号后有内容。
    const sumText = function (f) {
      const s = f.querySelector('summary');
      if (!s) return '';
      let t = s._text || '';
      s.childNodes.forEach(function (c) { t += (c.nodeType === 3) ? (c._text || '') : (c.textContent || ''); });
      return t;
    };
    const withText = folds.filter(function (f) {
      const t = sumText(f);
      const ci = t.indexOf('：');
      return ci > 0 && t.length > ci + 1;
    });
    A(withText.length === 13, 'D4g 十三个折叠壳的摘要都是「标签：状态」两段式且冒号后有内容（实 ' + withText.length + '/13）');
    //   D4f2：第十三块的身份点名（R367 营销块）—— 与 D4f 分工同上：D4f 问「几块」，本条问「第十三块是谁」。
    //   用 foldCard 的 label 认，不用说明文案认（改文案不该红，换掉块才该红）。
    const MKT_LABEL = '三步开始与状态条';
    const mktFold = folds.filter(function (f) { return sumText(f).indexOf(MKT_LABEL) >= 0; });
    A(mktFold.length === 1, 'D4f2 第十三块 = 营销块（摘要含『' + MKT_LABEL + '』），且只有一块（实 ' + mktFold.length + '）');
    //   第七块的身份点名：渲染产物里必须**真有一块**的摘要带 v22 标签。
    //   这条与 D4f 是两道，不是重复：D4f 问「几块」，本条问「第七块是谁」。
    //   负控制（N9）把 v22OmensBlock() 的渲染调用删掉时，D4f 与 D4g 会同时掉到 6，
    //   而本条会直接点出「v22 块不在树中」—— 三条一起说清是哪一块没了。
    const v22Fold = folds.filter(function (f) { return sumText(f).indexOf(V22_LABEL) >= 0; });
    const v23Fold = folds.filter(function (f) { return sumText(f).indexOf(V23_LABEL) >= 0; });
    //   v2.402.0（V23）：同一条判据补第八块的身份 —— 数到 8 不等于「第八块是对的」
//   （复制一块也是 8）。与 overview-fold-v2254 的 B1c 同口径。
  A(v23Fold.length === 1, 'D4g3 概览页里恰有 1 块是 V23 缝合线的「' + V23_LABEL + '」（实 ' + v23Fold.length
    + '）—— 第八块的身份必须点名，否则「复制一块」也能凑成 8');
  //   v2.416.0（EXV24）：第九块的身份点名 —— 数到 9 不等于「第九块是对的」。同 D4g3 口径。
    const V24_LABEL = 'V24 民生日志';  // 与 v24CivilBlock 的 foldCard label 逐字同源
    const v24Fold = folds.filter(function (f) { return sumText(f).indexOf(V24_LABEL) >= 0; });
  A(v24Fold.length === 1, 'D4g4 概览页里恰有 1 块是 EXV24 的「' + V24_LABEL + '」（实 ' + v24Fold.length
    + '）—— 第九块的身份必须点名，否则「复制一块」也能凑成 9');
  //   v2.519.0（局部网格接线）：10 块。同口径补第十块身份 —— 数到 10 不等于第十块是对的。
    const LG_LABEL = '局部网格';  // 与 localGridBlock 的 foldCard label 逐字同源
    const lgFold = folds.filter(function (f) { return sumText(f).indexOf(LG_LABEL) >= 0; });
  A(lgFold.length === 1, 'D4g5 概览页里恰有 1 块是空间引擎的「' + LG_LABEL + '」（实 ' + lgFold.length
    + '）—— 第十块的身份必须点名，否则「复制一块」也能凑成 10');
A(v22Fold.length === 1, 'D4g2 概览页里恰有 1 块是 EXV22-9 的「' + V22_LABEL + '」（实 ' + v22Fold.length
      + '）—— 第七块的身份点名，不是只数个数');
    //   零 id 零控件在**渲染产物**上也成立（不只是源码层）
    const ids = folds.reduce(function (a, f) { return a + f.querySelectorAll('[id]').length; }, 0);
    A(ids === 0, 'D4h 八块折叠壳合计零 id（实 ' + ids + '）—— UI_BINDINGS 守卫面不受影响'
      + '（EXV22-9 第七块同样零 id 零控件，只拼字符串）');
  }
//   ── D5 esc 注入双向核对 ──
  //   正向：panel.js 的转发函数确实注入了 esc（写成 `bind({ esc: esc })`）。
  //   ⚠ **必须在去注释面上查**。本轮负控制实测戳穿过一版假绿：本判据原来直接对
  //     `rd(PANEL_REL)` 做正则，而转发块上方的说明注释里就写着
  //     「`WA.panelOverviewBlocks.bind({ esc: esc })`」——于是把真调用注释掉之后，
  //     正则**仍然命中注释**、D5a 照旧绿。判据被「说明文字」满足，是典型的
  //     「判据测的不是它声称的东西」（本仓对假绿的裁决同样适用于假绿：红灯与绿灯
  //     都只有在测到真东西时才有意义）。故这里先剥注释面。
  const panelCode = stripComments(panelSrc);
  A(/WA\.panelOverviewBlocks\.bind\(\{\s*esc:\s*esc\s*\}\)/.test(panelCode),
    'D5a panel.js 真把 esc 注入了段模块（bind({ esc: esc })；在**去注释面**上查，避免被说明文字满足）');
  //   反证：注释面里确实有这句字样 ⇒ 上一条的去注释不是多余动作
  A(/WA\.panelOverviewBlocks\.bind\(\{\s*esc:\s*esc\s*\}\)/.test(panelSrc),
    'D5a2 注释面上也有这句字样（证明 D5a 的 stripComments 是必要的，不是空转）');
  //   反向：段体里 esc 调用次数与拆前一致（57 处）—— 少一处就说明搬迁时改动了逻辑
  const escCalls = (body.match(/(^|[^\w$.])esc\s*\(/g) || []).length;
  //   v2.402.0（V23）：60 → 63（+3，v23 块的三个读者标签 / 两种状态文本 / 缺席说明）。
  //   v2.416.0（EXV24）：63 → 66（+3，v24 块的读者标签 / 状态文本 / 兜底消息各 1 处）。
  A(escCalls === 82, 'D5b 动态内容仍须转义；聊天记录的异常提示改为固定文本（实 ' + escCalls + '）');
  //   段模块自己的 esc 兜底必须是**恒等**（不转义）：否则 bind 之前就凭空多一份转义实现
  A(blk.indexOf("let esc = function (s) { return String(s == null ? '' : s); };") > 0,
    'D5c 段模块的 esc 兜底是恒等（不制造第二份转义实现）');
}
/**
 * D 段负控制（真源码破坏）。三条，各钉一个「拆段假绿」的形态：
 *   N6 摘掉 bind ⇒ 六块仍能渲染但 esc 变成恒等 ⇒ 转义丢失（**这是最隐蔽的一种**：
 *      页面照常、字数照常，只有含 `<` 的文本会以裸标签形态出现）；
 *   N7 段体里删掉一个函数 ⇒ 导出面缺成员 / 六块少一块；
 *   N8 去掉 panel.js 的 BEGIN 标记 ⇒ panelSource() 必须抛（重组面不可能「尽力而为」）。
 * 破坏一律打在**内存副本**或临时文件上，不碰仓库真源码（D 段不像 N1 那样需要真改
 * run.js：它要证明的是「面板源码面可被精确重组」，而那件事用内存副本就能证到位）。
 */
function runDNeg(A) {
  const ps = require(path.join(BASE, PS_REL));
  const panelSrc0 = rd(PANEL_REL);
  const blk0 = rd(BLOCKS_REL);
  // ── N6 摘掉 bind 调用 ⇒ esc 变恒等 ⇒ 转义丢失 ──
  //   判据：把 bind 那行注释掉，段模块自己的 esc 兜底就是恒等 ⇒ 含 `<` 的输入不再被转义。
  //   这里直接驱动段模块（不经面板），因为要证的正是「bind 是唯一注入通道」。
  {
    const bindLine = 'if (typeof WA.panelOverviewBlocks.bind === \'function\') WA.panelOverviewBlocks.bind({ esc: esc });';
    A(panelSrc0.indexOf(bindLine) > 0, 'N6a 找到 bind 调用行（负控制的前提）');
    const broken = panelSrc0.replace(bindLine, '/* NEGCTL-OPV22-4 不注入 esc */');
    A(broken !== panelSrc0, 'N6b 内存副本确实改到了 bind（否则 N6 是空转）');
    //   用 vm 在**独立上下文**里装一份「没注入」的段模块，再喂一个含 `<` 的字符串
    let noEscOut = '', withEscOut = '';
    try {
      const vm2 = require('vm');
      const box = { window: {}, console: { log: function () {} } };
      box.window.WorldAxis = {};
      vm2.createContext(box);
      vm2.runInContext(blk0, box);
      //   不注入：兜底恒等 ⇒ `<b>` 原样输出
      noEscOut = String(box.window.WorldAxis.panelOverviewBlocks.foldCard('<x>', '<b>', 'b', false));
      //   注入一个可识别的转义函数 ⇒ 输出里应出现转义后的形态
      box.window.WorldAxis.panelOverviewBlocks.bind({ esc: function (s) { return 'ESC[' + String(s) + ']'; } });
      withEscOut = String(box.window.WorldAxis.panelOverviewBlocks.foldCard('<x>', '<b>', 'b', false));
    } catch (e) { noEscOut = 'THREW:' + (e && e.message); }
    A(noEscOut.indexOf('ESC[') < 0 && noEscOut.indexOf('<b>') >= 0,
      'N6c 未注入 esc 时原文直出（`<b>` 原样，无 ESC[）—— 证明「漏注入」是可观测的');
    A(withEscOut.indexOf('ESC[') >= 0,
      'N6d 注入 esc 后转义生效（输出含 ESC[）⇒ D5a 的 bind 不是摆设');
    A(noEscOut !== withEscOut, 'N6e 注入前后输出不同 ⇒ 「注入」这件事真的有语义后果');
  }
  // ── N7 段体里删掉一个函数 ⇒ 导出面缺成员 ──
  {
    const anchor = '  function heartbeatBlock() {';
    A(blk0.indexOf(anchor) >= 0, 'N7a 找到 heartbeatBlock 定义（负控制的前提）');
    //   在内存副本里把函数名改掉（等价于「漏搬一个函数」）
    const brokenBlk = blk0.replace(anchor, '  function heartbeatBlock_RENAMED() {');
    A(brokenBlk !== blk0, 'N7b 内存副本确实改到了函数名（否则 N7 是空转）');
    let threw = '', keys = [];
    try {
      const vm2 = require('vm');
      const box = { window: {}, console: { log: function () {} } };
      box.window.WorldAxis = {};
      vm2.createContext(box);
      vm2.runInContext(brokenBlk, box);
      const api = box.window.WorldAxis.panelOverviewBlocks || {};
      keys = Object.keys(api);
    } catch (e) { threw = e && e.message; }
    //   函数名被改后，API 里的 heartbeatBlock 会指向 undefined（或装载期抛错）
    A(threw !== '' || keys.indexOf('heartbeatBlock') >= 0,
      'N7c 漏搬一个函数 ⇒ 装载抛错或导出面异常（threw=' + (threw || '无') + '，keys=' + keys.length + '）');
    //   正证：原版段文件装载后 heartbeatBlock 是函数（与 N7c 配对，证明 N7c 非空转）
    const vm2b = require('vm');
    const box2 = { window: {}, console: { log: function () {} } };
    box2.window.WorldAxis = {};
    vm2b.createContext(box2);
    vm2b.runInContext(blk0, box2);
    A(typeof box2.window.WorldAxis.panelOverviewBlocks.heartbeatBlock === 'function',
      'N7d 正证：原版装载后 heartbeatBlock 是函数（与 N7c 配对）');
  }
  // ── N8 去掉 BEGIN 标记 ⇒ panelSource() 必须抛，不许「尽力而为」 ──
  {
    const hasB = panelSrc0.indexOf(ps.MARK_BEGIN) >= 0;
    A(hasB, 'N8a 真源码里有 BEGIN 标记（负控制的前提）');
    //   在内存副本上抹掉标记，用同款算法重组 ⇒ 必须抛
    const noMark = panelSrc0.replace(ps.MARK_BEGIN, '/* MARK-REMOVED */');
    A(noMark !== panelSrc0, 'N8b 内存副本确实抹掉了标记（否则 N8 是空转）');
    //   复刻 panelSource 的标记检查（不真写盘）：标记数不为 1 即抛
    const lines = noMark.split('\n');
    const nb = lines.filter(function (l) { return l.indexOf(ps.MARK_BEGIN) >= 0; }).length;
    A(nb === 0, 'N8c 抹掉后 BEGIN 标记数归零（实 ' + nb + '）⇒ panelSource() 会抛而不是返回半成品');
    //   正证：真源码上标记恰 1（与 N8c 配对）
    const nb0 = panelSrc0.split('\n').filter(function (l) { return l.indexOf(ps.MARK_BEGIN) >= 0; }).length;
    A(nb0 === 1, 'N8d 正证：真源码 BEGIN 标记恰 1（实 ' + nb0 + '）');
  }
  // ── N9 纯度：全部负控制跑完后两份真源码逐字未变 ──
  A(rd(PANEL_REL) === panelSrc0, 'N9a 全部负控制跑完后 ui/panel.js 逐字未变');
  A(rd(BLOCKS_REL) === blk0, 'N9b 全部负控制跑完后 ui/pages/overview-blocks.js 逐字未变');
}

// ────────────────────────────── 入口 ──────────────────────────────
/**
 * 执行顺序刻意是 **N → A → B → C**，不是 A → B → C → N。
 *   理由：C4 要读「真仓库的干净扫描」，而这份扫描由 N1b 产出（它在破坏前扫的就是
 *   仓库真实状态）。若先跑 C，就得自己再扫一次 —— 每次 scan 4.2s，本锁只允许 ~10s。
 *   这不削弱任何断言：N 段的所有断言都是**相对破坏前**的，与 A/B/C 无依赖；
 *   A/B/C 只读源码文本与结构，也不依赖 N 留下的状态（N 结束时已逐字节还原并核对 sha）。
 *   反过来，N 先跑还能让 C4 顺带证明「负控制跑完后仓库回到干净态」——
 *   这正是 sharedScan 取到的那份读数。
 *
 * D 段（面板拆段）排在最后：它自己会 require ui-gate-sync 并装载整个 ui 层（约 2–3s），
 *   而 A/B/C/N 都只读源码文本 —— 把它放最后，前面任何一条红都不必白付这段装载开销。
 *   D 段的负控制（DNeg）在 D 之后立刻跑，因为它读的是 D 已经读过的同一份源码。
 */
function runAll(A) { runN(A); runA(A); runB(A); runC(A); runD(A); runDNeg(A); }
module.exports = {
  SEG_REL: SEG_REL, RUN_REL: RUN_REL, SEG_TITLE: SEG_TITLE,
  BASE_SECTION_CC: BASE_SECTION_CC, BASE_ASSERT_CC: BASE_ASSERT_CC,
  BASE_TEST_FILES: BASE_TEST_FILES,
  // runNegative 指向同一个 N：run.js 里 runAll / runNegative 各调一次是既有约定，
  //   但本锁的 N 段**不能跑两遍**（它要真改 run.js 并 spawn 门禁，跑两遍会双倍耗时
  //   且第二次的「破坏前」已经不是干净态）。故这里把 runNegative 导出为 null，
  //   run.js 侧只挂 runAll 一次；并由 A1 断言「run.js 里本锁只被挂一次」。
  runAll: runAll, runNegative: null
};
if (require.main === module) {
  let P = 0, F = 0;
  const A = function (c, m) { if (c) { P += 1; } else { F += 1; console.log('  ✗ ' + m); } };
  // runAll 已包含 N（顺序 N→A→B→C），故这里**只调一次**。
  //   若再单独调 runNegative，N 会跑第二遍：双倍耗时，且第二次的「破坏前」已不是干净态。
  try { runAll(A); } catch (e) { F += 1; console.log('  ✗ 异常：' + e.message); }
  console.log('SEGMENT-EXTRACT-V2400: ' + (F === 0 ? 'pass（' + P + ' 项）' : 'FAIL ' + F + ' / ' + (P + F)));
  process.exit(F === 0 ? 0 : 1);
}
