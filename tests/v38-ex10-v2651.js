#!/usr/bin/env node
// WorldAxis tests/v38-ex10-v2651.js (v2.651.0) — EXV38-10 行动预演专锁
//   咬四件事：① 预演把真世界写脏（真跑 admit 却不进沙箱）；
//   ② 自己判「能不能开工」（两处判 = 两处会打架）；③ 找不到行动时拿第一条顶替；
//   ④ 变了却报「一本都不变」（假 from→to）。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/act-preflight.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
console.log('=== v38-ex10-v2651: EXV38-10 行动预演 ===');

a(SRC.indexOf('WA.actPreflight') >= 0, 'A1: 自述命名空间 WA.actPreflight');
a(SRC.indexOf("registerModule('engines/act-preflight.js'") >= 0, 'A2: 尾部 registerModule');
a(SRC.indexOf('admit(id, at') >= 0 && SRC.indexOf('act.admit =') < 0,
  'A3: 只调 owner 的 admit（没有自己写一份准入判定）');
a(SRC.indexOf('store.transact') < 0 && SRC.indexOf('draft.') < 0, 'A4: 零 transact / 零 draft');
a(IDX.indexOf("'engines/act-preflight.js'") >= 0 && RUN.indexOf("'engines/act-preflight.js'") >= 0
  && DIAG.indexOf("'engines/act-preflight.js': 'actPreflight'") >= 0, 'A5: 三处装载登记齐');
a(SRC.indexOf('WA.costPreview') >= 0, 'A6: 「花什么」委托 costPreview（不自己算一份代价）');

function mkReal(state) {
  return {
    get: function () { return state; },
    transact: function (fn) { try { fn(state); } catch (e) { return { ok: false }; } return { ok: true }; }
  };
}
function mkExec(real) {
  const stack = [];
  return {
    withContext: function (ctx, fn) { stack.push(ctx); try { return fn(); } finally { stack.pop(); } },
    current: function () { return stack.length ? stack[stack.length - 1] : null; },
    storeOf: function (fb) { const c = this.current(); return (c && c.store) ? c.store : fb; },
    cloneState: function () { return JSON.parse(JSON.stringify(real.get())); },
    sandStore: function (base) {
      return {
        sand: true,
        get: function () { return base; },
        read: function (p, fb) {
          if (typeof p !== 'string' || !p) return fb;
          let n = base; const segs = p.split('.');
          for (let i = 0; i < segs.length; i++) { if (n == null) return fb; n = n[segs[i]]; }
          return n === undefined ? fb : n;
        },
        transact: function (fn) { try { fn(base); } catch (e) { return { ok: false, dryRun: true }; } return { ok: true, dryRun: true, state: base }; }
      };
    }
  };
}
function makeAct(WA, verdict) {
  return {
    admit: function (id, at) {
      if (verdict && verdict.ok === false) return Object.assign({}, verdict);
      const st = WA.exec.storeOf(WA.store);
      let ok = false;
      st.transact(function (d) {
        const rows = (d.acts && d.acts.rows) || [];
        for (let i = 0; i < rows.length; i++) {
          if (rows[i].id === id) {
            rows[i].status = 'running';
            rows[i].dueAt = at + 60000;
            rows[i].left = 60000;
            ok = true;
          }
        }
      });
      return ok ? { ok: true, dueAt: at + 60000 } : { ok: false, reason: 'missing' };
    }
  };
}
function mk(src, opt) {
  const o = opt || {};
  const state = o.state === undefined ? {
    acts: { rows: [{ id: 'a1', person: '阿甲', kind: 'move', status: 'planned', place: '广场' }] },
    actors: { 阿甲: { stamina: 100, fatigue: 0, conditions: [] } },
    actionCostLogs: []
  } : JSON.parse(JSON.stringify(o.state));
  const WA = { registerModule: function () {}, __settingsRegs: [] };
  WA.settingsBus = {
    read: function () { return o.settings || {}; },
    normalize: function (r, v) { return Object.assign({}, v); },
    saveOrThrow: function () {}
  };
  WA.store = mkReal(state);
  WA.exec = mkExec(WA.store);
  if (o.act !== null) WA.act = o.act || makeAct(WA, o.verdict);
  if (o.cost !== null) {
    WA.costPreview = o.cost || { preview: function () { return { ok: true, spends: [{ what: '体力', key: 'stamina', from: 100, to: 90, delta: -10, unit: '点' }], hurts: [], willExhaust: false, text: '这一下花 10 点体力' }; } };
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array, Math: Math,
    String: String, Number: Number, JSON: JSON, isFinite: isFinite, Date: Date };
  vm.createContext(ctx);
  vm.runInContext(o.src || src, ctx, { filename: REL });
  return WA;
}

{
  const WA = mk(SRC);
  const r = WA.actPreflight.preflight('a1', { now: 1000 });
  a(r.ok === true && r.admitted === true, 'D1: 预演跑通，admit 给了「开得动」');
  const st = (r.accounts || []).filter(function (x) { return x.key === 'act.status'; })[0];
  a(!!st && st.from === 'planned' && st.to === 'running', 'D2: 状态 planned → running 逐账报出来');
  const due = (r.accounts || []).filter(function (x) { return x.key === 'act.dueAt'; })[0];
  a(!!due && due.to === 61000, 'D3: 什么时候做完也报（dueAt 到 61000）');
  a(r.untouched === true, 'D4: 真世界没被写（沙箱生效）');
  a(WA.store.get().acts.rows[0].status === 'planned', 'D5: 真世界那一条仍是 planned（不是「演完再改回来」）');
  a(r.checked === 8, 'D6: 扫了八本账（不是只扫一本）');
  a(r.spends.length === 1 && r.spends[0].to === 90 && r.costText.indexOf('10 点体力') >= 0,
    'D7: 花什么委托 costPreview 一起给出');
}
{
  const WA = mk(SRC, { verdict: { ok: false, reason: 'busy' } });
  const r = WA.actPreflight.preflight('a1', { now: 1000 });
  a(r.ok === true && r.admitted === false && r.reason === 'busy', 'D8: admit 拒收 ⇒ 原样转述 reason');
  a(r.text.indexOf('开不动') >= 0 && r.text.indexOf('busy') >= 0, 'D9: 玩家那句话里带原因（不是「失败了」）');
  a((r.accounts || []).length === 0, 'D10: 被拒之后一本账都没变（不编一份变化）');
}
{
  const WA = mk(SRC);
  const r = WA.actPreflight.preflight('nope', { now: 1000 });
  a(r.ok === false && r.reason === 'action-not-found' && Array.isArray(r.have),
    'D11: 找不到 ⇒ 直说 + 当场列出表里有什么（不拿第一条顶替）');
}
{
  const WA = mk(SRC, { act: null });
  const r = WA.actPreflight.preflight('a1');
  a(r.ok === false && r.reason === 'owner-absent' && r.owner === 'engines/act.js', 'D12: owner 缺席 ⇒ 点名文件');
}
{
  const WA = mk(SRC, { cost: null });
  const r = WA.actPreflight.preflight('a1', { now: 1000 });
  a(r.ok === true && r.spends.length === 0 && r.unknown.join(' ').indexOf('不替你估一个数') >= 0,
    'D13: costPreview 不在场 ⇒ 如实说「不替你估」，不给 0');
}
{
  const WA = mk(SRC, { settings: { enabled: false } });
  const r = WA.actPreflight.preflight('a1');
  a(r.ok === false && r.reason === 'disabled', 'D14: 关掉 ⇒ 直接说关掉');
}
{
  const WA = mk(SRC, { state: { acts: { rows: [{ id: 'a1', person: '阿甲', kind: 'move', status: 'planned' }] }, actors: {}, actionCostLogs: [] } });
  const c = WA.actPreflight.candidates(6);
  a(c.ok === true && c.planned === 1 && c.rows.length === 1, 'D15: candidates 只列「还没开工」的（planned）');
  a(WA.actPreflight.stat().writes === 0, 'D16: stat.writes 恒 0（零 transact 的读数）');
}
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  const s = cut(SRC, '      r = ex.withContext(ctx, function () { return act.admit(id, at, {}); });',
    '      r = act.admit(id, at, {});', 'sandbox');
  const WA = mk(s);
  const r = WA.actPreflight.preflight('a1', { now: 1000 });
  a(r.untouched === false, 'N1: 不进沙箱 ⇒ untouched 变红（这条断言真能咬）');
  a(WA.store.get().acts.rows[0].status === 'running', 'N2: 真世界那条真被改了（证明 N1 的成因）');
}
{
  const s = cut(SRC, '    for (let i = 0; i < checked; i++) {', '    for (let i = 0; i < Math.min(checked, 1); i++) {', 'first-only');
  const WA = mk(s);
  const r = WA.actPreflight.preflight('a1', { now: 1000 });
  a((r.accounts || []).length === 1, 'N3: 只扫一本 ⇒ 逐账 from→to 变红（不会「一本都不变」混过去）');
}
{
  const WA = mk(SRC);
  const r = WA.actPreflight.preflight('a1', { now: 1000 });
  a(r.untouched === true && (r.accounts || []).length >= 2, 'N4: 原版上同款判据为真（不与负控制同红）');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);