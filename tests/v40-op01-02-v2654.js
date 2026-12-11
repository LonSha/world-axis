'use strict';
/**
 * V40 OPV40-01 / OPV40-02 专项锁（v2.654.0）
 *   OPV40-01 手札「线索」页 → 线总览（四源合并：悬案 / 市井怪谈 / 支线 / 暗流）
 *   OPV40-02 面板「市井怪诞暗线大盘」→ 总数 + 支线三栏
 *   EXV40-01（配套）`threads.listView()` 只读投影：明细、净分、截断、零引用
 *
 * 判据分两层：
 *   ① 执行层：真装 threads 引擎（store/settingsBus/inputGuard/evict/clock 全桩），
 *      真跑 listView() 与页面渲染函数 —— 不是只 grep 源码；
 *   ② 接线层：四处 UI ns 副本 + LOAD_ORDER + journal/panel 的真调用点（静态）。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

// ── ① 引擎执行层 ─────────────────────────────────────────────
function engineCtx(state) {
  const ctx = {
    console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error,
    isFinite, isNaN, parseInt, parseFloat
  };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.__settingsRegs = [];
  WA.clock = { now: () => 1700000000000 };
  WA.inputGuard = {
    text: (v, max) => (typeof v === 'string' ? v.slice(0, max || 60) : (v == null ? '' : String(v).slice(0, max || 60)))
  };
  WA.evict = { array: () => {} };
  WA.settingsBus = {
    read: (reg) => Object.assign({}, reg.def),
    normalize: (reg, v) => Object.assign({}, reg.def, v || {}),
    saveOrThrow: (reg, v) => ({ ok: true, value: v })
  };
  WA.store = { get: () => state, transact: (fn) => fn(state) };
  vm.createContext(ctx);
  vm.runInContext(source('engines/threads.js'), ctx, { filename: 'engines/threads.js' });
  return ctx;
}
const LEAD = (weight, polarity, claim, source) => ({ id: 'ld_' + weight, claim: claim || '线索', source: source || '现场', reliability: 'trace', weight: weight, polarity: polarity });
const baseState = () => ({
  threads: [
    { id: 'th_resolved', question: '已结的案子', status: 'resolved', leads: [LEAD(90, 'supports', '物证')], updatedAt: 5 },
    { id: 'th_open', question: '谁在半夜敲门', status: 'open', subject: '更夫', updatedAt: 9,
      leads: [LEAD(90, 'supports', '门上有新划痕', '物证'), LEAD(40, 'refutes', '更夫说没听见', '巡夜记录')] },
    { id: 'th_stalled', question: '账房的空白页', status: 'stalled', stallReason: '线索断了', leads: [], updatedAt: 3 }
  ]
});
const ctx1 = engineCtx(baseState());
a(typeof ctx1.WorldAxis.threads.listView === 'function', 'threads.listView 已导出');

const empty = engineCtx({ threads: [] }).WorldAxis.threads.listView();
a(empty.ok === true && empty.rows.length === 0 && empty.counts.cases === 0, '空账：ok 且零行（不是失败）');

const r1 = ctx1.WorldAxis.threads.listView();
a(r1.ok === true && r1.rows.length === 3, '三桩全出');
a(r1.rows[0].id === 'th_open' && r1.rows[1].id === 'th_stalled' && r1.rows[2].id === 'th_resolved',
  '排序：还在查 → 悬置 → 已结案（结案压末尾）');
const openRow = r1.rows[0];
a(openRow.leadCount === 2 && openRow.support === 90 && openRow.refutes === 40 && openRow.net === 50,
  '证据净分 = 支持 90 − 反证 40 = 50（与 converge 同口径）');
a(openRow.strongest === 90, '最强单条 = 90');
a(openRow.lastLead === '更夫说没听见' && openRow.lastLeadSource === '巡夜记录', '最近一条线索带来源');
a(r1.counts.open === 1 && r1.counts.stalled === 1 && r1.counts.resolved === 1 && r1.counts.leads === 3,
  '计数与逐案一致');
a(r1.counts.cases === 3 && r1.truncated === false, '未截断时 truncated=false');

// 零引用：改返回值不影响存档
openRow.question = '被改过';
a(ctx1.WorldAxis.store.get().threads.filter(t => t.id === 'th_open')[0].question === '谁在半夜敲门',
  '返回行是浅拷贝：改投影不回写存档');

// cap 与截断如实
const many = { threads: Array.from({ length: 5 }, (_, i) => ({ id: 'th_' + i, question: '案子' + i, status: 'open', leads: [], updatedAt: i })) };
const r2 = engineCtx(many).WorldAxis.threads.listView({ cap: 3 });
a(r2.rows.length === 3 && r2.truncated === true && r2.hidden === 2 && r2.total === 5,
  'cap 截断：rows 3 / hidden 2 / total 5（不静默）');

// 坏行被过滤，不影响其余
const dirty = { threads: [{ id: 'x' }, { id: 'th_ok', question: '能读的一桩', status: 'open', leads: [] }, null] };
a(engineCtx(dirty).WorldAxis.threads.listView().rows.length === 1, '缺 question 的行被过滤（不造「NaN 案子」）');

// ── ② 页面执行层 ─────────────────────────────────────────────
function pageCtx(extra, state) {
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = Object.assign({}, extra || {});
  ctx.__state = state || {};
  vm.createContext(ctx);
  vm.runInContext(source('ui/pages/player-thread-page.js'), ctx, { filename: 'ui/pages/player-thread-page.js' });
  return ctx;
}
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '"' })[c]);
const sec = (t, body, extra) => '<section class="wa-sec">' + t + (extra || '') + '</section>' + body;
const CTX = { esc: esc, sec: sec, empty: (t) => '<div class="wj-empty">' + t + '</div>' };

const fullState = {
  currents: [
    { id: 'c1', title: '河工欠饷', stage: '延展', visibility: 'known', summary: '河工三个月没领到钱' },
    { id: 'c2', title: '盐引暗盘', stage: '成形', visibility: 'hidden', summary: '不该被玩家看到的内幕' },
    { id: 'c3', title: '谁动了祭田', stage: '起线', visibility: 'trace', public_trace: '田埂上有新土' }
  ]
};
const playerCurrent = (c) => {
  if (!c || ['已结束', 'closed', 'recycled', 'dropped'].includes(c.stage)) return null;
  if (c.visibility === 'trace') return c.public_trace ? { title: '可见迹象', text: c.public_trace } : null;
  if (!['public', 'known', 'direct'].includes(c.visibility) || !c.title) return null;
  return { title: c.title, text: c.public_trace || c.summary || '' };
};
const fullCtx = pageCtx({
  threads: {
    listView: () => ({ ok: true, rows: [{ id: 'th_open', question: '谁在半夜敲门', subject: '更夫', status: 'open', leadCount: 2, support: 90, refutes: 40, net: 50, lastLead: '更夫说没听见', lastLeadSource: '巡夜记录', stalledReason: '' }], counts: { cases: 1, open: 1, stalled: 0, resolved: 0, abandoned: 0, leads: 2 }, total: 1, truncated: false, hidden: 0 })
  },
  eccentricThreads: {
    KIND_LABELS: { quirk: '怪癖' }, STAGE_LABELS: { rumor_spark: '风声起端', entanglement: '卷入' },
    listThreads: () => ([
      { title: '王屠户的怪癖', kind: 'quirk', stage: 'entanglement', premise: '他把案板供起来了', participants: ['王屠户'] },
      { title: '旧事', kind: 'quirk', stage: 'settled', premise: '已经化解' }
    ])
  },
  threadSprout: {
    view: () => ({ enabled: true,
      candidates: [{ title: '后巷的药箱', hook: '有人把药箱落在你门口', cost: '替人背事' }],
      live: [{ title: '帮李婆寻人', hook: '她孙子三天没回', cost: '' }],
      noise: [{ title: '噪点一' }] })
  },
  atlas: { playerCurrent: playerCurrent }
}, fullState);
const html = fullCtx.WorldAxis.playerThreadPage.page(fullState, CTX);
a(typeof fullCtx.WorldAxis.playerThreadPage.page === 'function', '页面导出 page(s, ctx)');
a(html.includes('线总览'), '标题：线总览');
a(html.includes('在查的悬案') && html.includes('市井怪谈') && html.includes('长出来的支线') && html.includes('你察觉到的暗流'),
  '四分区标题齐全');
a(html.includes('谁在半夜敲门') && html.includes('还在查'), '悬案逐案：问题 + 状态中文');
a(html.includes('支持 90 · 反证 40 · 净 50'), '悬案证据行（权重口径）');
a(html.includes('不是概率'), '文案明写「权重不是概率」（防误读）');
a(html.includes('王屠户的怪癖') && html.includes('怪癖·卷入'), '市井怪谈用引擎自己的中文映射');
a(html.includes('另有 1 条已化解') && !html.includes('已经化解'), '已化解只计数不列内容');
a(html.includes('后巷的药箱') && html.includes('还没上钩'), '候选支线列出并标「还没上钩」');
a(html.includes('帮李婆寻人') && html.includes('进行中'), '进行中支线列出');
a(html.includes('噪点 1') && !html.includes('噪点一'), '噪点只计数不列名');
a(html.includes('河工欠饷') && html.includes('河工三个月没领到钱'), 'known 级暗流出内容');
a(html.includes('可见迹象') && !html.includes('不该被玩家看到的内幕'), 'hidden 暗流不出内容');
a(html.includes('另有 1 条你尚未察觉'), '未察觉的暗流只报数量');
a(html.includes('察觉到的暗流 2 条'), '汇总行只数可感知的（2 而不是 3）');
a(!html.includes('%') && !/概率\s*[:：]\s*\d/.test(html), '整页不出现概率数值/百分号');

// 四态：缺席 / 缺读口 / 抛错 / 空
const absentCtx = pageCtx({}, { currents: [] });
const hAbsent = absentCtx.WorldAxis.playerThreadPage.page({ currents: [] }, CTX);
a(hAbsent.includes('悬案引擎未装载') && hAbsent.includes('engines/threads.js'), '缺席态点名文件');
a(hAbsent.includes('支线萌芽引擎未装载'), '支线缺席同样点名');
const emptyRowsCtx = pageCtx({
  threads: { listView: () => ({ ok: true, rows: [], counts: { cases: 0, open: 0, stalled: 0, resolved: 0, abandoned: 0, leads: 0 }, total: 0, truncated: false, hidden: 0 }) },
  eccentricThreads: { listThreads: () => [] },
  threadSprout: { view: () => ({ enabled: true, candidates: [], live: [], noise: [] }) }
}, { currents: [] });
const hEmpty = emptyRowsCtx.WorldAxis.playerThreadPage.page({ currents: [] }, CTX);
a(hEmpty.includes('还没有立过案') && hEmpty.includes('街面上还没有传开的怪事') && hEmpty.includes('眼下没有长出来的岔口'),
  '空态与缺席态不同句（读到空 vs 读不到）');

const brokenCtx = pageCtx({
  threads: {}, // 在场但缺 listView
  eccentricThreads: { listThreads: () => { throw new Error('store 坏了'); } },
  threadSprout: { view: () => { throw new Error('view 崩了'); } },
  atlas: { playerCurrent: playerCurrent }
}, fullState);
const hBroken = brokenCtx.WorldAxis.playerThreadPage.page(fullState, CTX);
a(hBroken.includes('功能加载不完整') && hBroken.includes('listView()'), '缺读口 → 功能加载不完整（不是空）');
a(hBroken.includes('市井怪谈读数失败') && hBroken.includes('store 坏了'), '读口抛错 → 如实报错');
a(hBroken.includes('支线萌芽读数失败') && hBroken.includes('view 崩了'), '支线抛错 → 如实报错');

// 零写：渲染前后存档逐字相同
const before = JSON.stringify(fullState);
fullCtx.WorldAxis.playerThreadPage.page(fullState, CTX);
a(JSON.stringify(fullState) === before, '渲染零写：store 快照逐字不变');

// 缺 atlas 时不自己另筛（只报数量不列内容）
const noAtlas = pageCtx({ threads: null, eccentricThreads: null, threadSprout: null }, fullState);
const hNoAtlas = noAtlas.WorldAxis.playerThreadPage.page(fullState, CTX);
a(hNoAtlas.includes('共 3 条暗流') && hNoAtlas.includes('未装载') && !hNoAtlas.includes('河工三个月没领到钱'),
  '脱敏口缺席时不列内容（不另立第二把筛子）');

// ── ③ 接线层（静态）──────────────────────────────────────────
const journal = source('ui/journal.js');
const panel = source('ui/panel.js');
const index = source('index.js');
const table = source('engines/tool-diag-tables.js');
const run = source('tests/run.js');
const exporter = source('tests/export-contract.js');
const cycle = source('tests/module-cycle-gate.js');
a(journal.includes('WA.playerThreadPage.page(s,'), 'journal 真调用线总览');
a(/\(WA\.playerThreadPage && typeof WA\.playerThreadPage\.page === 'function'/.test(journal), 'journal 有缺席降级分支');
const pageThreadsBody = journal.slice(journal.indexOf('function pageThreads(s)'), journal.indexOf('function pageSettings()'));
a(pageThreadsBody.replace(/\/\/[^\n]*/g, '').includes('playerThreadPage') && !pageThreadsBody.replace(/\/\/[^\n]*/g, '').includes('JCTX'),
  'pageThreads 内联原语、不引用后置的 JCTX（TDZ 安全）');
a(panel.includes('WA.threadSprout.view()'), 'panel 真读支线三栏');
a(panel.includes('支线三栏') && panel.includes('还没上钩'), 'panel 渲染候选标记');
a(!/ths\.slice\(-4\)/.test(panel), 'panel 不再只用 slice(-4)（总数可见）');
a(index.includes("'ui/pages/player-thread-page.js'"), 'index.js LOAD_ORDER 已登记');
a(table.includes("'ui/pages/player-thread-page.js': 'playerThreadPage'"), 'tool-diag MODULE_EXPORTS 已登记');
a(table.includes("'playerThreadPage'"), 'tool-diag OPTIONAL_EXPORTS 已登记');
a(run.includes("'playerThreadPage'"), 'tests/run.js UI_NS2800 已登记');
a(exporter.includes("'playerThreadPage'"), 'export-contract OPTIONAL 已登记');
a(cycle.includes('playerThreadPage:'), 'module-cycle-gate UI_NS 已登记');
a(run.includes('threads:RELIABILITY TERMINAL abandon addLead buildBlock converge explain getSettings listView open resolve setSettings stall stat threadStat|'),
  'FROZEN2800 已显式接纳 threads.listView（接口面变动留痕）');

console.log('V40 OPV40-01/02 + EXV40-01: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);