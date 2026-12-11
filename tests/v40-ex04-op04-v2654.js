'use strict';
/**
 * V40 EXV40-04 / OPV40-04 专项锁（v2.654.0）
 *   EXV40-04 `thread-deadline`：五本线账的到期压力合成（只读）
 *   OPV40-04 线索页「到期压力」块
 *
 * 关注四件事：**没锚就认账、不夹 0、不并口径、零写**。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const DAY = 86400000;
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

function ctxOf(extra, state) {
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = Object.assign({}, extra || {});
  WA.clock = WA.clock || { now: () => 1700000000000 };
  WA.store = WA.store || { get: () => state };
  vm.createContext(ctx);
  vm.runInContext(source('engines/thread-deadline.js'), ctx, { filename: 'engines/thread-deadline.js' });
  return ctx;
}

const AT = 1700000000000;
const state = {
  payoffDeadline: { due: {
    old: { id: 'old', days: 30, dueAt: AT - 3 * DAY },
    fresh: { id: 'fresh', days: 30, dueAt: AT + 2 * DAY }
  } },
  currents: [
    { id: 'c1', kind: 'current', stage: '延展' },
    { id: 'c2', kind: 'current', stage: '已结束' },
    { id: 'sd', kind: 'seed', stage: '候选' }
  ]
};
const sources = {
  foreshadow: { check: () => ({ ok: true, rows: [{ id: 'f1', content: '旧铜钱', status: 'waiting', staleBy: 2 * DAY }] }) },
  suspenseLedger: { overdue: () => ({ ok: true, overdueCount: 1, rows: [
    { id: 's1', who: '李婆', what: '孙子没回', kind: 'promise', dueAt: AT - 5 * 3600000, overdue: true, overdueBy: 5 * 3600000 },
    { id: 's2', who: '王二', what: '欠钱', dueAt: AT + DAY, overdue: false, overdueBy: 0 }
  ] }) },
  threads: { listView: () => ({ ok: true, rows: [{ id: 't1', status: 'open' }, { id: 't2', status: 'resolved' }] }) },
  eccentricThreads: { listThreads: () => ([{ id: 'e1', stage: 'entanglement' }, { id: 'e2', stage: 'settled' }]) },
  threadSprout: { view: () => ({ candidates: [{ id: 'a' }], live: [{ id: 'b' }, { id: 'c' }], noise: [{ id: 'n' }] }) }
};

// ── A 基本合成 ──
const A = ctxOf(sources, state);
const ra = A.WorldAxis.threadDeadline.build();
a(ra.ok === true, 'A1 build ok');
a(ra.at === AT && ra.atKnown === true, 'A2 at 取自 clock');
a(ra.counts.rows === 4, 'A3 四行：伏笔1 + 期限2 + 悬念1');
const byKey = {};
ra.rows.forEach(function (r) { byKey[r.key] = r; });
a(byKey['foreshadow:f1'].overdueMs === 2 * DAY && byKey['foreshadow:f1'].overdueDays === 2, 'A4 伏笔 staleBy 原样给毫秒 + 天数');
a(byKey['foreshadow:f1'].onlyExpired === true, 'A5 伏笔是「只报过期那批」，如实标 onlyExpired');
a(byKey['foreshadow:old'].overdueDays === 3, 'A6 payoffDeadline 期限也进表（逾期 3 天）');
a(byKey['foreshadow:fresh'].overdueMs === -2 * DAY, 'A7 还没到期的给负数（不夹 0）');
a(byKey['foreshadow:fresh'].overdueDays === -2, 'A8 负数天数保留符号');
a(byKey['suspense:s1'].overdueMs === 5 * 3600000 && byKey['suspense:s1'].overdueDays === 0, 'A9 5 小时逾期：天数 0 但毫秒不为 0');
a(byKey['suspense:s2'] === undefined, 'A10 没过期的悬念不进表');

// ── B 排序与计数 ──
a(ra.rows[0].key === 'foreshadow:old', 'B1 逾期最久的排第一');
a(ra.counts.overdue === 3, 'B2 已过期 3 条（f1 / old / s1）');
a(ra.counts.worstDays === 3, 'B3 最久 3 天');
a(ra.counts.noAnchor === 6, 'B4 没锚的在跟线 6 条（悬案 1 + 怪谈 1 + 支线 3 + 暗流 1）');

// ── C 没锚的账逐个认账 ──
a(ra.owners.threads.anchor === 'none' && ra.owners.threads.live === 1, 'C1 悬案：无锚 + 在跟 1 桩');
a(ra.owners.eccentric.live === 1, 'C2 怪谈：在跟 1 条');
a(ra.owners.sprout.live === 3, 'C3 支线：候选 1 + 进行中 2 = 3');
a(ra.owners.current.live === 1, 'C4 暗流：终态与 seed 都不计，剩 1');
a(typeof ra.owners.threads.whyNone === 'string' && ra.owners.threads.whyNone.indexOf('到期') >= 0, 'C5 每本无锚账都给出理由');
a(ra.owners.foreshadow.anchor.indexOf('staleBy') >= 0 && ra.owners.suspense.anchor.indexOf('overdueBy') >= 0, 'C6 有锚的账写清锚口径');

// ── D 缺席逐条点名 ──
const D = ctxOf({}, {});
const rd = D.WorldAxis.threadDeadline.build();
a(rd.ok === true && rd.counts.rows === 0, 'D1 全缺席时零行而不是崩');
const names = rd.absent.map(function (x) { return x.source; }).join(',');
a(names.indexOf('foreshadow') >= 0 && names.indexOf('suspense') >= 0, 'D2 缺席含伏笔与悬念');
a(names.indexOf('threads') >= 0 && names.indexOf('current') >= 0, 'D3 缺席含四本无锚账（读不到也要点名）');
a(rd.counts.noAnchor === 0, 'D4 缺席时 noAnchor 计 0（读不到不当 0 条线）');

// ── E 时钟缺席 ──
const E = ctxOf(sources, state);
E.WorldAxis.clock = {};
const re = E.WorldAxis.threadDeadline.build();
a(re.at === 0 && re.atKnown === false, 'E1 时钟缺席：at=0 且 atKnown=false（不落墙钟）');
a(re.counts.rows > 0, 'E2 时钟缺席仍能给出 owner 自己算的差值');
const freshRow = re.rows.filter(function (r) { return r.key === 'foreshadow:fresh'; })[0];
a(freshRow && freshRow.overdueMs === null, 'E3 没时钟时自己的到期折算不出来就给 null');

// ── F 有界 ──
const many = [];
for (let i = 0; i < 10; i++) many.push({ id: 'x' + i, days: 10, dueAt: AT - (i + 1) * DAY });
const F = ctxOf(sources, { payoffDeadline: { due: many.reduce(function (m, x) { m[x.id] = x; return m; }, {}) }, currents: [] });
const rf = F.WorldAxis.threadDeadline.build({ cap: 4 });
a(rf.rows.length === 4 && rf.truncated === true && rf.hidden === rf.counts.rows - 4, 'F1 cap 截断如实报');

// ── G 零写 ──
const G = ctxOf(sources, state);
const before = JSON.stringify(state);
G.WorldAxis.threadDeadline.build();
a(JSON.stringify(state) === before, 'G1 build 零写：store 快照逐字不变');
a(typeof G.WorldAxis.threadDeadline.stat === 'function', 'G2 stat 已导出');
const tdCode = source('engines/thread-deadline.js')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n');
a(tdCode.indexOf('Date.now') < 0, 'G3 源码（剥注释）不落 Date.now');
a(tdCode.indexOf('transact') < 0, 'G4 源码（剥注释）零 transact');

// ── H 页面：到期压力块 ──
function bootPage(extra, st) {
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = Object.assign({}, extra || {});
  vm.createContext(ctx);
  vm.runInContext(source('ui/pages/player-thread-page.js'), ctx, { filename: 'ui/pages/player-thread-page.js' });
  const C = {
    esc: function (s2) { return String(s2 == null ? '' : s2).replace(/[&<>"]/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '"' }[ch];
    }); },
    sec: function (t, b) { return '<section><h3>' + t + '</h3>' + (b || '') + '</section>'; },
    empty: function (t) { return '<p class="empty">' + t + '</p>'; }
  };
  return WA.playerThreadPage.page(st || {}, C);
}
function seg(html) {
  const i = html.indexOf('<h3>到期压力</h3>');
  if (i < 0) return '';
  const j = html.indexOf('</section>', i);
  return html.slice(i, j < 0 ? html.length : j);
}

const fakeTD = { build: function () { return ra; } };
const H = seg(bootPage({ threadDeadline: fakeTD }, state));
a(H.indexOf('带到期锚的线 4 条') >= 0, 'H1 念出带锚条数');
a(H.indexOf('已过期 3 条') >= 0 && H.indexOf('最久 3 天') >= 0, 'H2 念出过期数与最久天数');
a(H.indexOf('没有到期锚的') >= 0 && H.indexOf('threads 1 条') >= 0, 'H3 无锚账逐本认账');
a(H.indexOf('本来就不记期限') >= 0, 'H4 说明「不是漏了」');
a(H.indexOf('旧铜钱') >= 0, 'H5 逐条列逾期项');

const H2 = seg(bootPage({}, state));
a(H2.indexOf('读口缺席') >= 0 && H2.indexOf('不是「没有该催的线」') >= 0, 'H6 引擎缺席点名且不落空态');

const H3 = seg(bootPage({ threadDeadline: { build: function () { throw new Error('boom-e4'); } } }, state));
a(H3.indexOf('读数失败') >= 0 && H3.indexOf('boom-e4') >= 0, 'H7 抛错如实报');

const H4 = seg(bootPage({ threadDeadline: { build: function () { return { ok: true, rows: [], counts: { rows: 0, overdue: 0, noAnchor: 0 }, owners: {}, absent: [], atKnown: true }; } } }, state));
a(H4.indexOf('没有一条线带到期锚') >= 0 && H4.indexOf('不等于「都没到期」') >= 0, 'H8 空表不冒充「都没到期」');

const H5 = seg(bootPage({ threadDeadline: { build: function () { return { ok: true, rows: ra.rows, counts: ra.counts, owners: ra.owners, absent: [{ source: 'current', why: 'store.currents 缺席' }], atKnown: false }; } } }, state));
a(H5.indexOf('读不到的部分') >= 0 && H5.indexOf('store.currents 缺席') >= 0, 'H9 缺席逐条点名');
a(H5.indexOf('故事时刻读不到') >= 0, 'H10 时钟缺失如实说');

// ── I 静态接线 ──
const idx = source('index.js'), run = source('tests/run.js'), table = source('engines/tool-diag-tables.js');
const pageSrc = source('ui/pages/player-thread-page.js');
a(idx.indexOf("'engines/thread-deadline.js'") >= 0, 'I1 index.js 已登记');
a(run.indexOf("'engines/thread-deadline.js'") >= 0, 'I2 tests/run.js 已登记');
a(table.indexOf("'engines/thread-deadline.js': 'threadDeadline'") >= 0, 'I3 tool-diag 已登记');
a(/deadlineSect\(s, K\)/.test(pageSrc), 'I4 页面已并入到期压力段');
a(pageSrc.indexOf('WA.threadDeadline.build') >= 0, 'I5 页面真读 build');

console.log('V40 EXV40-04/OPV40-04: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);