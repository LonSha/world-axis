#!/usr/bin/env node
// WorldAxis tests/v39-ex14-v2653.js (v2.653.0) — EXV39-14 世界承诺专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `rx-promise-ledger` 扫角色台词里的承诺，`payoff-deadline` 催伏笔 —— 都管别人。
//   缺的是最外面一层：**世界对读者许的诺**（「北边有座山，山里住着个疯子」）。
//   本锁咬的七种假绿：
//     ① 世界可以偷偷改口（违背不留据 —— 那是最难被察觉的失信）；
//     ② 反复许同一个诺（每次都当新账，永远不算欠）；
//     ③ 承重可以往下调（随口一提永远不会变成结构承重）；
//     ④ 违背过的诺能靠「补兑现」抹掉（失信被洗白）；
//     ⑤ 兑现过的诺还能再改口（翻案冒充违约）；
//     ⑥ 欠账不排序（最该先还的排在最后 —— 催收等于没催）；
//     ⑦ 容忍期与承重无关（随口一提和结构承重一样急）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/world-promise.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
console.log('=== v39-ex14-v2653: EXV39-14 世界承诺 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.worldPromise') >= 0, 'A1: 引擎自述命名空间 WA.worldPromise');
a(SRC.indexOf("registerModule('engines/world-promise.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/world-promise.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/world-promise.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/world-promise.js': 'worldPromise'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('worldPromise:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'worldPromise'") >= 0, 'A9: 只写一个 store 键 worldPromise');
a(SRC.indexOf('WA.rxPromiseLedger') < 0 && SRC.indexOf('WA.payoffDeadline') < 0,
  'A10: 不读 rx-promise-ledger / payoff-deadline（角色欠的、伏笔欠的、世界欠的是三件事）');

function mk(opt) {
  const o = opt || {};
  const data = o.data || {};
  const ctx = { console: { log() {} }, Date };
  ctx.window = ctx;
  ctx.WorldAxis = {
    settingsBus: {
      read: function () { return o.settings === undefined ? { enabled: true } : o.settings; },
      normalize: function (reg, v) {
        const out = Object.assign({}, v);
        const b = reg && reg.bounds;
        if (b) Object.keys(b).forEach(function (k) {
          const rng = b[k];
          if (typeof out[k] === 'number' && (out[k] < rng[0] || out[k] > rng[1])) out[k] = Math.min(rng[1], Math.max(rng[0], out[k]));
        });
        return out;
      },
      saveOrThrow: function (reg, v) { o.saved = v; o.settings = Object.assign({}, v); }
    },
    store: o.store || { get: function () { return data; }, transact: function (fn) { fn(data); return { ok: true }; } }
  };
  vm.createContext(ctx);
  vm.runInContext(o.src || SRC, ctx);
  return { M: ctx.WorldAxis.worldPromise, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.assert({ key: 'k', claim: 'c' }).reason === 'disabled', 'D1: 关闭时 assert 回 disabled');
a(off.M.pay({ key: 'k' }).reason === 'disabled', 'D2: 关闭时 pay 回 disabled');
a(off.M.debt({ nowTurn: 1 }).reason === 'disabled', 'D3: 关闭时 debt 回 disabled');
a(off.data.worldPromise === undefined, 'D4: 关闭时零 store 写');

// ── D5 许一个诺 ─────────────────────────────────────────────────
const e = mk({});
const w1 = e.M.assert({ key: 'north-mountain', claim: '北边有座山，山里住着个疯子', kind: 'stated', turn: 3 });
a(w1.ok === true && w1.load === 2, 'D5: 明确设定 ⇒ 承重 2（' + w1.load + '）');
a(w1.state === 'pending', 'D6: 初始状态 pending');
a(w1.tolerance === 60, 'D7: 承重 2 的容忍期 = 120/2 = 60 轮（' + w1.tolerance + '）');

// ── D8 容忍期随承重变（核心 ⑦）─────────────────────────────────
const tol = e.M.toleranceOf;
a(tol(1, { baseTurns: 120 }) === 120, 'D8: 承重 1 容忍 120 轮');
a(tol(2, { baseTurns: 120 }) === 60, 'D9: 承重 2 容忍 60 轮');
a(tol(3, { baseTurns: 120 }) === 40, 'D10: 承重 3 容忍 40 轮 —— 越承重越急（' + tol(3, { baseTurns: 120 }) + '）');

// ── D11 不许重复许（核心 ②）────────────────────────────────────
const dup = e.M.assert({ key: 'north-mountain', claim: '北边有座山', kind: 'stated', turn: 5 });
a(dup.reason === 'already-promised', 'D11: 同一 key 再 assert ⇒ already-promised');
a(dup.since === 3, 'D12: 拒收回执带回原登记轮号（' + dup.since + '）');
a(dup.note.indexOf('restate') >= 0, 'D13: 说明里提示「再提一次请用 restate」');

// ── D14 承重只升不降（核心 ③）──────────────────────────────────
const up = e.M.assert({ key: 'north-mountain', claim: '北边有座山，那疯子还在', kind: 'loadbearing', turn: 10, restate: true });
a(up.ok === true && up.restated === true, 'D14: restate 允许重提（restated=true）');
a(up.load === 3 && up.loadRaised === true, 'D15: 承重 2 → 3（只升不降，loadRaised=true）');
a(up.lastMention === 10 && up.sinceTurn === 3, 'D16: 重提只刷新最后提及轮（10），原登记轮不变（3）');
const down = e.M.assert({ key: 'north-mountain', claim: 'x', kind: 'casual', turn: 12, restate: true });
a(down.load === 3, 'D17: 再用 casual 重提，承重仍是 3（**不许往下调**）');
a(down.loadRaised === false, 'D18: 这次 loadRaised=false（没升）');

// ── D19 兑现 ──────────────────────────────────────────────────
const p = e.M.pay({ key: 'north-mountain', how: '第十二章主角上山见到他', turn: 20 });
a(p.ok === true && p.state === 'paid', 'D19: 第 20 轮兑现（state=paid）');
a(p.waitedTurns === 17, 'D20: 等了 17 轮（20 − 3，' + p.waitedTurns + '）');
a(p.late === false, 'D21: 17 < 40（承重 3 的容忍期）⇒ 不算超期');
const p2 = e.M.pay({ key: 'north-mountain', turn: 30 });
a(p2.reason === 'already-paid', 'D22: 重复兑现 ⇒ already-paid');

// ── D23 兑现后不可再违背（核心 ⑤）──────────────────────────────
const pb = e.M.breach({ key: 'north-mountain', why: '改设定', turn: 30 });
a(pb.reason === 'already-paid', 'D23: 已兑现的诺再违背 ⇒ already-paid');
a(pb.note.indexOf('翻案') >= 0, 'D24: 说明里点明「那叫翻案，不叫违约」');

// ── D25 违背必须留据（核心 ①）──────────────────────────────────
const b = mk({});
b.M.assert({ key: 'well', claim: '城东那口井三年没干过', kind: 'stated', turn: 1 });
const nb = b.M.breach({ key: 'well', turn: 50 });
a(nb.reason === 'missing-why', 'D25: 违背不给 why ⇒ missing-why');
a(nb.note.indexOf('改口') >= 0, 'D26: 拒收回执明说「要说清世界为什么改口」');
const okB = b.M.breach({ key: 'well', why: '大旱三年，井到底干了', turn: 50 });
a(okB.ok === true && okB.state === 'broken', 'D27: 给全 why 才记这一笔（state=broken）');
a(okB.irreversible === true, 'D28: 回执标明 irreversible=true（失信是历史）');
a(okB.note.indexOf('不能当没发生过') >= 0, 'D29: 说明里写明「不能当没发生过」');

// ── D30 违背过的诺不能靠补兑现洗白（核心 ④）────────────────────
const late = b.M.pay({ key: 'well', turn: 60 });
a(late.reason === 'already-broken', 'D30: 违背过的诺 pay ⇒ already-broken（不许洗白）');
a(late.note.indexOf('失信是历史') >= 0, 'D31: 说明里点明「失信是历史」');
const reAssert = b.M.assert({ key: 'well', claim: 'x', kind: 'stated', turn: 61 });
a(reAssert.reason === 'already-broken', 'D32: 违背过的诺也不能重新 assert（不能当没发生）');
const reBreach = b.M.breach({ key: 'well', why: 'again', turn: 62 });
a(reBreach.reason === 'already-broken', 'D33: 重复违背 ⇒ already-broken');

// ── D34 settle 只停止催收，不抹记录 ────────────────────────────
const st = b.M.settle({ key: 'well', turn: 70 });
a(st.ok === true && st.state === 'settled' && st.from === 'broken',
  'D34: 违背过的诺可以 settle（from=broken）');
a(st.note.indexOf('不抹掉记录') >= 0, 'D35: 说明里点明「settle 不抹掉记录」');
a(b.M.settle({ key: 'well', turn: 71 }).reason === 'already-settled', 'D36: 重复 settle ⇒ already-settled');
a(b.M.pay({ key: 'well', turn: 72 }).reason === 'already-settled', 'D37: settled 后 pay ⇒ already-settled');

// ── D38 欠账排序（核心 ⑥）─────────────────────────────────────
const d = mk({});
d.M.assert({ key: 'A-casual', claim: 'a', kind: 'casual', turn: 0 });       // tol 120
d.M.assert({ key: 'B-stated', claim: 'b', kind: 'stated', turn: 0 });       // tol 60
d.M.assert({ key: 'C-load', claim: 'c', kind: 'loadbearing', turn: 0 });    // tol 40
const dv = d.M.debt({ nowTurn: 100 });
a(dv.ok === true && dv.pending === 3, 'D38: 三条待还（' + dv.pending + '）');
a(dv.ordered[0].key === 'C-load', 'D39: 最该先还的是承重 3 的那条（' + dv.ordered[0].key + '，比例 ' + dv.ordered[0].ratio + '）');
a(dv.ordered[0].ratio > dv.ordered[1].ratio && dv.ordered[1].ratio > dv.ordered[2].ratio,
  'D40: 排序按超期比例降序（' + dv.ordered.map(function (x) { return x.ratio; }).join(' > ') + '）');
a(dv.ordered[0].overdue === true, 'D41: 承重 3 的那条已超期（100 > 40）');
a(dv.ordered[2].overdue === false, 'D42: 随口那条还没超期（100 < 120）');
a(dv.overdue === 2, 'D43: 共 2 条超期（承重 2 与 3 的那两条）');
a(dv.note.indexOf('世界欠读者的账') >= 0, 'D44: 有超期时说明点明「世界欠读者的账」');

// ── D45 拒收码 ────────────────────────────────────────────────
const rr = mk({});
a(rr.M.assert({ claim: 'c' }).reason === 'missing-key', 'D45: 缺 key ⇒ missing-key');
a(rr.M.assert({ key: 'k' }).reason === 'missing-claim', 'D46: 缺 claim ⇒ missing-claim（本台不发明设定）');
a(rr.M.assert({ key: 'k', claim: 'c', kind: '1.5' }).reason === 'bad-kind',
  'D47: 承重传 "1.5" ⇒ bad-kind');
a(rr.M.pay({ key: 'nope' }).reason === 'not-tracked', 'D48: 兑现没登记过的诺 ⇒ not-tracked');
a(rr.M.breach({ key: 'nope', why: 'x' }).reason === 'not-tracked', 'D49: 违背没登记过的诺 ⇒ not-tracked');
a(rr.M.settle({ key: 'nope' }).reason === 'not-tracked', 'D50: settle 没登记过的诺 ⇒ not-tracked');

// ── D51 有界 ──────────────────────────────────────────────────
const capP = mk({});
capP.M.setSettings({ maxPromises: 4 });
['p1', 'p2', 'p3', 'p4'].forEach(function (k) { capP.M.assert({ key: k, claim: 'c' }); });
const overP = capP.M.assert({ key: 'p5', claim: 'c' });
a(overP.reason === 'too-many-promises', 'D51: 诺数超上限 ⇒ too-many-promises（' + overP.cap + '/' + overP.got + '）');
const capL = mk({});
capL.M.setSettings({ maxLogs: 4 });
for (let i = 0; i < 8; i++) capL.M.assert({ key: 'l', claim: 'c', turn: i, restate: true });
const lg = capL.M.pay({ key: 'l', turn: 9 });
a(lg.ok === true, 'D52: 事件日志有上限时仍可正常兑现');

// ── D53 view ─────────────────────────────────────────────────
const vw = mk({});
vw.M.assert({ key: 'v1', claim: 'c1', kind: 'loadbearing', turn: 0 });
vw.M.assert({ key: 'v2', claim: 'c2', kind: 'casual', turn: 0 });
vw.M.pay({ key: 'v2', turn: 5 });
const v = vw.M.view();
a(v.count === 2 && v.states.pending === 1 && v.states.paid === 1,
  'D53: view 报 2 条 / 1 待还 / 1 已兑现（' + v.count + '/' + v.states.pending + '/' + v.states.paid + '）');
a(v.heaviest.key === 'v1' && v.heaviest.load === 3, 'D54: heaviest 指出最承重的待还诺（' + v.heaviest.key + '）');
a(v.loads.length === 3 && v.loads[2].tolerance === 40, 'D55: view 暴露三档承重及其容忍期');
a(v.storeKey === 'worldPromise', 'D56: view 暴露 storeKey');

// ── D57 debt 带出 broken 清单 ─────────────────────────────────
const bd = mk({});
bd.M.assert({ key: 'bk', claim: 'c', kind: 'stated', turn: 0 });
bd.M.breach({ key: 'bk', why: '设定被更大的设定覆盖', turn: 10 });
const bdv = bd.M.debt({ nowTurn: 20 });
a(bdv.broken.length === 1 && bdv.broken[0].key === 'bk', 'D57: debt 带出已违背清单（' + bdv.broken.length + ' 条）');
a(bdv.broken[0].why.length > 0, 'D58: 违背理由可回看（' + bdv.broken[0].why + '）');
a(bdv.pending === 0, 'D59: 违背的诺不进待还清单');

// ── E 边界 ────────────────────────────────────────────────────
const bnd = mk({});
const stS = bnd.M.setSettings({ maxPromises: 9999, maxLogs: 9999, baseTurns: 1 });
a(stS.ok === true && stS.settings.maxPromises === 256 && stS.settings.maxLogs === 64 && stS.settings.baseTurns === 10,
  'E1: settings 越界夹回（256 / 64 / 10）');
const bad = mk({ data: { worldPromise: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 worldPromise 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.assert({ key: 'a', claim: 'c' });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.assert({ key: 'a', claim: 'c' });
a(clr.M.clear().ok === true && clr.M.view().count === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 让承重可以往下调 —— D17 应当当场变红
const n1src = broken('const finalLoad = Math.max(prevLoad, load);', 'const finalLoad = load;', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  nb.M.assert({ key: 'k', claim: 'c', kind: 'loadbearing', turn: 0 });
  const r0 = nb.M.assert({ key: 'k', claim: 'c', kind: 'casual', turn: 1, restate: true });
  a(r0.load === 1, 'N1: 破坏后承重从 3 掉到 1 —— D17 当场变红，破坏有效');
  const nc = mk({});
  nc.M.assert({ key: 'k', claim: 'c', kind: 'loadbearing', turn: 0 });
  a(nc.M.assert({ key: 'k', claim: 'c', kind: 'casual', turn: 1, restate: true }).load === 3,
    'N1-反证: 真引擎上承重仍是 3 —— 破坏与真值的差异是真的');
}

// N2 让违背可以不留据 —— D25 应当当场变红
const n2src = broken('if (!why) {', 'if (false) {', 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  nb.M.assert({ key: 'k', claim: 'c', turn: 0 });
  const r0 = nb.M.breach({ key: 'k', turn: 5 });
  a(r0.ok === true && r0.state === 'broken', 'N2: 破坏后不说理由也能记违背 —— D25 当场变红，破坏有效');
  const nc = mk({});
  nc.M.assert({ key: 'k', claim: 'c', turn: 0 });
  a(nc.M.breach({ key: 'k', turn: 5 }).reason === 'missing-why',
    'N2-反证: 真引擎回 missing-why —— 破坏与真值的差异是真的');
}

// N3 让违背过的诺可以被 pay 洗白 —— D30 应当当场变红
const n3src = broken("if (stored.state === 'broken') {\n      stat.refused++; stat.lastReason = 'already-broken';\n      return { ok: false, reason: 'already-broken', key: key, note: '违背过的诺不能靠「补兑现」抹掉 —— 失信是历史' };",
  "if (false) {\n      stat.refused++; stat.lastReason = 'already-broken';\n      return { ok: false, reason: 'already-broken', key: key, note: '违背过的诺不能靠「补兑现」抹掉 —— 失信是历史' };",
  'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  nb.M.assert({ key: 'k', claim: 'c', turn: 0 });
  nb.M.breach({ key: 'k', why: 'x', turn: 5 });
  const r0 = nb.M.pay({ key: 'k', turn: 10 });
  a(r0.ok === true && r0.state === 'paid', 'N3: 破坏后违背的诺被「补兑现」洗白（state=' + r0.state + '）—— D30 当场变红，破坏有效');
  const nc = mk({});
  nc.M.assert({ key: 'k', claim: 'c', turn: 0 });
  nc.M.breach({ key: 'k', why: 'x', turn: 5 });
  a(nc.M.pay({ key: 'k', turn: 10 }).reason === 'already-broken',
    'N3-反证: 真引擎回 already-broken —— 破坏与真值的差异是真的');
}

// N4 让容忍期与承重无关 —— D10/D42 应当当场变红
const n4src = broken('return Math.max(1, Math.floor(base / l));', 'return base;', 'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  a(nb.M.toleranceOf(3, { baseTurns: 120 }) === 120,
    'N4: 破坏后承重 3 也容忍 120 轮 —— D10 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.toleranceOf(3, { baseTurns: 120 }) === 40,
    'N4-反证: 真引擎上承重 3 只容忍 40 轮 —— 破坏与真值的差异是真的');
}

// N5 让欠账不排序（保持原序）—— D39/D40 应当当场变红
const n5src = broken('if (b.ratio !== a.ratio) return b.ratio - a.ratio;\n      return b.load - a.load;',
  'return 0;', 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  nb.M.assert({ key: 'A', claim: 'a', kind: 'casual', turn: 0 });
  nb.M.assert({ key: 'C', claim: 'c', kind: 'loadbearing', turn: 0 });
  const r0 = nb.M.debt({ nowTurn: 100 });
  a(r0.ordered[0].key === 'A', 'N5: 破坏后最该先还的（C）排在最后，第一位是 casually 的 A —— D39 当场变红，破坏有效');
  const nc = mk({});
  nc.M.assert({ key: 'A', claim: 'a', kind: 'casual', turn: 0 });
  nc.M.assert({ key: 'C', claim: 'c', kind: 'loadbearing', turn: 0 });
  a(nc.M.debt({ nowTurn: 100 }).ordered[0].key === 'C',
    'N5-反证: 真引擎上承重的排第一 —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX14: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
