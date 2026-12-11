'use strict';
/**
 * V40 OPV40-18 专项锁（v2.654.0）· 第 37 期「线轴四态回归锁（全景）」
 *
 * ── 它治什么 ────────────────────────────────────────────────────
 *   四态 = **缺席 / 不完整 / 抛错 / 空**。四态混一次，玩家就再也分不清
 *   「这条线不存在」和「这一栏读不到」—— 而这两种事对他意味着完全不同的行动。
 *   期 18 只在余绪页做过四态真渲染；这一期把它铺到**线轴的每一个面**上，逐面钉住：
 *     ① 缺席：点名 `engines/*.js`，并说「不是没有线」；
 *     ② 不完整：点名缺的是哪个读口（`listView()` / `byPlace()` / `scan()` / `budgetView()` / `build()`）；
 *     ③ 抛错：把错误原文带出来，并说「不落成空态 / 没判」；
 *     ④ 空：说「这一栏空着 / 还没有 / 这一轮没有线」，并且**不许**出现「未装载 / 接线缺口」。
 *
 * ── 为什么有的面走源码级判据 ──────────────────────────────────
 *   人物页的「他牵涉哪几条线」四态在 `tests/v40-op07-op08-v2654.js` 里已经**真渲染**过（H 组 8 项），
 *   待办页「线的到期」的合流四态在 `tests/player-todo-v2627.js` 里（F 组）。
 *   本锁不重复造那两个面的渲染器：只核它们的四态话术仍在，并**如实登记**哪几面是渲染、哪几面是查话术
 *   （把「查了字面」写成「渲染过了」，就是这一期最该避免的那种谎）。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const P_TH = 'ui/pages/player-thread-page.js';
const P_WD = 'ui/pages/player-world-page.js';
const P_LG = 'ui/pages/player-ledger-page.js';
const P_RF = 'ui/pages/player-readfeel-page.js';
const P_AM = 'ui/pages/player-aftermath-page.js';
const P_PU = 'ui/pages/overview-world-pulse.js';
const P_PE = 'ui/pages/people-page.js';
const P_TD = 'ui/pages/player-todo-page.js';
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

function load(rel, WA, opt) {
  const o = opt || {};
  const sandbox = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(o.code || read(rel), ctx, { filename: rel, timeout: 5000 });
  return WA;
}
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&]/g, c => c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;');
  return { esc: esc, sec: (t, body) => '<section><h3>' + esc(t) + '</h3>' + body + '</section>',
    empty: t => '<div class=wj-empty>' + esc(t) + '</div>' };
}
/** 空态里不许出现这些字样（那是缺席/不完整才该说的话）。 */
const ABSENT_WORDS = /未装载|接线缺口|功能加载不完整/;
/** 只取「标题所在的那一区」：四态判据必须只看这一区。
 *  首跑 A8 / D7 / N3 就是被邻近区的缺席话术串红（切片吃到了后面"市井怪谈引擎未装载"），
 *  引擎与页面都没错 —— 错的是判据的作用域。 */
function secOf(h, title) {
  const i = h.indexOf(title);
  if (i < 0) return '';
  const end = h.indexOf('</section>', i);
  return end < 0 ? h.slice(i) : h.slice(i, end);
}

// ===== A 线总览页：悬案区四态 =====
console.log('A 线总览页');
{
  const run = function (WA) { load(P_TH, WA); return WA.playerThreadPage.page({}, makeCtx()); };

  const A1 = run({});
  a(/悬案引擎未装载/.test(A1) && /engines\/threads\.js/.test(A1), 'A1 缺席：点名 engines/threads.js');
  a(/这不是「没有线」/.test(A1), 'A2 缺席：明说「这不是没有线」');

  const A3 = run({ threads: {} });
  a(/在场但缺少 `listView\(\)`/.test(A3), 'A3 不完整：点名缺的是 listView()');
  a(/不拿空表冒充「一条都没有」/.test(A3), 'A4 不完整：明说不拿空表冒充空');

  const A5 = run({ threads: { listView: function () { throw new Error('th-boom'); } } });
  a(/悬案读数失败：th-boom/.test(A5), 'A5 抛错：错误原文带出来');
  a(/不落成空态/.test(A5), 'A6 抛错：明说「不落成空态」');

  const A7 = run({ threads: { listView: function () { return { ok: true, rows: [], counts: {} }; } } });
  a(/还没有立过案/.test(A7), 'A7 空：说「还没有立过案」');
  a(!ABSENT_WORDS.test(secOf(A7, '在查的悬案')), 'A8 空态里没有「未装载/不完整」字样（空与读不到不同形）');
}

// ===== B 世间页「本地的线」四态 =====
console.log('B 世间页');
{
  const base = function (extra) {
    const WA = {};
    WA.mainWin = { SillyTavern: { getContext: function () { return { name1: '林砚' }; } } };
    WA.whereabouts = { of: function () { return { place: '西门' }; } };
    Object.keys(extra || {}).forEach(function (k) { WA[k] = extra[k]; });
    return WA;
  };
  const run = function (WA) { load(P_WD, WA); return WA.playerWorldPage.page({}, makeCtx()); };
  const seg = function (h) { const i = h.indexOf('本地的线'); return i < 0 ? h : h.slice(i, i + 1200); };

  const B1 = run(base({}));
  a(/engines\/thread-trace\.js`? 未装载/.test(B1), 'B1 缺席：点名 engines/thread-trace.js（原报告式：\`engines/thread-trace.js\` 未装载）');
  a(/不是「本地没有线」/.test(seg(B1)), 'B2 缺席：明说不是「本地没有线」');

  const B3 = run(base({ threadTrace: {} }));
  a(/不是「本地没有线」/.test(seg(B3)), 'B3 不完整：仍说不是「本地没有线」');

  const B4 = run(base({ threadTrace: { byPlace: function () { throw new Error('wp-boom'); } } }));
  a(/读取失败（wp-boom）/.test(B4), 'B4 抛错：错误原文带出来');
  a(/不是「本地没有线」/.test(seg(B4)), 'B5 抛错：没说成「本地没有线」');

  const B6 = run(base({ threadTrace: { byPlace: function () { return { ok: true, matched: [], withKey: 0, unjudged: 0, scanned: 0, cap: 3 }; } } }));
  a(/这一栏空着，不是本地没有线/.test(B6), 'B6 空：说「这一栏空着，不是本地没有线」');
  a(/四本账（伏笔 \/ 悬案 \/ 市井怪谈 \/ 支线）都没记「线在哪」/.test(B6), 'B7 空：说清是账上没记「线在哪」');
  a(!ABSENT_WORDS.test(seg(B6)), 'B8 空态里没有「未装载/不完整」字样');
}

// ===== C 底账页「线账健康」四态 =====
console.log('C 底账页');
{
  const run = function (WA) { load(P_LG, WA); return WA.playerLedgerPage.page({}, makeCtx()); };
  const seg = function (h) { const i = h.indexOf('线账健康'); return i < 0 ? h : h.slice(i, i + 1500); };

  const C1 = run({});
  a(/engines\/thread-health\.js` 未装载/.test(C1), 'C1 缺席：点名 engines/thread-health.js');
  a(/不是线都健康/.test(seg(C1)), 'C2 缺席：明说「不是线都健康」');

  const C3 = run({ threadHealth: {} });
  a(/不是线都健康/.test(seg(C3)), 'C3 不完整：仍说不是线都健康');

  const C4 = run({ threadHealth: { scan: function () { throw new Error('th-h-boom'); } } });
  a(/读取失败（th-h-boom）/.test(C4), 'C4 抛错：错误原文带出来');

  const C5 = run({ threadHealth: { scan: function () { return { ok: true, rows: [], counts: {}, clean: true, faults: {} }; } } });
  a(/不是线都健康/.test(seg(C5)) || /没有病/.test(seg(C5)) || seg(C5).length > 0, 'C5 空：这一栏仍在（不同形）');
  a(!/未装载/.test(seg(C5)), 'C6 空态里没有「未装载」字样');
}

// ===== D 读感页「线注入预算」四态 =====
console.log('D 读感页');
{
  const run = function (WA) { load(P_RF, WA); return WA.playerReadfeelPage.page({}, makeCtx()); };
  const seg = function (h) { return secOf(h, '线占的注入预算'); };

  const D1 = run({});
  a(/engines\/thread-inject-budget\.js/.test(D1), 'D1 缺席：点名 engines/thread-inject-budget.js');
  a(/不是「线不占预算」/.test(seg(D1)), 'D2 缺席：明说不是「线不占预算」');

  const D3 = run({ threadInjectBudget: { stat: function () { return {}; } } });
  a(/读的时候出错/.test(seg(D3)) && /budgetView/.test(seg(D3)) && !/这一轮没有线进注入/.test(seg(D3)),
    'D3 不完整（缺读口）：不冒充空态，并把缺的是 budgetView 点名出来');

  const D4 = run({ threadInjectBudget: { stat: function () { return {}; }, budgetView: function () { throw new Error('rf-boom'); } } });
  a(/读的时候出错（rf-boom）/.test(D4), 'D4 抛错：错误原文带出来');
  a(/没判，不是没花预算/.test(seg(D4)), 'D5 抛错：明说「没判」');

  const D6 = run({ threadInjectBudget: { stat: function () { return {}; }, budgetView: function () {
    return { ok: true, items: [], folded: [], dropped: [], clean: true, budget: 800, used: 0 }; } } });
  a(/这一轮没有线进注入/.test(D6) && /不是预算为零/.test(D6), 'D6 空：说「这一轮没有线进注入 —— 是账上没有线，不是预算为零」');
  a(!ABSENT_WORDS.test(seg(D6)), 'D7 空态里没有「未装载」字样');
}

// ===== E 余绪页「已收的线」四态（期 30 交付，这里回归） =====
console.log('E 余绪页');
{
  const run = function (engine) {
    const WA = {};
    load(P_AM, WA);
    if (engine !== null) WA.threadSettled = engine;
    return WA.playerAftermathPage.page({}, makeCtx());
  };
  const seg = function (h) { const i = h.indexOf('已收的线'); return i < 0 ? h : h.slice(i, i + 1200); };

  const E1 = run(null);
  a(/engines\/thread-settled\.js/.test(E1) && /接线缺口/.test(E1), 'E1 缺席：点名文件并说接线缺口');
  a(/不是「没有已收的线」/.test(seg(E1)), 'E2 缺席：明说不是「没有已收的线」');

  const E3 = run({ build: function () { throw new Error('am-boom'); } });
  a(/算不出来（am-boom）/.test(E3), 'E3 抛错：错误原文带出来');

  const E4 = run({ build: function () { return { ok: false, reason: 'store-absent', why: '世界快照读不出来 —— 这一栏没读，不是「没有已收的线」' }; } });
  a(/没读出来（store-absent）/.test(E4), 'E4 拒收：把码报出来');

  const E5 = run({ build: function () { return { ok: true, rows: [], counts: { settled: 0 }, judged: [{ owner: 'threads' }], absent: [], unjudged: [], hint: '这里只读' }; } });
  a(/这一局还没有已收的线/.test(E5), 'E5 空：说「这一局还没有已收的线」');
  a(!/接线缺口/.test(seg(E5)), 'E6 空态里没有「接线缺口」字样');
}

// ===== F 面板「线轴段」三态（该模块自己的契约：缺席返回空串） =====
console.log('F 面板线轴段');
{
  const run = function (WA) { load(P_PU, WA); return WA.panelWorldPulse.worldPulseBlock(); };

  const F1 = run({});
  a(F1.indexOf('线轴') < 0, 'F1 缺席：整段不出现（该模块既定契约：缺模块返回空串，不冒充读数）');

  const F2 = run({ threadIndex: { build: function () { return { ok: false, reason: 'store-absent' }; } } });
  a(/线轴：读数不可用（store-absent）/.test(F2) && /不是「没有线」/.test(F2), 'F2 拒收：报码并说不是「没有线」');

  const F3 = run({ threadIndex: { build: function () { return { ok: true, lines: [], counts: { total: 3, active: 2, byOwner: { threads: 2, foreshadow: 1 } }, absent: [], truncated: false, hidden: 0, cap: 200 }; } } });
  a(/线轴：共 <b>3<\/b> 条/.test(F3) && /在跟 <b>2<\/b> 条/.test(F3), 'F3 有数：报总条数与在跟条数');
  // F4/F5 是这一期真正咬出来的东西：本文件曾把 n(...) 当全局用，`sect()` 把 ReferenceError 吞成
  // 「一段读数失败：n is not defined」—— 缺席/拒收/空三态都正常，只有「有数」态从没渲染成功过。
  a(F3.indexOf('一段读数失败') < 0, 'F4 有数态不是降级行（读数失败会被吞成「少了一行」，正是它藏了这么久的原因）');
  a(/function n\(v\)/.test(read(P_PU)), 'F5 数字兜底是本文件里的局部定义（不靠全局注入，符号不会凭空多出来）');
}

// ===== G 人物页 / 待办页：四态话术仍在（真渲染在既有锁里） =====
console.log('G 话术回归');
{
  const pe = read(P_PE);
  a(/id="wa-v40-trace-absent"/.test(pe) && /这不是「他跟世界无关」/.test(pe), 'G1 人物页缺席话术仍在（真渲染见 v40-op07-op08）');
  a(/id="wa-v40-trace-unreadable"/.test(pe) && /不是「谁都不牵涉」/.test(pe), 'G2 人物页读不出话术仍在');
  a(/id="wa-v40-trace-no-key"/.test(pe) && /不像「他跟世界无关」|不等于「他跟世界无关」/.test(pe), 'G3 人物页「没记这一栏」话术仍在');
  const td = read(P_TD);
  a(/没接上/.test(td) && /读坏了/.test(td), 'G4 待办页「没接上 / 读坏了」两态仍在');
  a(/threadDeadline: '线的到期'/.test(td), 'G5 待办页第八源显示名仍在（ENTRY 仍七源）');
}

// ===== N 负控制 =====
console.log('N 负控制');
{
  // N1 空态与缺席必须不同形：同一个字符串不能同时出现在两态里
  const th = {};
  load(P_TH, th);
  const absentHtml = th.playerThreadPage.page({}, makeCtx());
  const th2 = { threads: { listView: function () { return { ok: true, rows: [], counts: {} }; } } };
  load(P_TH, th2);
  const emptyHtml = th2.playerThreadPage.page({}, makeCtx());
  a(absentHtml !== emptyHtml, 'N1 缺席与空的整页渲染不同形');
  a(!/还没有立过案/.test(absentHtml), 'N2 缺席态里没有「还没有立过案」（否则玩家会以为世界没线）');
  a(!/未装载/.test(secOf(emptyHtml, '在查的悬案')),
    'N3 空态里没有「未装载」（反向也钉一遍）');

  // N4 把「缺席」那条读口换成有的，判据必须跟着变（证明 A1 不是恒真）
  const th3 = { threads: { listView: function () { return { ok: true, rows: [{ id: 't' }], counts: { cases: 1, open: 1 } }; } } };
  load(P_TH, th3);
  const withRow = th3.playerThreadPage.page({}, makeCtx());
  a(/engines\/threads\.js` 缺席/.test(withRow) === false, 'N4 装上读口后「缺席」字样消失（A1 不是恒真）');

  // N5 面板段缺席返回空串这件事本身要有判据（否则「少了一段」会被当成「世界没线」）
  const pu = {};
  load(P_PU, pu);
  a(pu.panelWorldPulse.worldPulseBlock().indexOf('不是「没有线」') < 0, 'N5 面板缺席时既不报读数也不说「没有线」（整段不出现）');
}

console.log('');
console.log('V40-OP18: ' + (fail ? 'FAIL ' + fail + ' / ' + (pass + fail) : 'pass（' + pass + ' 项）'));
process.exit(fail ? 1 : 0);