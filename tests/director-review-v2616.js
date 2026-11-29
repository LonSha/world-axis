// WorldAxis tests/director-review-v2616.js (v2.616.0) — 生成前审稿台专锁（RVW-1）
//
// 锁的是什么：`engines/director-review.js` 管的是「这一轮世界状态对模型说的话，要不要现在放行」。
//   本仓此前注入是**一次成型**的：render/inject 拼完直接落地，玩家要到正文出来才知道说了什么。
//   实测 `grep 'reviewBefore|审稿模式|放行正文'` 零命中 —— 缺口是真的。
//
// 本模块**刻意不做阻塞式确认**（那会让宿主一直等、违背 interceptor「不改生成时序」、
//   且在无头回归里无法被判据证明）。做的是「暂存 + 显式放行」：stage → 面板四态 → 下一轮 consume。
//   因此本测试的**核心判据**是那几个「拿不到」：
//     · 没放行时 consume 必须给不出稿件（B5 / N1）
//     · 过期稿件必须被丢弃而不是冒充本轮已审（B13 / B14 / N2）
//     · 白名单外的决策必须被拒（B11 / N3）
//     · 关闭时 stage 不得写任何状态（B2 / N4）
//
// 四段（与 director-redline-v2616 / settle-v2830 同形）：
//   A 导出面与装载面 —— 接口齐全、顶层零依赖、模块可独立装载
//   B 行为面     —— 四态语义 / 未审取不走 / 过期即弃 / 覆盖如实报（逐条真跑）
//   C 不变式面   —— 零落盘 / 零 store 写 / 零模型调用 / 不碰注入落地（源码级复算，不靠注释）
//   N 真源码破坏 —— 每个判据就地破坏后必须现形（双向性），否则判据本身是假的
//
// 纪律：本文件不落任何持久痕迹（N5 哨兵扫描）；不写 localStorage（settingsBus 走内存桩）。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const REL = 'engines/director-review.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');

const TAG = '__rvw_v2616_';

/**
 * 一次性把模块（或其被破坏的副本）装进一个干净的全局面。
 * @param {{src?:string, settings?:object, round?:number, noBus?:boolean}} opts
 */
function boot(opts) {
  const o = opts || {};
  const g = {};
  g.window = g;
  g.console = { log: function () {}, warn: function () {} };
  const cfg = o.emptySettings
    ? {}   // 新装用户：settingsBus.read() 就是空 ⇒ getSettings 回落到 DEF
    : Object.assign({ enabled: true, maxAgeRounds: 1 }, o.settings || {});
  const wrote = [];
  const store = { evolution: { round: (typeof o.round === 'number') ? o.round : 5 } };
  g.WorldAxis = {
    clock: { now: function () { return 1000; }, wallNow: function () { return 1000; } },
    store: { get: function () { return store; } },
    log: function () {},
    registerModule: function () {}
  };
  if (!o.noBus) {
    g.WorldAxis.settingsBus = {
      read: function () { return cfg; },
      normalize: function (_r, v) { return v; },
      // 桩必须**真回写**：真实 settingsBus.saveOrThrow 是持久化的，否则
      //   「abort 关闭审稿模式」之后 getSettings() 还读到 true，判据会假红（也会掩盖真 bug）。
      saveOrThrow: function (_r, v) { wrote.push(v); Object.assign(cfg, v); }
    };
  }
  const src = o.src || SRC;
  const fn = new Function('window', 'global', 'console', 'require', 'module', 'exports', src);
  fn(g, g, g.console, require, { exports: {} }, {});
  return { WA: g.WorldAxis, wrote: wrote, cfg: cfg, store: store };
}

/** 判据集：doc 里点名的每条边界各一条，逐条可复算。 */
function runAll(a) {
  // A 面：装载与导出 ══════════════════════════════════════════════
  const b0 = boot();
  const RV = b0.WA.directorReview;
  a(!!RV, 'rvw/A1: 模块装载后 WA.directorReview 存在');
  ['stage', 'consume', 'decide', 'pending', 'view', 'getSettings', 'setSettings', 'stat', 'ACTIONS', 'VERSION']
    .forEach(function (k) { a(RV && RV[k] !== undefined, 'rvw/A2: 导出面含 ' + k); });
  a(RV.VERSION === '2.616.0', 'rvw/A3: 版本号 2.616.0（实测 ' + RV.VERSION + '）');
  a(RV.ACTIONS.join(',') === 'approve,rerun,skip,abort',
    'rvw/A4: 四态白名单逐字（实测 ' + RV.ACTIONS.join(',') + '）');
  // 顶层零依赖：settingsBus 缺席也照样装载（settings() 有 DEF 兜底）
  const bNoBus = boot({ noBus: true });
  a(!!bNoBus.WA.directorReview, 'rvw/A5: settingsBus 缺席时仍可装载（顶层零依赖）');
  a(bNoBus.WA.directorReview.getSettings().enabled === false,
    'rvw/A5: 无 settingsBus 时回落到 DEF（enabled=false）而不是抛');

  // B 面：行为 ══════════════════════════════════════════════════
  // B1 默认关 —— 用「新装用户」面读 DEF（settingsBus.read() 为空）
  const bDef = boot({ emptySettings: true });
  a(bDef.WA.directorReview.getSettings().enabled === false, 'rvw/B1: DEF.enabled=false（默认关）');
  a(bDef.WA.directorReview.getSettings().maxAgeRounds === 1, 'rvw/B1: DEF.maxAgeRounds=1');

  // B2 关闭时 stage 不写任何状态（这是「默认关」的全部意义）
  const bOff = boot({ settings: { enabled: false } });
  const offR = bOff.WA.directorReview.stage({ blocks: [{ source: 'a', text: 'x' }] });
  a(offR.ok === false && offR.reason === 'disabled', 'rvw/B2: 关闭时 stage 报 disabled');
  a(bOff.WA.directorReview.stat().stages === 0, 'rvw/B2: 关闭时 stages 计数不动（零写）');
  a(bOff.WA.directorReview.pending().ok === false, 'rvw/B2: 关闭时没有待审（未偷偷存下）');
  a(bOff.wrote.length === 0, 'rvw/B2: 关闭时 settingsBus 一次没写');

  // B3 开启后收稿
  const b1 = boot();
  const R1 = b1.WA.directorReview;
  const s1 = R1.stage({ blocks: [{ source: 'director', text: '甲' }, { source: 'redline', text: '乙' }], round: 5 });
  a(s1.ok === true, 'rvw/B3: stage ok');
  a(s1.count === 2, 'rvw/B3: count=2（实测 ' + s1.count + '）');
  a(s1.round === 5, 'rvw/B3: round 沿用入参 5');
  a(s1.overwritten === 0, 'rvw/B3: 首份稿 overwritten=0');
  a(R1.stat().stages === 1, 'rvw/B3: stages 计数 +1');

  // B4 空白稿件被拒（不能把空稿当有效稿件排队）
  const r4 = R1.stage({ blocks: [{ source: 'x', text: '   ' }, { source: 'y', text: '' }] });
  a(r4.ok === false && r4.reason === 'empty-draft', 'rvw/B4: 全空白稿 ⇒ empty-draft');
  a(R1.stat().refused === 1, 'rvw/B4: refused 计数如实 +1');
  a(R1.pending().blocks.length === 2, 'rvw/B4: 上一份有效稿没被空稿顶掉');

  // B5 **未放行时 consume 必须给不出稿件** —— 本模块存在的理由
  const r5 = R1.consume({ round: 5 });
  a(r5.ok === false && r5.reason === 'not-approved', 'rvw/B5: 未放行 ⇒ consume 拒给（not-approved）');
  a(r5.text === '', 'rvw/B5: 未放行时 text 为空串（不泄漏半个字）');
  a(R1.stat().consumes === 0, 'rvw/B5: consumes 计数不动');

  // B6 approve 后可取走，且取走后不再有
  const d6 = R1.decide('approve');
  a(d6.ok === true && d6.action === 'approve', 'rvw/B6: approve 受理');
  a(d6.count === 2, 'rvw/B6: approve 报出待审条数 2');
  const r6 = R1.consume({ round: 5 });
  a(r6.ok === true, 'rvw/B6: 放行后 consume ok');
  a(r6.text === '甲\n\n乙', 'rvw/B6: 文本按 \\n\\n 拼接（实测 ' + JSON.stringify(r6.text) + '）');
  a(r6.blocks.length === 2, 'rvw/B6: blocks 带 source');
  a(R1.pending().ok === false, 'rvw/B6: 取走后没有待审（不重复注入）');
  const r6b = R1.consume({ round: 5 });
  a(r6b.ok === false && r6b.reason === 'no-pending', 'rvw/B6: 二次 consume ⇒ no-pending');

  // B7 覆盖：后到者胜，但**如实报**被覆盖条数
  const b7 = boot();
  const R7 = b7.WA.directorReview;
  R7.stage({ blocks: [{ source: 'a', text: '1' }, { source: 'b', text: '2' }, { source: 'c', text: '3' }], round: 5 });
  const s7 = R7.stage({ blocks: [{ source: 'z', text: '9' }], round: 5 });
  a(s7.overwritten === 3, 'rvw/B7: 覆盖旧稿如实报 3 条（实测 ' + s7.overwritten + '）');
  a(R7.stat().overwritten === 3, 'rvw/B7: 累计 overwritten=3');
  a(R7.pending().blocks.length === 1, 'rvw/B7: 只剩新稿 1 条');

  // B8 rerun 丢稿（下一轮由调用方重新合成）
  const b8 = boot();
  const R8 = b8.WA.directorReview;
  R8.stage({ blocks: [{ source: 'a', text: '1' }], round: 5 });
  const d8 = R8.decide('rerun');
  a(d8.ok === true && d8.count === 1, 'rvw/B8: rerun 受理并报条数');
  a(R8.pending().ok === false, 'rvw/B8: rerun 后待审清空');
  a(R8.stat().reruns === 1, 'rvw/B8: reruns 计数 +1');

  // B9 skip 丢稿
  const b9 = boot();
  const R9 = b9.WA.directorReview;
  R9.stage({ blocks: [{ source: 'a', text: '1' }], round: 5 });
  a(R9.decide('skip').ok === true, 'rvw/B9: skip 受理');
  a(R9.pending().ok === false, 'rvw/B9: skip 后待审清空');
  a(R9.getSettings().enabled === true, 'rvw/B9: skip **不改变**开关（只是这一轮不要）');

  // B10 abort 清空并关闭审稿模式
  const b10 = boot();
  const R10 = b10.WA.directorReview;
  R10.stage({ blocks: [{ source: 'a', text: '1' }], round: 5 });
  a(R10.decide('abort').ok === true, 'rvw/B10: abort 受理');
  a(R10.pending().ok === false, 'rvw/B10: abort 后待审清空');
  a(R10.getSettings().enabled === false, 'rvw/B10: abort 语义 = 关闭审稿模式（回到每轮自动注入）');
  a(b10.wrote.length === 1, 'rvw/B10: abort 确实写了一次设置（唯一允许的写）');

  // B11 白名单外的决策一律拒收，且**不动稿件**
  const b11 = boot();
  const R11 = b11.WA.directorReview;
  R11.stage({ blocks: [{ source: 'a', text: '1' }], round: 5 });
  const d11 = R11.decide('nuke');
  a(d11.ok === false && d11.reason === 'bad-action', 'rvw/B11: 未知动作 ⇒ bad-action');
  a(R11.pending().ok === true, 'rvw/B11: 被拒的决策**没有**动掉待审稿');
  a(R11.stat().refused === 1, 'rvw/B11: refused 计数 +1');
  a(R11.getSettings().enabled === true, 'rvw/B11: 被拒不改变开关');

  // B12 无待审时决策 ⇒ no-pending（不静默成功）
  //   注意必须另起一个干净实例：B11 里那次被拒的 nuke **没有**动掉待审稿（这正是 B11 的判据），
  //   若复用 R11，这里 approve 会成功——那是用例串味，不是模块 bug。
  const b12 = boot();
  const d12 = b12.WA.directorReview.decide('approve');
  a(d12.ok === false && d12.reason === 'no-pending', 'rvw/B12: 无待审时 decide ⇒ no-pending');
  a(b12.WA.directorReview.getSettings().enabled === true, 'rvw/B12: 被拒不改变开关');

  // B13 过期即弃：maxAgeRounds=1，稿在 round 5，round 8 来取 ⇒ stale
  const b13 = boot({ round: 8 });
  const R13 = b13.WA.directorReview;
  R13.stage({ blocks: [{ source: 'a', text: '旧' }], round: 5 });
  R13.decide('approve');
  const r13 = R13.consume({ round: 8 });
  a(r13.ok === false && r13.reason === 'stale', 'rvw/B13: 超龄稿件 ⇒ stale（不拿旧稿冒充本轮已审）');
  a(R13.pending().ok === false, 'rvw/B13: stale 时稿件已被丢弃');

  // B14 stale 如实报 dropped 与 age（不能只说「失败了」）
  a(r13.dropped === 1, 'rvw/B14: stale 报出丢弃条数 1（实测 ' + r13.dropped + '）');
  a(r13.age === 3, 'rvw/B14: stale 报出超龄轮数 3（实测 ' + r13.age + '）');
  a(R13.stat().stale === 1, 'rvw/B14: stale 计数 +1');

  // B15 边界内不算过期：maxAgeRounds=1，age=1 应当放行
  const b15 = boot();
  const R15 = b15.WA.directorReview;
  R15.stage({ blocks: [{ source: 'a', text: '近' }], round: 5 });
  R15.decide('approve');
  const r15 = R15.consume({ round: 6 });
  a(r15.ok === true, 'rvw/B15: age=1 且 maxAgeRounds=1 ⇒ 仍放行（边界是 >，不是 >=）');

  // B16 pending() 是只读视图，**不消耗**
  const b16 = boot();
  const R16 = b16.WA.directorReview;
  R16.stage({ blocks: [{ source: 'a', text: '一二三' }], round: 5 });
  const p1 = R16.pending();
  const p2 = R16.pending();
  a(p1.ok === true && p2.ok === true, 'rvw/B16: 连续两次 pending 都有（不消耗）');
  a(p1.blocks[0].chars === 3, 'rvw/B16: 视图带 chars=3（实测 ' + p1.blocks[0].chars + '）');
  a(p1.approved === false, 'rvw/B16: 未放行时 approved=false');
  a(p1.age === 0, 'rvw/B16: 同龄稿 age=0');

  // B17 view() 聚合面：设置 + 待审 + 计数 + 四态
  const b17 = boot();
  const R17 = b17.WA.directorReview;
  R17.stage({ blocks: [{ source: 'a', text: '1' }], round: 5 });
  const v = R17.view();
  a(v.settings && v.pending && v.stat && v.actions, 'rvw/B17: view 含 settings/pending/stat/actions 四面');
  a(v.actions.length === 4, 'rvw/B17: view 暴露四态');
  a(v.pending.ok === true, 'rvw/B17: view 带着待审稿');
  a(typeof v.stat.stages === 'number', 'rvw/B17: view 带计数读数');

  // B18 stat() 返回副本：外部改它不影响内部
  const st = R17.stat();
  st.stages = 999;
  a(R17.stat().stages === 1, 'rvw/B18: stat 返回副本（外部改写不回灌内部）');

  // C 面：不变式（源码级复算，不靠注释）════════════════════════════
  // 【先剥注释再判】：本模块头部文档**逐字写着** `store.transact` / `setExtensionPrompt`
  //   这类「为什么不做」的词。若直接在原文上 indexOf，判据会被自己的注释喂饱 ——
  //   每条都是假绿。这正是本仓反复踩的「注释喂绿」形态（director-redline 那轮已踩过一次）。
  const CODE = SRC
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');

  // C1 零落盘
  a(CODE.indexOf('localStorage.setItem') < 0, 'rvw/C1: 代码面无 localStorage.setItem（设置走 settingsBus）');
  a(CODE.indexOf('sessionStorage') < 0, 'rvw/C1: 代码面无 sessionStorage');

  // C2 零 store 写：只允许 store.get
  a(CODE.indexOf('store.transact') < 0, 'rvw/C2: 代码面无 store.transact（零写入）');
  a(CODE.indexOf('store.save') < 0 && CODE.indexOf('store.set') < 0, 'rvw/C2: 代码面无 store.save / store.set');
  a(CODE.indexOf('store.get') >= 0, 'rvw/C2: 代码面确实只读 store.get（在场而非缺席）');

  // C3 零模型调用
  ['fetch(', 'XMLHttpRequest', 'generateQuietPrompt', 'chatCompletion', 'requestCompletion']
    .forEach(function (k) { a(CODE.indexOf(k) < 0, 'rvw/C3: 代码面无 ' + k + '（不花 token）'); });

  // C4 不碰注入落地（落地仍由 render/inject 做，本模块只管时机）
  a(CODE.indexOf('setExtensionPrompt') < 0, 'rvw/C4: 代码面不调 setExtensionPrompt');
  a(CODE.indexOf('applyInjections') < 0, 'rvw/C4: 代码面不调 render/inject.applyInjections');

  // C5 不碰聊天帧与聊天元数据（这是上游实现的坑，本仓明确不走）
  a(CODE.indexOf('.mes =') < 0, 'rvw/C5: 代码面不改任何 .mes（零改写聊天帧）');
  a(CODE.indexOf('chat_metadata') < 0 && CODE.indexOf('chatMetadata') < 0,
    'rvw/C5: 代码面不碰 chat_metadata（待审稿只在进程态）');

  // C6 四态白名单是**结构**保证
  a(/const REVIEW_ACTIONS = \['approve', 'rerun', 'skip', 'abort'\];/.test(SRC),
    'rvw/C6: REVIEW_ACTIONS 白名单字面量在（拒收判据才有落脚点）');
  a(CODE.indexOf('REVIEW_ACTIONS.indexOf(act) < 0') >= 0, 'rvw/C6: 白名单判据真在代码路径上');
  // C6b 常量名不得撞 core/permissions.js 的 ACTIONS（contract-scan 按名比枚举值域，
  //   撞名会让两份**毫无关系**的白名单被报成「同名枚举值域不一致」——那是假警报，
  //   但它每次都会把真漂移淹掉。改名是本仓对这类碰撞的标准解法）。
  a(SRC.indexOf('const ACTIONS =') < 0, 'rvw/C6b: 不用裸名 ACTIONS（避开 core/permissions.js 的同名枚举）');
  const permSrc = fs.readFileSync(path.join(BASE, 'core/permissions.js'), 'utf8');
  a(/const ACTIONS = \[/.test(permSrc), 'rvw/C6b: permissions.js 里确实有同名 ACTIONS（说明这条避让是必要的）');

  // C7 唯一墙钟读取点共现守卫（G20 口径）
  a(/WA\.clock\.now\(/.test(SRC), 'rvw/C7: 走 WA.clock.now（唯一墙钟口）');
  a(/try \{ return WA\.clock\.now\(site\); \} catch \(e\) \{ return Date\.now\(\); \}/.test(SRC),
    'rvw/C7: 守卫 fallback 与 WA.clock.now 同在一行（否则会被归为裸调）');

  // N5 哨兵不泄漏
  const leak = [];
  try {
    Object.keys(global.localStorage || {}).forEach(function (k) { if (k.indexOf(TAG) === 0) leak.push(k); });
  } catch (e) { /* 无 localStorage 即无泄漏 */ }
  a(leak.length === 0, 'rvw: [N5] 哨兵未泄漏（' + (leak.join(',') || 'none') + '）');
}

/** 真源码破坏：每个关键判据就地破坏后必须现形（否则判据是假的）。 */
function runNegative(a) {
  // N1 摘掉「未放行不得取走」⇒ B5 必须现形（未审也能拿走）
  const broken1 = SRC.replace('if (!__pending.approved)', 'if (false)');
  a(broken1 !== SRC, 'rvw/N1: 破坏锚点「未放行不得取走」命中（锚点未漂移）');
  {
    const b = boot({ src: broken1 });
    const R = b.WA.directorReview;
    R.stage({ blocks: [{ source: 'a', text: '密' }], round: 5 });
    const r = R.consume({ round: 5 });
    a(r.ok === true && r.text === '密',
      'rvw/N1: 摘掉放行判据 ⇒ 未审稿被取走（说明该判据真在拦）');
    // 对照组：完好源码下同一序列必须拿不到
    const b2 = boot();
    b2.WA.directorReview.stage({ blocks: [{ source: 'a', text: '密' }], round: 5 });
    a(b2.WA.directorReview.consume({ round: 5 }).ok === false, 'rvw/N1: 对照组（完好源码）拿不到');
  }

  // N2 摘掉过期判据 ⇒ B13 必须现形（旧稿被冒充成本轮）
  const broken2 = SRC.replace('if (age > maxAge)', 'if (false)');
  a(broken2 !== SRC, 'rvw/N2: 破坏锚点「过期即弃」命中');
  {
    const b = boot({ src: broken2, round: 9 });
    const R = b.WA.directorReview;
    R.stage({ blocks: [{ source: 'a', text: '旧' }], round: 5 });
    R.decide('approve');
    const r = R.consume({ round: 9 });
    a(r.ok === true && r.text === '旧',
      'rvw/N2: 摘掉过期判据 ⇒ 4 轮前的旧稿被当本轮注入（说明该判据真在拦）');
  }

  // N3 摘掉白名单判据 ⇒ B11 必须现形（未知动作被受理）
  const broken3 = SRC.replace('if (REVIEW_ACTIONS.indexOf(act) < 0)', 'if (false)');
  a(broken3 !== SRC, 'rvw/N3: 破坏锚点「白名单拒收」命中');
  {
    const b = boot({ src: broken3 });
    const R = b.WA.directorReview;
    R.stage({ blocks: [{ source: 'a', text: '1' }], round: 5 });
    const d = R.decide('nuke');
    a(d.ok === true, 'rvw/N3: 摘掉白名单 ⇒ 未知动作 nuke 被受理（说明该判据真在拦）');
    a(R.getSettings().enabled === false,
      'rvw/N3: 且 nuke 一路落到 abort 分支把审稿关了 —— 正是白名单要防的那种静默副作用');
  }

  // N4 摘掉 stage 的关闭早退 ⇒ B2 必须现形（关闭时也写状态）
  const broken4 = SRC.replace(
    "if (!cfg.enabled) return { ok: false, reason: 'disabled', round: 0, count: 0, overwritten: 0 };",
    'if (false) return null;'
  );
  a(broken4 !== SRC, 'rvw/N4: 破坏锚点「stage 关闭早退」命中');
  {
    const b = boot({ src: broken4, settings: { enabled: false } });
    const R = b.WA.directorReview;
    const r = R.stage({ blocks: [{ source: 'a', text: 'x' }], round: 5 });
    a(r.ok === true, 'rvw/N4: 摘掉早退 ⇒ 关闭状态下也收稿（说明早退真在拦）');
    a(R.stat().stages === 1, 'rvw/N4: 摘掉早退后 stages 也被写了（零写判据会红）');
  }

  // N5 摘掉 stale 的丢弃与计数 ⇒ B14 必须现形
  const broken5 = SRC.replace('__pending = null;\n      __stat.stale += 1;', '__stat.stale += 1;');
  a(broken5 !== SRC, 'rvw/N5b: 破坏锚点「stale 丢弃」命中');
  {
    const b = boot({ src: broken5, round: 9 });
    const R = b.WA.directorReview;
    R.stage({ blocks: [{ source: 'a', text: '旧' }], round: 5 });
    R.decide('approve');
    R.consume({ round: 9 });
    a(R.pending().ok === true, 'rvw/N5b: 摘掉丢弃 ⇒ 过期稿仍滞留在待审（会反复报 stale 又永不消失）');
  }
}

function runBoth(a) {
  runAll(a);
  runNegative(a);
}

if (require.main === module) {
  let pass = 0, fail = 0;
  const a = function (cond, name) {
    if (cond) pass++;
    else { fail++; console.log('  x ' + name); }
  };
  try { runBoth(a); } catch (e) { fail++; console.log('  x threw: ' + (e && e.stack)); }
  if (fail) { console.log('DIRECTOR-REVIEW-V2616: FAIL ' + fail + ' / ' + (pass + fail)); process.exit(1); }
  console.log('DIRECTOR-REVIEW-V2616: pass (' + pass + ')');
}
module.exports = { runBoth: runBoth };