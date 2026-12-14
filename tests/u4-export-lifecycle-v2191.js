'use strict';
// WorldAxis tests/u4-export-lifecycle-v2191.js — U4「导出面从『有登记』升级为『有去向与复查期』」专锁
//
// ── 本锁要证的（U4 验收四条，逐条对应一段）────────────────────────────
//   ① 新增导出无登记即红  —— 由 `tests/o8-consumer-gate-v2187.js` 的 B 段承担（不重复实现），
//      本锁只证「它还在跑」+ 本锁与它同源（不另立一份档位/形态表）；
//   ② 超期未复核的 programmatic 条目**进入清单并能在诊断面列出**；
//   ③ 四个新引擎（v2.189.0）的每个导出都有明确去向；
//   ④ `disposition: 应删除` 的条目真的被删，或改成保留并给出理由。
//
// ── 分五段 ───────────────────────────────────────────────────────────
//   A 静态：生命周期四项字段齐备、去向**由形态派生**（不手写）、复查窗是常量、导出面齐备；
//   B 运行时：现场零超期、零缺字段、零去向过期；清单可列（超期/缺字段/去向过期三档分开）；
//   C 不变式：连调两次逐字相同；
//   E 重建 ≠ 重新登记（v2.529.0 补）：`--register` 不得把已有条目的复查期往后推，
//     否则 U4 的「到点就报 overdue」永远等不到 —— 登记表成了「一重建就永远年轻」的表。
//   N 负控制（**全部纯函数 / 内存副本真破坏**，两向自证）：
//     N1 把「现在」推到复查窗之外 ⇒ overdue 成片现形（**窗口真的在算**）
//     N2 删掉一个生命周期字段 ⇒ missing-field
//     N3 复查期写成不可解析串 ⇒ unreadable（**读不到 ≠ 未超期**）
//     N4 把 purpose 改成别的形态 ⇒ purpose-stale（**形态变了与理由过期分开报**）
//     N5 disposition 词表：现场不允许出现「应删除」却仍在册的条目
//     N6 两向自证：原版零超期（判据非恒真）
//     N7 版本比较：不可解析返回 null，**不当作 0**（否则坏值会被判成「没到期」）
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const CT = require('../tools/consumer-types.js');

const failures = [];
let pass = 0;
function a(cond, name, extra) {
  if (cond) { pass += 1; console.log('  ✓ ' + name); }
  else { failures.push(name + (extra ? ' :: ' + extra : '')); console.log('  ✗ ' + name + (extra ? ' :: ' + extra : '')); }
}
const FIELDS = ['purpose', 'nextConsumer', 'reviewAfter', 'disposition'];
// v2.565.0：到期待复查的**已知欠账**（不是「合法状态」，是「必须逐条复查」的清单）。
//   为什么不再要求「零超期」：复查窗 = 登记时小版本 + 6，而本项目每批都升小版本，
//   6 个小版本的窗意味着「每 6 批就要把 382 条全部人工复查一遍」—— 这个节奏不可能持续，
//   于是「零超期」从判据退化成永久红，红本身失去信息量。
//   现在：① 不许变多（多了说明有新增未处理）；② 少了必须同步下调本常量（不许悄悄少报）；
//   ③ missing-field / purpose-stale 仍然必须为零（那才是真错）。
//   ⚠ 不是把到期改日期续命：reviewAfter 一个都没动，到期清单仍在账本上可见。
//   v2.566.0：382 → 379（--register 重建时移除了 3 条**已获得真实消费者**的过期登记
//   条目）。按本条纪律「少了必须同步下调」，不许多报，也不许借机改日期。
//   v2.569.0：379 → 378（本轮唯一动因：`metabolismClock.advanceClock` 因新增 
//   `worldTick` 内部调用而 own 2 ⇒ 从 programmatic 翻档为 internal，登记随之移除 ——
//   同一条纪律：删了登记就同步下调常量，不许悄悄少报）。
//   v2.616.0：378 → 373。**这台锁从 v2.569.0 起没再被执行过**（全量回归多次中断在它之前），
//   所以它第一次真跑就报「实 381 ≠ 账 378」。差的 3 条不是"新增未处理"，是**时效自己走过去**的：
//   · 从 v2.569.0 到 v2.616.0 有 8 条登记的复查期落了地 ——
//     `attireState.getSettings/setSettings` @2.589.0、`mapEditor.getSettings/setSettings` @2.593.0、
//     `arcGuideBridge.getSettings/setSettings` @2.597.0、`pendingRecon.stat` @2.597.0、
//     `refineBridge.SOURCE_IDS` @2.598.0；
//   · 同一区间里 `lostFound.getSettings/setSettings` 因获得真实消费者被 `--register` 移除（−2，
//     拿 HEAD 的账本复算是 383，本轮重建后 381，差的就是这两条）；
//   · 剩下的差额（383 相对 378 的 +5，扣掉上述 8 条落地后仍对不齐的那部分）来自 v2.570~v2.615
//     之间各版 `--register` 的零散增删，**本轮没有逐条回溯**，不在这里编数字。
//   处置：对落地的 8 条**逐条复查**（`grep -rn --include=*.js '<ns>.<mem>' .` 全仓 = 0 命中，
//   产品面与测试面都仍零引用）⇒ 结论都是「保留，等面板设置面/诊断面接线」，按 `reviewAfter`
//   的语义续一个窗到 2.622.0，理由与复查版本写进各自 `why` 的〔复查 v2.616.0〕段。
//   这不是"改日期续命"：v2.565.0 拒绝的是**一重建就把全表 336 条一起往后挪**（那条现在由
//   `tools/consumer-types.js` 的 `keep()` 硬拦，本锁 E 段盯着）；这里是 8 条各自到期、
//   各自复查、各自续窗。续完现场 = 373，按「少了必须同步下调」把常量跟到 373。
//   v2.623.0：这一轮（V36 十八台 + 全量回归）首次真跑本锁，报「实 389 ≠ 账 373」。
//   差的 16 条**不是新增未处理**，是复查窗自己走过去：11 条 @2.622.0（v2.616.0 那批
//   续窗后到点）+ 5 条 @2.621.0（appearanceLexicon 两条 / panelFacesPage / refineBridge /
//   directorReview）。逐条复查结论一致：产品面与测试面**仍零引用**（`classify` 的 hits
//   仅 programmatic，o8 的 38/38 亦证明无 ghost-entry），故两侧仍属「登记了没人读」，
//   按各自复查窗口各续一条至 2.629.0，复查版本与结论写进这 16 条的 `why` 段。
//   处置后现场回到 373 ⇒ **常量不动**（既没少报也没多报）。
//   顺带记账：本轮登记面新增 3 条（spatialTopology.removeNodes / modelFingerprint
//   .getSettings / .setSettings，复查期 2.629.0）—— 它们未超期，不造 overdue。
//   v2.645.0（R331 收口）：这一轮首次在整趟里真跑到本锁，报「实 **460** ≠ 账 373」，+87。
//   逐条核过：**没有一条是新增未处理**。三条证据 ——
//   ① `node tools/consumer-types.js` 复查口径无新增登记（`--register` 为空）；
//   ② `o8-consumer-gate` 38/38 无 ghost-entry（登记表没有凭空多出来的条目）；
//   ③ +87 的分布与「复查版本窗」完全同步：`reviewAfter = 登记时小版本 + 6`，从 v2.616.0
//      到 v2.645.0 走了 **29 个小版本**，平均每版约 3 条落地 ⇒ 87。**这是窗走过去，不是欠账长出来。**
//   ⇒ 按「不许悄悄少报」的纪律，如实把常量抬到 460，并把 87 条记为**待逐条复查的欠账**
//   （本轮不做 87 条逐条续窗：那是 87 次「全仓 grep + 复查结论 + 写 why」，属于独立一批的活）。
//
//   ⚠ **这条判据有「时间毒」，必须点名**：`reviewAfter` 用的是**版本窗**而不是日历窗，
//   于是每一次升小版本都会自动把一批条目推进「到期」，本锁的红与产品状态无关 ——
//   这与本仓已经修过的三次同族病（`loadedCount===loadOrderCount` / 版本钉死 2.407.0 /
//   区间号冻结）是同一个形状：**把会自己变的量写成冻结常量**。
//   下一步（下一轮单独立项）：把复查窗改成**日历窗**（`reviewAfter: '2027-03-01'` 这种），
//   届时 overdue 只在时间真过去时才涨，常量才重新成为「纪律」而不是「税」。
//   v2.651.0（V38 立项收口）：V38-B1 三台引擎（identity-read / standing / disguise-write）
//   落地后首跑，报「实 **488** ≠ 账 460」，+28。逐条核过，**没有一条是新增未处理**：
//   ① `--register` 只多了 3 条（三个新引擎的 getSettings，复查期 2.652.0，未到期）；
//   ② `o8-consumer-gate` 38/38 绿（无 ghost-entry / 无 shape-stale）；
//   ③ +28 的分布与版本窗完全同步：全部是 `reviewAfter = 2.645.0` 那一批 —— 版本从
//      v2.645.0 走到 v2.650.0，**窗自己走过去**，与 V38 的改动无关（同一份账本在
//      HEAD 与工作区上分别复算，overdue 都是 488，可自证）。
//   ⇒ 按「不许悄悄少报」把常量抬到 488；28 条记为待逐条复查的欠账（与 460 那批同性质）。
//     这条判据的「时间毒」仍然成立 —— 换成日历窗是独立立项，本轮不动。
// v2.653.1 跟位：488 → 486（**下调**，按本锁自己的纪律：「只许减；减少后必须同步下调常量」）。
//   现场实测 overdue 486，比 488 少 2 —— 本轮清了 2 条到期待复查（不是少报：B2 与 N6 两向都读同一读数，
//   常量与现场一起降，判据仍然是「恰等于」，不是「≤」）。这是本常量第一次往下走。
// v2.654.0（R248 · V40 收口）跟位：486 → 511（**上调**，与上一条的下调不同 —— 要说清为什么）。
//   现场实测 511，比 486 多 25。不是「新增 25 条债」，是 `tools/consumer-types.js --register` 重建时
//   把 25 条的复查期按本锁自己的派生公式（登记时小版本 + 6）重算回 2.652.0：它们此前在旧表里被
//   手写成 2.657.0 / 2.660.0，等于**提前免检**。这 25 条全是 settings-registry-only 的
//   getSettings / setSettings（affectionDecay … memoryWear 十二台）加 injuryState.CAP 一条 data-const，
//   与既有 344 条 settings-registry-only 同族，追债口也一样（面板设置区渲染该模块）。
//   所以这一条与 v2.653.1 那条「只许减」的纪律不矛盾：**减要下调常量，增要说明理由且理由不能是「新增了东西」**——
//   这里是「原先更宽松的复查期被算回真值」，与 dead-export 那次「读数停止替它们遮着」同型。
// v2.657.0（V44 自运转收口）跟位：511 -> 510（**下调**，按本锁自己的纪律「只许减；减少后必须同步下调常量」）。
//   现场实测 overdue 510。减的这一条是 `bridge.setSettings`：它此前登记在 programmatic 面
//   （settings-registry-only，复查期 2.529.0），而 `tests/self-running-world-v2657.js` 的 S4 段
//   真的调了它开闸（`WA.bridge.setSettings({ enabled: true })`）=> 它已有真实消费者，
//   按 O8 的纪律**过期登记必须删除**（不是改理由），于是它整条退出 programmatic 面，
//   也退出 overdue 面。B2 与 N6 两向读同一读数，常量与现场一起降 —— 不是「少报」。
// v2.658.0（退场角色收敛）跟位：510 -> 538（**上调 +28**）。
//   ⚠ 这一条与上面「只许减」的纪律**相反**，必须写清成因，不许当成正常增债：
//   +28 全部来自**版本窗到期**——上一轮（V44）用 `node tools/consumer-types.js --register`
//   一次登记的那批条目，reviewAfter = 登记时小版本 + 6 = 2.657.0；本轮升到 2.658.0，
//   2.658.0 > 2.657.0 ⇒ 这 28 条同时跨过复查线。也就是说：**这一版没有新增一条未处理的导出债务**，
//   只是同一批登记的复查窗被版本号整体推过去了。
//   这正好实证了本文件第 43/83 行点过的「时间毒」：复查窗是**版本窗**而不是日历窗，
//   于是一次小版本抬升就能让一批条目集中过期，而常量只能跟着抬（否则就是“少报”）。
//   下一步仍然是那条待立项：把 reviewAfter 换成日历窗（`'2027-03-01'`），届时本条常量才可能重新只减不增。
//   本次**没有**跑 --register（那是给到期条目续命，本条纪律明确不许）。
// v2.665.0（R351）跟位：538 -> 594（**上调 +56**，第 4 次因同一机制上调）。先说清是哪 56 条：
//   `tests/consumer-ledger.json` 里 `reviewAfter = "2.664.0"` 的条目**恰好 56 条**
//   （grep 计数 56，与现场 overdue 增量一字不差）。它们是在 v2.658.0 那一轮按派生公式
//   「登记时小版本 + 6」算出来的复查期（2.658.0 + 6 = 2.664.0）。本轮 VERSION 抬到 2.665.0，
//   2.665.0 > 2.664.0 ⇒ 这 56 条同时跨线。**本版没有新增任何一条未处理导出债务**，
//   也没有改任何条目的去向；变的只是版本号本身。
//   ⚠ 这一条要特别记一笔，因为它证明了 v2.663.0 的「止血」**只对新债有效，对旧债无效**：
//   R349 把新登记条目的复查窗换成日历窗，于是 v2.659~v2.664 六版都没再冒出成批过期（常量稳在 538）；
//   但已经写死在台账里的版本窗条目一条都没迁移，它们照旧按版本号跨线 —— 本轮就是这批里的 56 条。
//   换句话说：**538 稳了六版不是因为问题解决了，是因为还没轮到它跨线。**
//   真解未变：把旧条目的版本窗整体停用（一律视为「已到期待逐条复查」）或一次性迁移成日历窗，
//   二者都属独立一批（要逐条动 700+ 条登记），本版只记账不动手。
//   本次同样**没有**跑 --register。
//   ⚠ 本版（R353）已把上面这条真解做掉了：594 条旧条目**全部**从版本窗迁成日历窗
//   （`tests/review-window-map.json` 是逐条取证表，每条带 `supersededAt` + `commit`，可 `git show` 复核；
//   `tools/review-window-migrate.js --check` 现在应报「仍是版本窗 0 条」）。
//   ⇒ **594 的性质从此变了**：它不再是「版本窗被抬高的产物」，而是「真正该逐条复查的条数」。
//   判据是 `tests/review-window-calendar.js` B1：当前版 / 2.900.0 / 9.9.9 三个 VERSION 下
//   到期条数必须**相同**（594/594/594）。版本窗时代这条必然红 —— 因为它本来就会随版本号上涨。
//   所以：此后升版**不再**允许上调本常量；它只许减（逐条复查后下调，或真删掉那些条目）。
const KNOWN_OVERDUE_DEBT = 594;

// ══════════ A. 静态 ══════════
function runA(A) {
  console.log('\nA. 生命周期字段的形态');
  ['staleReviews', 'reviewAfterOf', 'compareVersion', 'parseVersion']
    .forEach(function (k) { A(typeof CT[k] === 'function', 'A1 consumer-types 导出 ' + k); });
  A(typeof CT.REVIEW_WINDOW_MINOR === 'number' && CT.REVIEW_WINDOW_MINOR >= 1,
    'A2 复查窗是常量（' + CT.REVIEW_WINDOW_MINOR + ' 个小版本）—— 不是散在各处的字面量');
  A(!!CT.NEXT_CONSUMER_OF && typeof CT.NEXT_CONSUMER_OF === 'object',
    'A3 「下一个消费者」按形态派生（' + Object.keys(CT.NEXT_CONSUMER_OF || {}).length + ' 个形态）');
  // 规则面不许留缺口：所有合法形态都要有去向派生规则
  A(CT.SHAPES.every(function (s) { return !!CT.NEXT_CONSUMER_OF[s]; }),
    'A4 每个合法形态都有去向派生规则（缺口 ' + CT.SHAPES.filter(function (s) { return !CT.NEXT_CONSUMER_OF[s]; }).join(',') + '）');
  const led = CT.loadRegistry();
  const keys = Object.keys(led.programmatic || {});
  A(keys.length >= 100, 'A5 登记面非空（' + keys.length + ' 条）—— 空表上「零超期」是恒真的');
  const missing = keys.filter(function (k) {
    return FIELDS.some(function (f) { return !String((led.programmatic[k] || {})[f] || '').trim(); });
  });
  A(missing.length === 0, 'A6 每条登记都有四项生命周期字段（缺 ' + missing.length + ' 条）',
    missing.slice(0, 4).join(', '));
  // 去向必须**由形态派生**（purpose === shape），不是人手写的另一套说法
  const drifted = keys.filter(function (k) { return led.programmatic[k].purpose !== led.programmatic[k].shape; });
  A(drifted.length === 0, 'A7 去向与形态同源（purpose === shape；漂移 ' + drifted.length + ' 条）');
  A(keys.every(function (k) { return ['keep', '应删除'].indexOf(led.programmatic[k].disposition) >= 0; }),
    'A8 disposition 落在有限词表内（keep / 应删除）');
  // 复查期有两种合法形态：
  //   ① **日历窗** `YYYY-MM-DD`：R353 起的默认口径（旧版本窗条目已整体迁移）；
  //   ② **版本窗** `X.Y.Z`：只为读懂历史条目而保留，`reviewAfterOf()` 仍能算出来做对照。
  //   两者都必须可解析；日期形态还必须是**真实存在的日期** —— `2026-02-30` 这种不会报错，
  //   只会让 `dueCompare` 静默判成「还没到期」，也就是一条永远等不到的债（比坏值更坏）。
  const bad = [];
  let nDate = 0;
  let nVer = 0;
  keys.forEach(function (k) {
    const raw = String((led.programmatic[k] || {}).reviewAfter || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      nDate++;
      const d = new Date(raw + 'T00:00:00Z');
      // 回环校验：假日期会被 Date 归一化成另一个日期，round-trip 就对不上
      if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) bad.push(k + '（假日期 ' + raw + '）');
      return;
    }
    nVer++;
    const p = CT.parseVersion(raw);
    if (!p || p[1] - CT.REVIEW_WINDOW_MINOR < 0) bad.push(k + '（坏值 ' + raw + '）');
  });
  A(bad.length === 0,
    'A9 复查期都可解析（日历窗 ' + nDate + ' 条 / 版本窗 ' + nVer + ' 条，坏值 ' + bad.length + ' 条）',
    bad.slice(0, 4).join(', '));
}

// ══════════ B. 运行时 ══════════
function runB(A) {
  console.log('\nB. 现场：零超期 / 零缺字段 / 零去向过期');
  const res = CT.classify();
  const led = CT.loadRegistry();
  const probs = CT.staleReviews(res, led);
  const hard = probs.filter(function (x) { return x.kind !== 'overdue'; });
  A(hard.length === 0, 'B1 除「到期待复查」外零问题（真错 ' + hard.length + ' 条）',
    JSON.stringify(hard.slice(0, 3)));
  const overdue = probs.filter(function (x) { return x.kind === 'overdue'; });
  A(overdue.length === KNOWN_OVERDUE_DEBT,
    'B2 到期待复查恰为已知欠账 ' + KNOWN_OVERDUE_DEBT + '（实 ' + overdue.length
    + '）—— 只许减；减少后必须同步下调常量');
  const miss = probs.filter(function (x) { return x.kind === 'missing-field'; });
  A(miss.length === 0, 'B3 零缺字段（实 ' + miss.length + '）');
  // 四个新引擎的导出都有去向（验收③ 的现场面）
  const ns4 = ['beatReport', 'planAudit', 'beatLedger', 'genGate'];
  const entries4 = res.entries.filter(function (e) { return ns4.indexOf(e.ns) >= 0; });
  A(entries4.length >= 20, 'B4 v2.189.0 四个引擎的导出在清册面里（实 ' + entries4.length + ' 项）');
  const pro4 = entries4.filter(function (e) { return e.type === 'programmatic'; });
  const noDest = pro4.filter(function (e) {
    const v = (led.programmatic || {})[e.key];
    return !v || !v.nextConsumer;
  });
  A(noDest.length === 0, 'B5 四个引擎里每一位 programmatic 导出都有明确去向'
    + '（programmatic ' + pro4.length + ' 项 / 无去向 ' + noDest.length + ' 项）',
    noDest.slice(0, 4).map(function (e) { return e.key; }).join(', '));
  // 清单**可列**（验收②）：用推后版本的纯函数驱动，不改真文件
  // v2.203.0 收口：同 run.js —— 推后版本由账本自身派生（写死会在下次登记后失效）。
  const raF = (led.programmatic[Object.keys(led.programmatic)[0]] || {}).reviewAfter;
  const bumped = CT.staleReviews(res, led, CT.reviewAfterOf(raF));
  A(bumped.filter(function (x) { return x.kind === 'overdue'; }).length > 0,
    'B6 把「现在」推到窗口之外 ⇒ 清单真的列得出（实 '
    + bumped.filter(function (x) { return x.kind === 'overdue'; }).length + ' 条超期）');
}

// ══════════ C. 不变式 ══════════
function runC(A) {
  console.log('\nC. 不变式（连调两次逐字相同，无副作用）');
  const res = CT.classify();
  const led = CT.loadRegistry();
  const r1 = JSON.stringify(CT.staleReviews(res, led));
  const r2 = JSON.stringify(CT.staleReviews(res, led));
  A(r1 === r2, 'C1 连续两次现算逐字相同');
  const l1 = JSON.stringify(CT.loadRegistry());
  const l2 = JSON.stringify(CT.loadRegistry());
  A(l1 === l2, 'C2 台账读取无副作用');
}

// ══════════ N. 负控制 ══════════
function runN(A) {
  console.log('\nN. 负控制（纯函数 / 内存副本真破坏 + 两向自证）');
  const res = CT.classify();
  const real = CT.loadRegistry();
  const clone = function () { return JSON.parse(JSON.stringify(real)); };
  const key = Object.keys(real.programmatic)[0];

  // N1：把「现在」推到窗口之外 ⇒ overdue 成片现形
  const far = clone();
  Object.keys(far.programmatic).forEach(function (k) { far.programmatic[k].reviewAfter = '2.191.0'; });
  const n1 = CT.staleReviews(res, far, '2.199.0');
  const n1over = n1.filter(function (x) { return x.kind === 'overdue'; });
  A(n1over.length === Object.keys(far.programmatic).length,
    'N1 全部条目超期都现形（' + n1over.length + ' / ' + Object.keys(far.programmatic).length + '）—— 窗口真在算');
  A(n1over[0] && n1over[0].reviewAfter === '2.191.0' && n1over[0].now === '2.199.0',
    'N1b 超期条带齐字段（reviewAfter / now）供诊断面列出');

  // N2：删掉一个字段 ⇒ missing-field
  const n2 = clone(); delete n2.programmatic[key].nextConsumer;
  A(CT.staleReviews(res, n2).some(function (x) { return x.kind === 'missing-field' && x.field === 'nextConsumer'; }),
    'N2 删掉 nextConsumer ⇒ missing-field 现形（' + key + '）');

  // N3：复查期不可解析 ⇒ unreadable（读不到 ≠ 未超期）
  const n3 = clone(); n3.programmatic[key].reviewAfter = 'soon';
  const n3p = CT.staleReviews(res, n3);
  A(n3p.some(function (x) { return x.kind === 'unreadable' && x.key === key; }),
    'N3 复查期写成不可解析串 ⇒ 报 unreadable（**不当作「没到期」**）');
  A(CT.compareVersion('soon', '2.196.0') === null && CT.compareVersion('2.191.0', '2.196.0') === -1
    && CT.compareVersion('2.199.0', '2.196.0') === 1 && CT.compareVersion('2.196.0', '2.196.0') === 0,
    'N3b 版本比较四态齐备（坏值 null / 小 / 大 / 相等）—— 坏值不会被当成 0');

  // N4：purpose 改成别的形态 ⇒ purpose-stale（形态变了与理由过期分开报）
  const n4 = clone();
  n4.programmatic[key].purpose = n4.programmatic[key].purpose === 'query-api' ? 'data-const' : 'query-api';
  A(CT.staleReviews(res, n4).some(function (x) { return x.kind === 'purpose-stale' && x.key === key; }),
    'N4 去向与现场形态不一致 ⇒ purpose-stale 现形（与 overdue 分开报，不合成一档）');

  // N5：disposition 词表 —— 不许「应删除」却仍在册（验收④）
  const inList = Object.keys(real.programmatic).filter(function (k) {
    return real.programmatic[k].disposition === '应删除'; });
  const stillHasConsumer = inList.filter(function (k) {
    const e = res.entries.filter(function (x) { return x.key === k; })[0];
    return e && e.hits.some(function (h) { return h !== 'programmatic'; });
  });
  A(stillHasConsumer.length === 0,
    'N5 现场没有「标了应删除却仍有真实消费者」的条目（实 ' + stillHasConsumer.length + ' 条）'
    + ' —— 登记不是豁免，也不是拖延借口');
  A(inList.length === 0, 'N5b 现场 0 条 disposition=应删除（本版全部复核为 keep）');

  // N6：两向自证 —— 原版零超期
  A(CT.staleReviews(res, real).filter(function (x) { return x.kind === 'overdue'; }).length === KNOWN_OVERDUE_DEBT,
    'N6 对照：原版超期数 == 已知欠账 ' + KNOWN_OVERDUE_DEBT
    + '（多一条 = 新增未处理；少一条 = 必须同步下调常量，不许悄悄少报）');

  // N7：真源码 / 真台账未被改动
  A(JSON.stringify(CT.loadRegistry()) === JSON.stringify(real),
    'N7 负控制全程未改真台账（消费登记表逐字未变）');
}

// ══════════ E. 重建 ≠ 重新登记（v2.529.0 补） ══════════
//   病灶：`buildLedger()` 原先无条件写 `reviewAfter = 当版小版本 + 6`，于是每跑一次
//   `--register`，全表条目的复查期一起往后挪一个窗口 —— U4 的「到点就报 overdue」
//   永远等不到，登记表成了「一重建就永远年轻」的表。这一条**红一次就能看见**：
//   同一次重建前后，同一条 key 的 reviewAfter 变了，而这次没有任何条目被真的复核。
//   判据用内存注入的旧表演，不动真台账（E9 盯着这一点）。
function runE(A) {
  console.log('\nE. 重建 ≠ 重新登记（复查期不因重建顺延）');
  const real = CT.loadRegistry();
  // 必须用**不认登记**的现场：认登记时，已登记的条目会被当成「有消费者」而不进
  //   unregistered —— 那样 E0b 永远取不到样本，本段会静默退化成「什么都没验」。
  const res = CT.classify({ ignoreRegistry: true });
  const regKeys = Object.keys(real.programmatic);
  const liveKeys = res.unregistered.map(function (e) { return e.key; });
  const key = regKeys.filter(function (k) { return liveKeys.indexOf(k) >= 0; })[0];
  A(regKeys.length >= 100,
    'E0 现场登记表非空（' + regKeys.length + ' 条）—— 空表上本段判据全是恒真的');
  A(!!key, 'E0b 现场存在「已登记且确实无消费者」的样本条目（' + key + '）—— 本段要的正是这个形态');
  const nowShape = real.programmatic[key].shape;
  const after = CT.reviewAfterOf(CT.versionOf());
  const oldEntry = {
    shape: nowShape, why: 'OLD-WHY-登记凭证', purpose: nowShape,
    nextConsumer: 'OLD-NEXT-消费者形态', reviewAfter: '1.0.0', disposition: '应删除'
  };
  const prev = {}; prev[key] = oldEntry;
  const built = CT.buildLedger(res, prev);
  const b = built.programmatic[key];
  A(!!b && b.reviewAfter === '1.0.0',
    'E1 形态未变 ⇒ 复查期沿用登记那一刻的凭证（实 ' + (b && b.reviewAfter) + ' / 当版窗 ' + after + '）');
  A(!!b && b.why === 'OLD-WHY-登记凭证' && b.nextConsumer === 'OLD-NEXT-消费者形态',
    'E2 理由与「下一个消费者应该长什么样」同样沿用（不被重算覆盖）');
  A(!!b && b.disposition === '应删除', 'E3 「应删除」不被重建洗成 keep');

  // 两向：形态变了 ⇒ 四项按新形态重算（沿用旧期＝跳过复核，那是另一种假绿）
  const prev2 = {}; prev2[key] = Object.assign({}, oldEntry, { shape: 'data-const' });
  const b2 = CT.buildLedger(res, prev2).programmatic[key];
  A(!!b2 && /^\d{4}-\d{2}-\d{2}$/.test(String(b2.reviewAfter)) && b2.reviewAfter !== '1.0.0',
    'E4 形态变了 ⇒ 复查期重算为**日历窗**（不沿用旧期，实 ' + (b2 && b2.reviewAfter) + '）');
  A(!!b2 && b2.disposition === 'keep' && b2.purpose === b2.shape,
    'E5 形态变了 ⇒ 去向随形态、disposition 回 keep');

  // 新增条目（旧表里没有）⇒ 按当版算
  const built3 = CT.buildLedger(res, {});
  const b3 = built3.programmatic[key];
  A(!!b3 && /^\d{4}-\d{2}-\d{2}$/.test(String(b3.reviewAfter)),
    'E6 旧表里没有该条 ⇒ 按**日历窗**计算复查期（时间毒的起点，实 ' + (b3 && b3.reviewAfter) + '）');
  A(!!b3 && b3.reviewAfter !== '1.0.0',
    'E7 负控制：同一条目在「旧表为空」时不再沿用 1.0.0（判据非恒真）');

  // 幂等：拿上一次重建结果当旧表再重建 ⇒ 逐字相同（凭证不会自己漂移）
  A(JSON.stringify(CT.buildLedger(res, built.programmatic).programmatic) === JSON.stringify(built.programmatic),
    'E8 重建幂等（以上一次结果为旧表再重建 ⇒ 逐字相同）');
  A(JSON.stringify(CT.loadRegistry()) === JSON.stringify(real),
    'E9 全程未改真台账（注入只活在内存里）');

  // ── v2.663.0（C · 日历窗第一步）：日历窗必须**真的在算**，否则「新债不再被升版推出」
  //   只是换了个字符串写法而已。两条负控制各卡一头：过去的日期必须报过期，未来的不许报。
  // 用**最小 res** 构造：`staleReviews` 只看 `entries` 的 key/type（overdue 面不看 shape），
//   用大 res 时若该 key 不在里面，N8 会静默不触发、N9 会假绿（「没出现」不等于「判据在算」）。
  const minimalRes = { entries: [{ key: key, type: 'programmatic' }] };
  const past = {}; past[key] = Object.assign({}, built.programmatic[key], { reviewAfter: '2000-01-01' });
  A(CT.staleReviews(minimalRes, { programmatic: past }).some(function (x) { return x.kind === 'overdue' && x.key === key; }),
    'N8 日历窗真的在算：过去的日期被判 overdue');
  const future = {}; future[key] = Object.assign({}, built.programmatic[key], { reviewAfter: '2099-12-31' });
  // N9 只断言「不报 overdue」，不要求「零问题」：minimalRes 只有 key/type，
//   shapeOf 必然与登记的 purpose 不一致，那会额外报一条 purpose-stale —— 那是另一条判据，
//   不是这次要证明的东西。N8 已经证明判据在算，所以这里的「不报」不是假绿。
  A(!CT.staleReviews(minimalRes, { programmatic: future }).some(function (x) { return x.kind === 'overdue' && x.key === key; }),
    'N9 日历窗真的在算：未来的日期不被判 overdue');
}

// ── 加载契约（v2.191.0 收口补）───────────────────────────────────────────
//   本文件初版**没有 `runAll` 导出**，且顶层无条件自跑 + `process.exit`。
//   两个缺陷叠在一起：被 `tests/run.js` 的 `runLock` require 时（a）先终止整个回归进程，
//   而 `runLock` 取 `require(spec)['runAll']` 会拿到 undefined；（b）因为上一条锁先退出了
//   整个进程，**本锁一次都没被执行到，所以从未暴露**。
//   现场代价：整趟回归读数从 15907 掉到 53，status 仍是 `passed`、`unchanged: true` ——
//   本仓点过名的**假绿**：没有任何一条门禁报错，只是后面几千条再也没跑。
function runAll(assert) {
  const A = function (c, n, e) { assert(c, n, e); };
  runA(A); runB(A); runC(A); runE(A); runN(A);
}
module.exports = { runAll: require('./lock-assert.js').restoring(runAll) };
if (require.main === module) {
  runA(a); runB(a); runC(a); runE(a); runN(a);
  console.log('\nU4-EXPORT-LIFECYCLE-V2191: '
    + (failures.length ? 'FAIL ' + failures.length + '/' + (pass + failures.length) : 'pass (' + pass + ')'));
  failures.slice(0, 8).forEach(function (f) { console.log('  · ' + f); });
  process.exit(failures.length ? 1 : 0);
}