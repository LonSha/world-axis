#!/usr/bin/env node
// WorldAxis tests/v39-ex18-v2653.js (v2.653.0) — EXV39-18 后果的息专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   既有五台（consequence-schedule / rx-stakes-ledger / player-stake /
//   cost-preview / cost-guard）管「会不会发生 / 花多少 / 写了没」。
//   **没有一台管「已经发生过多少次」。** 而读者的痛感是按次数衰减的。
//   本锁咬的七种假绿：
//     ① 重复发生不掉价（第 5 次和第 1 次一样痛 —— 那世界就没有边际效用）；
//     ② 掉到 0（彻底麻木 —— 「再也不痛」等于世界死了）；
//     ③ 掉得比增量快（分量回涨 —— 那不是衰减，是奖励）；
//     ④ 绑定成环（A 绑 B、B 绑 A —— 计数爆炸）；
//     ⑤ 绑定不传播（绑了等于没绑）；
//     ⑥ 初始为 0 也接受；
//     ⑦ 用完几次后读数不可核（只给分量不给次数与基数）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/consequence-interest.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
console.log('=== v39-ex18-v2653: EXV39-18 后果的息 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.consequenceInterest') >= 0, 'A1: 引擎自述命名空间 WA.consequenceInterest');
a(SRC.indexOf("registerModule('engines/consequence-interest.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/consequence-interest.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/consequence-interest.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/consequence-interest.js': 'consequenceInterest'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('consequenceInterest:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'consequenceInterest'") >= 0, 'A9: 只写一个 store 键 consequenceInterest');
a(SRC.indexOf('WA.consequenceSchedule') < 0 && SRC.indexOf('WA.rxStakesLedger') < 0
  && SRC.indexOf('WA.playerStake') < 0 && SRC.indexOf('WA.costPreview') < 0 && SRC.indexOf('WA.costGuard') < 0,
  'A10: 不读既有五台后果模块（它们管「会不会 / 多少 / 写了没」，本台管「几次」）');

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
  return { M: ctx.WorldAxis.consequenceInterest, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.register({ key: 'k', base: 1 }).reason === 'disabled', 'D1: 关闭时 register 回 disabled');
a(off.M.fire({ key: 'k' }).reason === 'disabled', 'D2: 关闭时 fire 回 disabled');
a(off.M.read({ key: 'k' }).reason === 'disabled', 'D3: 关闭时 read 回 disabled');
a(off.data.consequenceInterest === undefined, 'D4: 关闭时零 store 写');

// ── D5 衰减公式（核心 ①）──────────────────────────────────────
const e = mk({});
const wt = e.M.weightOf;
const cfg = { decayRate: 0.65, minWeight: 0.05 };
a(wt(10, 0, cfg) === 10, 'D5: 还没发生 ⇒ 满分 10');
a(wt(10, 1, cfg) === 10, 'D6: 第 1 次发生 ⇒ 仍 10（第一次不打折）');
a(wt(10, 2, cfg) === 6.5, 'D7: 第 2 次 ⇒ 10 × 0.65 = 6.5');
a(wt(10, 3, cfg) === 4.225, 'D8: 第 3 次 ⇒ 10 × 0.65² = 4.225');
a(wt(10, 4, cfg) < wt(10, 3, cfg), 'D9: 第 4 次 < 第 3 次（严格递减）');
a(wt(10, 9, cfg) >= 0.05, 'D10: 第 9 次仍 ≥ 下限 0.05（绝不归零）—— 核心 ②');
a(wt(10, 100, cfg) === 0.05, 'D11: 第 100 次恰为下限 0.05（夹住，不是 0）');

// ── D12 不许为 0 也不许为负（核心 ②⑥）────────────────────────
a(wt(1, 50, cfg) > 0, 'D12: 分量 1 传 50 次仍 > 0（' + wt(1, 50, cfg) + '）');
a(wt(0, 5, cfg) === 0, 'D13: 基数 0 ⇒ 0（基数本身无效）');

// ── D14 登记与发生 ────────────────────────────────────────────
const m = mk({});
const reg = m.M.register({ key: '刀伤', base: 8, label: '主角的刀伤' });
a(reg.ok === true && reg.base === 8, 'D14: 登记「刀伤」分量 8');
a(reg.times === 0 && reg.effective === 8, 'D15: 初始 0 次 / 有效 8');
const f1 = m.M.fire({ key: '刀伤', note: '第一次复发' });
a(f1.ok === true && f1.times === 1, 'D16: 第 1 次发生 ⇒ times=1');
a(f1.effective === 8, 'D17: 第 1 次仍 8（不打折）');
const f2 = m.M.fire({ key: '刀伤', note: '第二次复发' });
a(f2.times === 2 && f2.effective === 5.2, 'D18: 第 2 次 ⇒ 8 × 0.65 = 5.2');
a(f2.decayed === true, 'D19: 如实报 decayed=true（已经开始掉价）');
const f3 = m.M.fire({ key: '刀伤' });
a(f3.times === 3 && f3.note.indexOf('只剩') >= 0, 'D20: 第 3 次时说明里点明「痛感只剩」');

// ── D21 单调递减（核心 ③）────────────────────────────────────
const mono = mk({});
mono.M.register({ key: 'x', base: 10 });
let prev = Infinity, monoOk = true;
for (let i = 1; i <= 8; i++) {
  const r = mono.M.fire({ key: 'x' });
  if (r.effective > prev) monoOk = false;
  prev = r.effective;
}
a(monoOk, 'D21: 连发 8 次，每一次的有效分量都不高于上一次（绝不回涨）');

// ── D22 绑定传播（核心 ⑤）────────────────────────────────────
const tie = mk({});
tie.M.register({ key: 'A', base: 10 });
tie.M.register({ key: 'B', base: 10 });
const t1 = tie.M.tie({ from: 'A', to: 'B', why: '刀伤每次都带出旧案' });
a(t1.ok === true && t1.from === 'A' && t1.to === 'B', 'D22: A 绑定 B 成功');
const tf = tie.M.fire({ key: 'A' });
a(tf.tied.length === 1 && tf.tied[0] === 'B', 'D23: A 发生一次 ⇒ B 也记一次（tied 报出 B）');
a(tie.M.read({ key: 'B' }).times === 1, 'D24: B 的次数确实变成 1（传播生效）');
a(tie.M.read({ key: 'A' }).times === 1, 'D25: A 自己的次数也是 1（一次不双记）');

// ── D26 绑定不许成环（核心 ④）───────────────────────────────
const cy = tie.M.tie({ from: 'B', to: 'A', why: '反向也绑' });
a(cy.reason === 'cycle', 'D26: B→A 会成环 ⇒ cycle（拒收）');
a(cy.note.indexOf('计数爆炸') >= 0, 'D27: 说明里点明「环会让计数爆炸」');
const self = tie.M.tie({ from: 'A', to: 'A' });
a(self.reason === 'cycle', 'D28: 把 A 绑到自己身上 ⇒ cycle');
a(tie.M.read({ key: 'B' }).tieTo === null, 'D29: 拒收后 B 的绑定关系未变（仍是 null）');

// ── D30 三段链也成环 ─────────────────────────────────────────
const ch = mk({});
ch.M.register({ key: 'p', base: 1 });
ch.M.register({ key: 'q', base: 1 });
ch.M.register({ key: 'r', base: 1 });
ch.M.tie({ from: 'p', to: 'q' });
ch.M.tie({ from: 'q', to: 'r' });
const chc = ch.M.tie({ from: 'r', to: 'p' });
a(chc.reason === 'cycle', 'D30: 三段链 p→q→r 再绑 r→p ⇒ cycle（链也查）');

// ── D31 拒收码 ────────────────────────────────────────────────
const rr = mk({});
a(rr.M.register({ base: 1 }).reason === 'missing-key', 'D31: 登记缺 key ⇒ missing-key');
a(rr.M.register({ key: 'k', base: 0 }).reason === 'bad-base', 'D32: base 0 ⇒ bad-base（0 等于它从不重要）');
a(rr.M.register({ key: 'k', base: -5 }).reason === 'bad-base', 'D33: base 负数 ⇒ bad-base');
rr.M.register({ key: 'k', base: 1 });
a(rr.M.fire({ key: 'k', count: 1.5 }).reason === 'bad-count', 'D34: 发生次数 1.5 ⇒ bad-count');
a(rr.M.fire({ key: 'k', count: 0 }).reason === 'bad-count', 'D35: 发生次数 0 ⇒ bad-count');
a(rr.M.fire({ key: 'zzz' }).reason === 'not-registered', 'D36: 没登记的后果发生 ⇒ not-registered');
a(rr.M.read({ key: 'zzz' }).reason === 'not-registered', 'D37: 读没登记的后果 ⇒ not-registered');
a(rr.M.tie({ from: 'k', to: 'zzz' }).reason === 'not-registered', 'D38: 绑向未登记的后果 ⇒ not-registered');

// ── D39 有界 ──────────────────────────────────────────────────
const cap = mk({});
cap.M.setSettings({ maxKeys: 4 });
['a', 'b', 'c', 'd'].forEach(function (k) { cap.M.register({ key: k, base: 1 }); });
const overK = cap.M.register({ key: 'e', base: 1 });
a(overK.reason === 'too-many-keys', 'D39: 后果种类超上限 ⇒ too-many-keys（' + overK.cap + '/' + overK.got + '）');
const capL = mk({});
capL.M.setSettings({ maxLogs: 4 });
capL.M.register({ key: 'l', base: 100 });
for (let i = 0; i < 10; i++) capL.M.fire({ key: 'l', note: 'n' + i });
const raw = capL.data.consequenceInterest[0];
a(raw.logs.length === 4, 'D40: 日志被压在 4 条（' + raw.logs.length + '）—— FIFO');
a(raw.times === 10, 'D41: 但 times 仍记 10（日志上限不吞计数）');

// ── D42 view / 可核（核心 ⑦）─────────────────────────────────
const vw = mk({});
vw.M.register({ key: 'v1', base: 10 });
vw.M.fire({ key: 'v1' });
vw.M.fire({ key: 'v1' });
vw.M.fire({ key: 'v1' });
vw.M.register({ key: 'v2', base: 4 });
const v = vw.M.view();
a(v.keys === 2 && v.fired === 3, 'D42: view 报 2 种后果 / 共发生 3 次（' + v.keys + '/' + v.fired + '）');
a(v.mostWorn.length === 1 && v.mostWorn[0].key === 'v1', 'D43: mostWorn 只列已发生过的（v1）');
a(v.mostWorn[0].times === 3 && v.mostWorn[0].base === 10 && v.mostWorn[0].effective === 4.225,
  'D44: 次数 / 基数 / 有效分量三者都给出（可核，' + v.mostWorn[0].effective + '）');
const rd = vw.M.read({ key: 'v1' });
a(rd.lostRatio === 0.58, 'D45: read 报出已损失比例 0.58（1 − 4.225/10）');
a(v.storeKey === 'consequenceInterest', 'D46: view 暴露 storeKey');

// ── E 边界 ────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ decayRate: 99, minWeight: 99, maxKeys: 9999, maxLogs: 9999 });
a(st.ok === true && st.settings.decayRate === 0.95 && st.settings.minWeight === 0.3
  && st.settings.maxKeys === 128 && st.settings.maxLogs === 64,
  'E1: settings 越界夹回（0.95 / 0.3 / 128 / 64）');
const bad = mk({ data: { consequenceInterest: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 consequenceInterest 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.register({ key: 'a', base: 1 });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.register({ key: 'a', base: 1 });
a(clr.M.clear().ok === true && clr.M.view().keys === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 让衰减率变 1（永不衰减）—— D7~D9 应当当场变红
const n1src = broken('const rate = Math.max(0.2, Math.min(0.95, num((cfg || {}).decayRate, DEF.decayRate)));',
  'const rate = 1;', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  a(nb.M.weightOf(10, 9, { decayRate: 0.65, minWeight: 0.05 }) === 10,
    'N1: 破坏后第 9 次仍是满分 10（永不掉价）—— D10/D11 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.weightOf(10, 9, { decayRate: 0.65, minWeight: 0.05 }) < 10,
    'N1-反证: 真引擎上第 9 次已衰减 —— 破坏与真值的差异是真的');
}

// N2 去掉下限（允许归零）—— D10/D11/D12 应当当场变红
const n2src = broken('return Math.round(Math.max(Math.min(b, floor), raw) * 10000) / 10000;',
  'return Math.round(raw * 10000) / 10000;', 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  const v0 = nb.M.weightOf(10, 100, { decayRate: 0.65, minWeight: 0.05 });
  a(v0 < 0.05, 'N2: 破坏后第 100 次掉到 ' + v0 + '（低于下限 0.05）—— D11 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.weightOf(10, 100, { decayRate: 0.65, minWeight: 0.05 }) === 0.05,
    'N2-反证: 真引擎上夹在 0.05 —— 破坏与真值的差异是真的');
}

// N3 去掉环检测 —— D26/D28/D30 应当当场变红
const n3src = broken('if (wouldCycle(cur.rows, from, to)) {', 'if (false) {', 'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  nb.M.register({ key: 'A', base: 1 });
  nb.M.register({ key: 'B', base: 1 });
  nb.M.tie({ from: 'A', to: 'B' });
  const r0 = nb.M.tie({ from: 'B', to: 'A' });
  a(r0.ok === true, 'N3: 破坏后反向绑定被接受（成环）—— D26 当场变红，破坏有效');
  const nc = mk({});
  nc.M.register({ key: 'A', base: 1 });
  nc.M.register({ key: 'B', base: 1 });
  nc.M.tie({ from: 'A', to: 'B' });
  a(nc.M.tie({ from: 'B', to: 'A' }).reason === 'cycle',
    'N3-反证: 真引擎回 cycle —— 破坏与真值的差异是真的');
}

// N4 让绑定不传播 —— D23/D24 应当当场变红
const n4src = broken('if (row.tieTo) bump(row.tieTo, n, depth + 1);',
  'if (false) bump(row.tieTo, n, depth + 1);', 'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  nb.M.register({ key: 'A', base: 10 });
  nb.M.register({ key: 'B', base: 10 });
  nb.M.tie({ from: 'A', to: 'B' });
  nb.M.fire({ key: 'A' });
  a(nb.M.read({ key: 'B' }).times === 0,
    'N4: 破坏后 A 发生了但 B 没被记（传播断了）—— D24 当场变红，破坏有效');
  const nc = mk({});
  nc.M.register({ key: 'A', base: 10 });
  nc.M.register({ key: 'B', base: 10 });
  nc.M.tie({ from: 'A', to: 'B' });
  nc.M.fire({ key: 'A' });
  a(nc.M.read({ key: 'B' }).times === 1, 'N4-反证: 真引擎上 B 记 1 次 —— 破坏与真值的差异是真的');
}

// N5 让基数为 0 也接受 —— D32 应当当场变红
const n5src = broken('if (!isFinite(base) || base <= 0) {', 'if (!isFinite(base)) {', 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  a(nb.M.register({ key: 'k', base: 0 }).ok === true,
    'N5: 破坏后基数为 0 也被接受 —— D32 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.register({ key: 'k', base: 0 }).reason === 'bad-base',
    'N5-反证: 真引擎回 bad-base —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX18: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
