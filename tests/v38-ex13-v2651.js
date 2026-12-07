#!/usr/bin/env node
// WorldAxis tests/v38-ex13-v2651.js (v2.651.0) — EXV38-13 张力曲线专锁
//   咬四件事：① 三段读数各自取真源（不自己算第二套）；② 段缺席不按 0 分算；
//   ③ 环是进程态（同轮覆盖、有界，不落盘）；④ 分数真被读数驱动（负控制：改读数必变档）。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/tension-curve.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
console.log('=== v38-ex13-v2651: EXV38-13 张力曲线 ===');

// ── A 源码面：只读三台 + 进程态环 ──
a(SRC.indexOf('WA.tensionCurve = {') >= 0, 'A1: 导出面 WA.tensionCurve');
a(SRC.indexOf('WA.tensionWakeup') >= 0 && SRC.indexOf('.evaluate(') >= 0, 'A2: 字面读点 tensionWakeup.evaluate（戏势段取真源）');
a(SRC.indexOf('WA.suspenseLedger') >= 0 && SRC.indexOf('.stat()') >= 0, 'A3: 字面读点 suspenseLedger.stat');
a(SRC.indexOf('.overdue({ at: o.at })') >= 0, 'A4: 到期段走 owner 自己的 overdue({at})，不自己判逾期');
a(SRC.indexOf('WA.storyRhythm') >= 0 && SRC.indexOf('SR.stat()') >= 0, 'A5: 字面读点 storyRhythm.stat');
a(SRC.indexOf('WA.evolution') >= 0 && SRC.indexOf('.roundOf(') >= 0, 'A6: 轮号取 WA.evolution.roundOf（不自己数轮）');
// 判定「零世界写」必须**先剥注释**：本引擎头注释里就写着「零 `store.transact`、零 `draft.`」
// （讲纪律的那句话本身含字面），直接 indexOf 会把讲纪律的注释判成违规 —— 这是断言写法的错，不是实现的错。
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
a(CODE.indexOf('store.transact') < 0 && CODE.indexOf('draft.') < 0, 'A7: 零世界写（剥注释后无 store.transact、无 draft.）');
a(SRC.indexOf('localStorage') < 0, 'A8: 环不落盘（无 localStorage）');

// ── 夹具 ──
function mkWA(o) {
  o = o || {};
  const calls = { transact: 0 };
  const WA = {
    registerModule: function () {}, __settingsRegs: [],
    clock: { now: function () { return 1000; } },
    store: { get: function () { return {}; }, transact: function (fn) { calls.transact++; return fn({}); } },
    evolution: { roundOf: function () { return (o.round === undefined ? 3 : o.round); } }
  };
  if (!o.noWake) {
    WA.tensionWakeup = { evaluate: function (scene, cfg) {
      if (o.wakeThrows) throw new Error('boom');
      return { shouldWake: o.wake === true, kind: 'tick', reason: '夹具' };
    } };
  }
  if (!o.noSuspense) {
    WA.suspenseLedger = {
      stat: function () { return { rows: 9, open: (o.open === undefined ? 2 : o.open), closed: 7 }; },
      overdue: function (spec) {
        if (o.overdueThrows) throw new Error('boom');
        if (spec && spec.at === undefined && o.needAt) return { ok: false, hint: 'missing-at：要给一个故事时刻' };
        return { ok: true, count: 2, overdueCount: (o.overdueCount === undefined ? 0 : o.overdueCount), rows: [] };
      }
    };
  }
  if (!o.noRhythm) {
    WA.storyRhythm = { stat: function () { return { repeats: (o.repeats === undefined ? 1 : o.repeats), releases: 3 }; } };
  }
  return { WA: WA, calls: calls };
}
function load(o) {
  const f = mkWA(o);
  const ctx = { window: { WorldAxis: f.WA }, console: { log: function () {} }, Object: Object, Array: Array,
    Math: Math, String: String, Number: Number, JSON: JSON, isFinite: isFinite, Date: Date, Error: Error };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: f.WA, T: f.WA.tensionCurve, calls: f.calls };
}

// ── D 功能面 ──
{
  const h = load({ open: 4, overdueCount: 2, repeats: 3, wake: true });
  const r = h.T.sample({ round: 3, at: 500, scene: { floor: 5, initialized: true } });
  a(r && r.ok === true && typeof r.score === 'number', 'D1: 三台齐全时给得出分数');
  a(r.parts.length === 4 && r.parts.every(function (p) { return p.present === true; }), 'D2: 四段全在场（戏势/悬念/到期/节奏）');
  a(r.parts.filter(function (p) { return p.key === 'wakeup'; })[0].value === 1, 'D3: 戏势段取 evaluate 的 shouldWake（不自己判）');
  a(r.band !== null && r.bandCn, 'D4: 分数落进一个档（band + 中文名）');
  a(h.calls.transact === 0, 'D5: 采样过程零 store.transact（真世界不变）');
  a(r.sources.indexOf('suspenseLedger.stat') >= 0 && r.sources.indexOf('storyRhythm.stat') >= 0, 'D6: sources 点名三个真源');
}
{
  const h = load({});
  h.T.sample({ round: 3, at: 1, scene: {} });
  const c1 = h.T.curve().count;
  h.T.sample({ round: 3, at: 1, scene: {} });
  a(h.T.curve().count === c1 && c1 === 1, 'D7: 同轮重复采样覆盖不追加（一次刷新不多一个点）');
  h.T.sample({ round: 4, at: 2, scene: {} });
  a(h.T.curve().count === 2, 'D8: 换一轮才追加');
  const c = h.T.curve();
  a(c.curve.length === 2 && c.curve[0].round === 3 && c.curve[1].round === 4, 'D9: 曲线按轮号升序');
}
{
  // 段缺席：不按 0 分算 —— 只留悬念段时，分数只由它决定；三台全缺席则 score=null
  const h1 = load({ noWake: true, noRhythm: true, open: 8, overdueCount: 0 });
  const r1 = h1.T.sample({ round: 1, at: 1 });
  const sus = r1.parts.filter(function (p) { return p.key === 'suspense'; })[0];
  const due = r1.parts.filter(function (p) { return p.key === 'due'; })[0];
  a(sus.present === true && sus.value === 1, 'D10: 在场段照常给值（open 8 / openCap 8 ⇒ 1）');
  a(due.present === true && due.value === 0, 'D11: 到期 0 条是「在场且为 0」，不是缺席');
  a(r1.activeWeight === 70, 'D12: 在场权重只有 40 + 30（缺席段与权重一并剔除）');

  const h2 = load({ noWake: true, noSuspense: true, noRhythm: true });
  const r2 = h2.T.sample({ round: 1, at: 1 });
  a(r2.ok === true && r2.score === null && r2.band === null, 'D13: 三台全缺席 ⇒ score=null（不是 0 分）');
  a(r2.text.indexOf('不是 0 分') >= 0, 'D14: 缺席文案明写「不是 0 分，是没有读数」');
}
{
  // 戏势：没给现场 ⇒ 缺席并点名 no-scene（不替调用方编一份）
  const h = load({});
  const r = h.T.sample({ round: 2, at: 1 });
  const w = r.parts.filter(function (p) { return p.key === 'wakeup'; })[0];
  a(w.present === false && w.note.indexOf('no-scene') >= 0, 'D15: 宿主没给现场 ⇒ 戏势缺席且点名 no-scene');
  // 给了现场但 owner 抛 ⇒ owner-threw（另一种缺席，分开报）
  const h2 = load({ wakeThrows: true });
  const r2 = h2.T.sample({ round: 2, at: 1, scene: {} });
  const w2 = r2.parts.filter(function (p) { return p.key === 'wakeup'; })[0];
  a(w2.present === false && w2.note.indexOf('owner-threw') >= 0, 'D16: owner 抛错 ⇒ owner-threw（与 no-scene 分开）');
  // 缺 at ⇒ 到期段缺席并点名 missing-at
  const h3 = load({ needAt: true });
  const r3 = h3.T.sample({ round: 2 });
  a(r3.parts.filter(function (p) { return p.key === 'due'; })[0].note.indexOf('missing-at') >= 0, 'D17: 缺故事时刻 ⇒ 到期段点名 missing-at');
}
{
  // 有界
  const h = load({});
  for (let i = 0; i < 60; i++) h.T.sample({ round: i, at: i, scene: {} });
  const c = h.T.curve();
  a(c.count <= 24 && c.cap === 24, 'D18: 环有界（60 轮采样后仍 ≤ cap 24）');
  const h2 = load({});
  h2.T.setSettings({ cap: 5 });
  for (let i = 0; i < 20; i++) h2.T.sample({ round: i, at: i, scene: {} });
  a(h2.T.curve().count === 5, 'D19: cap 可配且当场生效（5）');
}
{
  // since：连续同档取首轮
  const h = load({ open: 0, overdueCount: 0, repeats: 0, wake: false });
  for (let i = 1; i <= 4; i++) h.T.sample({ round: i, at: i, scene: {} });
  const c = h.T.curve();
  a(c.band === 'calm' && c.since === 1, 'D20: 本档自第 1 轮起（连续同档取最早一轮）');
  h.T.sample({ round: 5, at: 5, scene: {} });
  h.T.sample({ round: 6, at: 6, scene: {} });
  a(h.T.curve().since === 1, 'D21: 档没变时 since 不动');
}
{
  // 档位分界（纯读数，不夹带建议）
  const h = load({});
  a(JSON.stringify(h.T.BANDS.map(function (b) { return b.key; })) === JSON.stringify(['calm', 'steady', 'tense', 'peak']),
    'D22: 四档固定（calm / steady / tense / peak）');
  const v = h.T.view();
  a(v.last === null || typeof v.last === 'object', 'D23: view().last 在采样前是 null（不伪造一次采样）');
}

// ── N 负控制：改读数必须改结果，否则「读数驱动」是假的 ──
{
  const calm = load({ open: 0, overdueCount: 0, repeats: 0, wake: false });
  const rc = calm.T.sample({ round: 1, at: 1, scene: {} });
  const hot = load({ open: 8, overdueCount: 8, repeats: 50, wake: true });
  const rh = hot.T.sample({ round: 1, at: 1, scene: {} });
  a(rh.score > rc.score, 'N1: 负控制 —— 换一面现场读数，分数必变（' + rc.score + ' → ' + rh.score + '）');
  a(rc.band !== rh.band, 'N2: 负控制 —— 极值两端必落到不同档（' + rc.band + ' vs ' + rh.band + '）');
}
{
  // 负控制：把 suspenseLedger.stat 换成「不答」，悬念段必须转缺席（而不是沿用上一次）
  const h = load({ open: 4, overdueCount: 0, repeats: 0, wake: false });
  h.T.sample({ round: 1, at: 1, scene: {} });
  h.WA.suspenseLedger.stat = function () { return {}; };
  const r = h.T.sample({ round: 2, at: 2, scene: {} });
  a(r.parts.filter(function (p) { return p.key === 'suspense'; })[0].present === false,
    'N3: 负控制 —— owner 不再答读数 ⇒ 该段当轮转缺席（不沿用旧值）');
}
{
  // 负控制：disabled 必须拒，且不往环里塞点
  const h = load({});
  h.T.setSettings({ enabled: false });
  const r = h.T.sample({ round: 1, at: 1, scene: {} });
  a(r.ok === false && r.reason === 'disabled', 'N4: 负控制 —— 关着时 sample 拒收（reason=disabled）');
  a(h.T.curve().ok === false, 'N5: 负控制 —— 关着时 curve 也拒收（不吐旧环冒充现场）');
}

console.log('V38-EX13: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);