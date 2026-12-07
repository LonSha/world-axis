#!/usr/bin/env node
// WorldAxis tests/v38-ex11-v2651.js (v2.651.0) — EXV38-11 代价预估专锁
//   咬四件事：① 预演把真世界写脏（untouched 假声明）；② 算不出来时给「零消耗」假账单；
//   ③ 抄一份扣减公式进本模块（两处判同一个数）；④ whoObjects 编一个人出来。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/cost-preview.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
console.log('=== v38-ex11-v2651: EXV38-11 代价预估 ===');

a(SRC.indexOf('WA.costPreview') >= 0, 'A1: 自述命名空间 WA.costPreview');
a(SRC.indexOf("registerModule('engines/cost-preview.js'") >= 0, 'A2: 尾部 registerModule');
a(SRC.indexOf('Math.round(rawCost') < 0 && SRC.indexOf('* 0.5') < 0,
  'A3: 没有抄一份扣减公式进来（0.5 与 round(rawCost…) 都住在 owner 里）');
a(SRC.indexOf('realStore.transact = function') >= 0 && SRC.indexOf('realStore.transact = realTransact') >= 0,
  'A4: 沙箱姿势写在源码里（方法补丁 + finally 复位），不是空口声明');
a(SRC.indexOf('WA.store = sand') < 0, 'A4b: 没有整个换掉 WA.store（那会被判跨文件写 + 环）');
a(IDX.indexOf("'engines/cost-preview.js'") >= 0 && RUN.indexOf("'engines/cost-preview.js'") >= 0
  && DIAG.indexOf("'engines/cost-preview.js': 'costPreview'") >= 0, 'A5: 三处装载登记齐');

function mkReal(state) {
  return {
    get: function () { return state; },
    transact: function (fn) { let r; try { r = fn(state); } catch (e) { return { ok: false }; } return { ok: true, result: r }; }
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
function makeOwner(WA) {
  return {
    applyEvaluationCosts: function (spec) {
      let out = null;
      WA.store.transact(function (d) {
        d.actors = d.actors || {};
        d.actors[spec.actorId] = d.actors[spec.actorId] || { stamina: 100, fatigue: 0, conditions: [] };
        const x = d.actors[spec.actorId];
        x.stamina = Math.max(0, x.stamina - 10);
        x.fatigue += 5;
        if (x.stamina <= 0 && x.conditions.indexOf('exhausted') < 0) x.conditions.push('exhausted');
        d.actionCostLogs = d.actionCostLogs || [];
        d.actionCostLogs.push({ actorId: spec.actorId });
        out = { ok: true, cost: 10, multiplier: 1, remainingStamina: x.stamina, fatigue: x.fatigue, exhausted: x.stamina <= 0 };
      });
      return out;
    }
  };
}
function mk(src, opt) {
  const o = opt || {};
  const state = o.state === undefined
    ? { actors: { 阿甲: { stamina: 100, fatigue: 0, conditions: [] } }, actionCostLogs: [] }
    : JSON.parse(JSON.stringify(o.state));
  const WA = { registerModule: function () {}, __settingsRegs: [] };
  WA.settingsBus = {
    read: function () { return o.settings || {}; },
    normalize: function (r, v) { return Object.assign({}, v); },
    saveOrThrow: function () {}
  };
  WA.store = mkReal(state);
  WA.exec = mkExec(WA.store);
  if (o.owner !== null) WA.actionCostFeedback = (o.ownerFactory && o.ownerFactory(WA)) || makeOwner(WA);
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array, Math: Math,
    String: String, Number: Number, JSON: JSON, isFinite: isFinite, Date: Date };
  vm.createContext(ctx);
  vm.runInContext(o.src || src, ctx, { filename: REL });
  return WA;
}

{
  const WA = mk(SRC);
  const r = WA.costPreview.preview({ actorId: '阿甲', actionKey: 'work' });
  a(r.ok === true && r.dryRun === true, 'D1: 真跑 owner 拿到结论（dryRun 标记在）');
  const sp = (r.spends || []).filter(function (x) { return x.key === 'stamina'; })[0];
  a(!!sp && sp.from === 100 && sp.to === 90 && sp.delta === -10, 'D2: 体力 100 → 90 逐账报出来');
  a(r.untouched === true, 'D3: 预演一个字节都没写进真世界（untouched）');
  a(WA.store.get().actors['阿甲'].stamina === 100 && WA.store.get().actionCostLogs.length === 0,
    'D4: 真世界的体力仍是 100、代价账仍 0 条（不是「演出后自己复原」）');
  a(r.whoObjects.length === 0 && r.whoObjectsSource === 'absent'
    && String(r.whoObjectsNote).indexOf('不是「没人反对」') >= 0, 'D5: whoObjects 空但有缺席点名（不编人）');
}
{
  const WA = mk(SRC, { ownerFactory: function (W) { return { applyEvaluationCosts: function () { return { ok: false, reason: 'missing-action-key' }; } }; } });
  const r = WA.costPreview.preview({ actorId: '阿甲', actionKey: 'x' });
  a(r.ok === false && r.reason === 'missing-action-key' && r.hint.indexOf('不是「不用花」') >= 0,
    'D6: owner 拒收 ⇒ 不给假账单，且说清「不是不用花」');
}
{
  const WA = mk(SRC);
  const r = WA.costPreview.preview({ actionKey: 'work' });
  a(r.ok === false && r.reason === 'missing-actor', 'D7: 缺 actorId ⇒ 拒收（不拿默认人顶替）');
}
{
  const WA = mk(SRC, { owner: null });
  const r = WA.costPreview.preview({ actorId: '阿甲', actionKey: 'work' });
  a(r.ok === false && r.reason === 'owner-absent' && r.owner === 'engines/action-cost-feedback.js',
    'D8: owner 缺席 ⇒ 点名文件');
}
{
  const WA = mk(SRC, { settings: { enabled: false } });
  const r = WA.costPreview.preview({ actorId: '阿甲', actionKey: 'work' });
  a(r.ok === false && r.reason === 'disabled', 'D9: 关掉 ⇒ 直接说关掉，不给半份账单');
}
{
  const WA = mk(SRC, { state: {} });
  const r = WA.costPreview.preview({ actorId: '阿甲', actionKey: 'work' });
  a(r.ok === true && r.spends.length === 0 && r.unknown.join(' ').indexOf('不替你假设 100') >= 0,
    'D10: 行动者没档案 ⇒ 不报 from、不假设 100');
}
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  // 负控制：不打方法补丁 ⇒ owner 写进真世界，untouched 必须变 false。
  const s = cut(SRC, '        realStore.transact = function (fn, why) { return sand.transact(fn, why); };\n',
    '        void 0;\n', 'patch');
  const WA = mk(s);
  const r = WA.costPreview.preview({ actorId: '阿甲', actionKey: 'work' });
  a(r.untouched === false, 'N1: 不打补丁 ⇒ untouched 变红（这条断言不是摆设）');
  a(WA.store.get().actors['阿甲'].stamina === 90, 'N2: 真世界体力真被扣到 90（证明 N1 的成因）');
  a(WA.costPreview.stat().drifted >= 1, 'N2b: 同时记进 drifted（坏预演会留下读数）');
}
{
  const WA = mk(SRC);
  const r = WA.costPreview.preview({ actorId: '阿甲', actionKey: 'work' });
  a(r.untouched === true && WA.costPreview.stat().drifted === 0, 'N3: 原版上同款判据为真（不与负控制同红）');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);