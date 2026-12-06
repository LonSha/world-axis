#!/usr/bin/env node
// WorldAxis tests/v37-op14-v2648.js (v2.648.0) — OPV37-14 时间轴页 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   三套时间各有一个读口，但**没有一页把它们放在同一张面上**。四种假绿都能骗过读源码：
//     ① **缺席画成空**：引擎没装载，页面返回空串 —— 「三种时间对不上」与「世界没有时间」同形；
//     ② **关着与没有同形**：时间账 `disabled` 时返回空表，读者以为「本来就没记录」；
//     ③ **切换点没标记**：纪元日志有三条，刻度条上一条都不画（或只画最新一条）；
//     ④ **对账恒说一致**：漂了也印「一致」，这一栏就彻底失去意义。
//   本锁对四面各咬一条，并用**真 time-ledger + 真 storyclock** 渲染真页面。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：两个读口 / 零写 / 缺席点名文件 / 五处接线。
//   D 页面行为：三钟同屏、对账一致 / 漂移、标记数 = 日志数、价格指数、缺口视图。
//   E 边界：账关着、账缺席、纪元缺席、无记录、无世界钟标签。
//   N 负控制：缺席返空串 / 只画一个标记 / 关着与没有合并 / 对账恒一致。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const PAGE_P = path.join(BASE, 'ui/pages/timeline-page.js');
const PAGE = fs.readFileSync(PAGE_P, 'utf8');
const LEDGER = fs.readFileSync(path.join(BASE, 'engines/time-ledger.js'), 'utf8');
const STORY = fs.readFileSync(path.join(BASE, 'engines/storyclock.js'), 'utf8');
const PANEL = fs.readFileSync(path.join(BASE, 'ui/panel.js'), 'utf8');
const INDEX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
console.log('=== v37-op14-v2648: OPV37-14 时间轴页 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(PAGE.indexOf('WA.timeLedger.read()') >= 0, 'A1: 三钟读 timeLedger.read（不自己拼时间）');
a(PAGE.indexOf('WA.eraShift.read()') >= 0, 'A2: 纪元刻度读 eraShift.read（切换点只有一份真源）');
a(PAGE.indexOf('WA.timeLedger.season()') >= 0 && PAGE.indexOf('WA.timeLedger.deadline()') >= 0,
  'A3: 节令与期限各走自己的口（不把「轮」换「日」）');
a(PAGE.indexOf('store.transact') < 0 && PAGE.indexOf('localStorage') < 0,
  'A4: 本页零 store 写 —— 只读面，不推进时间');
a(PAGE.indexOf('engines/time-ledger.js') >= 0 && PAGE.indexOf('engines/era-shift.js') >= 0,
  'A5: 缺席分支各自点名文件（说清是哪个模块没装载）');
a(PAGE.indexOf("registerModule('ui/pages/timeline-page.js'") >= 0, 'A6: 模块登记（诊断清单能看见这一页）');
a(PANEL.indexOf('timeline: renderTimelineDesk') >= 0 && PANEL.indexOf('function renderTimelineDesk(') >= 0
  && PANEL.indexOf("currentPage === 'timeline'") >= 0,
  'A7: 面板三处接线（渲染转发 / RENDERERS / bindBody 分派）');
a(PANEL.indexOf("id: 'timeline'") >= 0 && PANEL.indexOf("timeline: 'world'") >= 0,
  'A8: 页签表与分类表都登记了 timeline（页 id 纯小写）');
a(INDEX.indexOf("'ui/pages/timeline-page.js'") >= 0, 'A9: index.js 的 LOAD_ORDER 里有它（排在 panel.js 之后）');

// ── 夹具 ────────────────────────────────────────────────────────
function mkStore(mem) {
  const th = { mem: mem || {} };
  th.get = function () { return th.mem; };
  th.transact = function (fn) {
    const draft = JSON.parse(JSON.stringify(th.mem));
    const keep = fn(draft);
    if (keep !== false) {
      Object.keys(th.mem).forEach(function (k) { delete th.mem[k]; });
      Object.assign(th.mem, draft);
    }
    return keep !== false;
  };
  return th;
}
function mkWA(o) {
  const mem = { clock: { label: (o.clockLabel === undefined ? '第3日·清晨' : o.clockLabel) } };
  const WA = {
    store: mkStore(mem),
    clock: { now: function () { return '第3日·清晨'; }, wallNow: function () { return 1700000000000; } },
    inputGuard: {
      text: function (v, m) { return String(v == null ? '' : v).slice(0, m || 60); },
      list: function (arr, m) { return Array.isArray(arr) ? arr.slice(0, m || 8) : []; }
    },
    settingsBus: (function () {
      const saved = JSON.parse(JSON.stringify(o.regs || {}));
      return {
        read: function (reg) { const k = reg && reg.key; return (k && saved[k]) ? JSON.parse(JSON.stringify(saved[k])) : {}; },
        normalize: function (reg, def) { return def; },
        saveOrThrow: function (reg, v) { saved[reg.key] = JSON.parse(JSON.stringify(v)); return { ok: true, value: v }; }
      };
    })(),
    playtime: { lastActive: function () { return 1700000000000; } },
    agenda: {
      upcoming: function () {
        return { ok: true, items: (o.deadlines === undefined ? [] : o.deadlines) };
      }
    },
    mainWin: {
      SillyTavern: {
        getContext: function () {
          const lab = (o.chatLabel === undefined ? (o.clockLabel === undefined ? '第3日·清晨' : o.clockLabel) : o.chatLabel);
          return { chat: [{ mes: '<!-- SDC-start ' + lab + ' -->\n正文一段。\n<!-- SDC-end -->' }] };
        }
      }
    }
  };
  if (o.noEra !== true) {
    const shifts = Array.isArray(o.shifts) ? o.shifts : [];
    WA.eraShift = {
      read: function () {
        const cur = (o.cur === undefined)
          ? (shifts.length ? { epoch: 'anarchy_fracture', label: '群雄割据', priceX: 2.2, honorific: '头领' } : null)
          : o.cur;
        return { ok: true, current: cur, count: shifts.length, shifts: shifts, labels: {} };
      }
    };
  }
  return WA;
}
function load(src, WA, name, extra) {
  const ctx = Object.assign({ window: { WorldAxis: WA } }, extra || {});
  vm.runInNewContext(src, ctx, { filename: name });
  return WA;
}
function scene(opt) {
  const o = opt || {};
  const WA = mkWA(o);
  if (o.noLedger !== true) {
    load(STORY, WA, 'storyclock.js');
    load(LEDGER, WA, 'time-ledger.js');
  }
  load(o.src || PAGE, WA, 'timeline-page.js', o.ctx || {});
  return WA;
}
const SHIFTS2 = [
  { from: '', to: 'anarchy_fracture', toLabel: '群雄割据', at: '第1日·清晨',
    priceIndex: { before: 1, after: 2.2, ratio: 2.2 } },
  { from: 'anarchy_fracture', to: 'dark_plague_age', toLabel: '黑死枯萎纪', at: '第9日·夜里',
    priceIndex: { before: 2.2, after: 2.8, ratio: 1.27 } }
];

// ── 判据函数（负控制共用同一份）─────────────────────────────────
// E2：时间账缺席 ⇒ 报缺口且点名文件
function absentReports(src) {
  const WA = scene({ noLedger: true, src: src });
  const h = WA.panelTimelinePage.render();
  return h.indexOf('wa-tl-ledger-absent') >= 0 && h.indexOf('engines/time-ledger.js') >= 0;
}
// D4：刻度条上的标记数必须等于纪元日志条数
function marksCount(src) {
  const WA = scene({ shifts: SHIFTS2, src: src });
  const h = WA.panelTimelinePage.render();
  const c = (h.match(/class="wa-tl-mark"/g) || []).length;
  return c === 2;
}
// E1：账关着（disabled）必须与「没有记录」分开说
function disabledDistinct(src) {
  const WA = scene({ regs: { worldaxis_time_ledger_settings_v1: { enabled: false } }, src: src });
  const h = WA.panelTimelinePage.render();
  return h.indexOf('wa-tl-ledger-off') >= 0 && h.indexOf('wa-tl-cols') < 0;
}
// D3：漂了必须印「漂了」（不许恒说一致）
function driftShown(src) {
  const WA = scene({ clockLabel: '第3日·清晨', chatLabel: '第5日·夜里', src: src });
  const h = WA.panelTimelinePage.render();
  return h.indexOf('漂了') >= 0 && h.indexOf('wa-tl-drift') >= 0;
}

// ── D 页面行为（真 time-ledger + 真 storyclock）──────────────────
console.log('D 页面行为（真 time-ledger + 真 storyclock）');
{
  const WA = scene();
  const h = WA.panelTimelinePage.render();
  a(h.indexOf('世界钟') >= 0 && h.indexOf('正文时间') >= 0 && h.indexOf('真实活动') >= 0
    && h.indexOf('wa-tl-cols') >= 0,
    'D1: 三种时间同屏 —— 世界钟 / 正文时间 / 真实活动 三列都在同一张面上');
}
{
  const WA = scene();
  const h = WA.panelTimelinePage.render();
  a(h.indexOf('对账：正文锚点与世界钟一致') >= 0, 'D2: 正文锚点与世界钟一致时，对账栏明说「一致」');
}
a(driftShown() === true, 'D3: 正文写第5日、世界钟还在第3日 ⇒ 对账印「漂了」，并给出两边的值');
a(marksCount() === true, 'D4: 刻度条标记数 = 纪元日志条数（2 条 ⇒ 2 个 wa-tl-mark）');
{
  const WA = scene({ shifts: SHIFTS2 });
  const h = WA.panelTimelinePage.render();
  a(h.indexOf('data-epoch="anarchy_fracture"') >= 0 && h.indexOf('data-epoch="dark_plague_age"') >= 0
    && h.indexOf('价 1→2.2') >= 0 && h.indexOf('价 2.2→2.8') >= 0,
    'D5: 每个标记带纪元 id 与价格指数（价 1→2.2 / 2.2→2.8）');
}
{
  const WA = scene({ shifts: SHIFTS2 });
  const h = WA.panelTimelinePage.render();
  a(h.indexOf('当前纪元：群雄割据') >= 0 && h.indexOf('物价系数 2.2') >= 0 && h.indexOf('称呼 头领') >= 0,
    'D6: 当前纪元 + 物价系数 + 称呼同排一行');
}
{
  const WA = scene({ deadlines: [{ inRounds: 1, label: '交租' }, { inRounds: 5, label: '远行' }] });
  const h = WA.panelTimelinePage.render();
  a(h.indexOf('节令：第3日·清晨') >= 0 && h.indexOf('期限压迫：1 条到期') >= 0,
    'D7: 节令取世界钟标签、期限压迫取 agenda 的 inRounds≤2 条数');
}
{
  const btn = { onclick: undefined };
  const doc = { querySelector: function (sel) { return (sel === '#wa-tl-gaps') ? btn : null; } };
  const WA = scene({ ctx: { document: doc } });
  const b = WA.panelTimelinePage.bind();
  btn.onclick();
  const h = WA.panelTimelinePage.render();
  const snap = WA.panelTimelinePage.snapshot();
  a(b.ok === true && snap.gapsOnly === true && (h.indexOf('wa-tl-gaps-list') >= 0 || h.indexOf('wa-tl-gaps-none') >= 0)
    && snap.last.kind === 'gaps',
    'D8: 「只看缺口」真的切换了视图，并把这次操作记进 snapshot（重绘不丢）');
}

// ── E 边界 ──────────────────────────────────────────────────────
console.log('E 边界');
a(disabledDistinct() === true, 'E1: 时间账关着（disabled）⇒ 明说「这一栏被关了」，不画成空表');
a(absentReports() === true, 'E2: 时间账缺席 ⇒ 报读数缺口并点名 engines/time-ledger.js');
{
  const WA = scene({ noEra: true });
  const h = WA.panelTimelinePage.render();
  a(h.indexOf('wa-tl-era-absent') >= 0 && h.indexOf('engines/era-shift.js') >= 0,
    'E3: 纪元引擎缺席 ⇒ 报缺口并点名文件（不是「没换过纪元」）');
}
{
  const WA = scene({ shifts: [], cur: null });
  const h = WA.panelTimelinePage.render();
  a(h.indexOf('wa-tl-rail-empty') >= 0 && h.indexOf('wa-tl-era-now') >= 0,
    'E4: 一条切换记录都没有 ⇒ 刻度条说明「还没切过」，当前纪元也如实说没登记');
}
{
  const WA = scene({ clockLabel: '' });
  const h = WA.panelTimelinePage.render();
  a(h.indexOf('节令：世界钟没有标签，判不了') >= 0,
    'E5: 世界钟没标签 ⇒ 节令说「判不了」（两个空值相等不构成证据）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  // 破坏点选在 gap() 本体（单行、可编译）：把缺口行压成空串，页面就与「本来没东西」同形。
  const s1 = cut(PAGE, 'function gap(id, text) { return \'<div class="wa-dim" id="\' + id + \'">\' + esc(text) + \'</div>\'; }',
    'function gap(id, text) { return \'\'; }', 'absent');
  a(absentReports(s1) === false, 'N1: 缺口行压成空串 ⇒「缺席点名文件」变红（缺口与空表同形）');
}
{
  const s2 = cut(PAGE, '    const marks = shifts.map(function (s, i) {',
    '    const marks = shifts.slice(0, 1).map(function (s, i) {', 'marks');
  a(marksCount(s2) === false, 'N2: 只画最新一个标记 ⇒「标记数 = 日志数」变红');
}
{
  const s3 = cut(PAGE, "    if (L.reason === 'disabled') {", '    if (false) {', 'disabled');
  a(disabledDistinct(s3) === false, 'N3: 去掉「关着」分支 ⇒ 与「没有记录」合并，E1 变红');
}
{
  const s4 = cut(PAGE, '      verdict = rc.same === true', '      verdict = true', 'same');
  a(driftShown(s4) === false, 'N4: 对账恒说一致 ⇒「漂了」变红');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);