#!/usr/bin/env node
// WorldAxis tests/v39-ex08-v2653.js (v2.653.0) — EXV39-08 人群传染专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `anonymous-mass`（07）只给「有多少人」。人群最要紧的那件事还没人做：
//   **一个人的恐惧，怎么变成一千个人的踩踏。**
//   本锁咬的六种假绿：
//     ① 感染率越过 1（「120% 的人被感染」—— 算术笑话）；
//     ② 无中生有地回落（情绪自己变淡 —— 那不是传染，那是遗忘，归 E1 管）；
//     ③ 密度不影响传播（人群挤不挤一个样 —— 那本台就没有世界参数）；
//     ④ 自持不标记（撤掉源头还传，却报「未自持」—— 读者会以为事件已结束）；
//     ⑤ 自造情绪名（调用方说「恐惧」，引擎自己改成「恐慌」）；
//     ⑥ 轮数不取整也接受（传 1.5 轮是算术，不是故事）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/crowd-contagion.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
console.log('=== v39-ex08-v2653: EXV39-08 人群传染 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.crowdContagion') >= 0, 'A1: 引擎自述命名空间 WA.crowdContagion');
a(SRC.indexOf("registerModule('engines/crowd-contagion.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/crowd-contagion.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/crowd-contagion.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/crowd-contagion.js': 'crowdContagion'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('crowdContagion:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'crowdContagion'") >= 0, 'A9: 只写一个 store 键 crowdContagion');
a(SRC.indexOf('WA.anonymousMass') < 0 && SRC.indexOf('WA.crowdFlow') < 0,
  'A10: 不读 07 与 crowd-flow（07 给分母、crowd-flow 给位置，本台只给比例）');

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
  return { M: ctx.WorldAxis.crowdContagion, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.seed({ crowd: 'a', emotion: 'fear' }).reason === 'disabled', 'D1: 关闭时 seed 回 disabled');
a(off.M.spread({ crowd: 'a' }, 3).reason === 'disabled', 'D2: 关闭时 spread 回 disabled');
a(off.M.state({ crowd: 'a' }).reason === 'disabled', 'D3: 关闭时 state 回 disabled');
a(off.data.crowdContagion === undefined, 'D4: 关闭时零 store 写');

// ── D5 逻辑斯蒂：有上限、不回退（核心 ①②）─────────────────────
const e = mk({});
let cur = 0.05;
const seq = [cur];
for (let i = 0; i < 20; i++) { cur = e.M.stepOnce(cur, 0.35, 1); seq.push(Math.round(cur * 10000) / 10000); }
a(seq.every(function (v) { return v >= 0 && v <= 1; }), 'D5: 20 步全程感染率恒在 [0,1]（' + seq[0] + '→' + seq[20] + '）');
let upOnly = true;
for (let i = 1; i < seq.length; i++) if (seq[i] < seq[i - 1]) upOnly = false;
a(upOnly, 'D6: 20 步单调不减（' + seq.slice(0, 6).join('→') + '…）');
a(seq[20] > 0.99, 'D7: 足够多步后逼近 1（' + seq[20] + '）—— 会饱和但不会超');
a(seq[20] <= 1, 'D8: 且**不超过** 1（饱和即止）');
a(e.M.stepOnce(1, 0.5, 5) === 1, 'D9: 已饱和时再传仍是 1（不回退、不溢出）');
a(e.M.stepOnce(0, 0.5, 5) === 0, 'D10: 零感染时自己不会冒出来（逻辑斯蒂的零点）');

// ── D11 密度影响传播（核心 ③）─────────────────────────────────
const dense = e.M.runRounds(0.05, 5, 0.35, 3);
const sparse = e.M.runRounds(0.05, 5, 0.35, 0);
a(dense.value > sparse.value,
  'D11: 同样的起点与轮数，人多（density 3）传得更快（' + dense.value + ' > ' + sparse.value + '）');
a(sparse.value > 0.05, 'D12: 但再稀也会传一点（' + sparse.value + '）—— 不是「没人就传不动」的假模型');

// ── D13 seed / spread 全流程 ───────────────────────────────────
const m = mk({});
const s1 = m.M.seed({ crowd: 'market', emotion: 'fear', intensity: 0.02, density: 1.5 });
a(s1.ok === true && s1.value === 0.02, 'D13: 点起时感染率就是 2%（不给「一开口就全城恐慌」的假初值）');
a(s1.emotion === 'fear', 'D14: 情绪名原样保留（' + s1.emotion + '）—— 不自造');
const r1 = m.M.spread({ crowd: 'market' }, 1);
a(r1.ok === true && r1.value > s1.value, 'D15: 传 1 轮后上升（' + s1.value + ' → ' + r1.value + '）');
a(r1.track.length === 1, 'D16: track 逐轮记下轨迹（' + r1.track.length + ' 个点）');
a(r1.emotion === 'fear', 'D17: spread 回执带回情绪名（不是「无名的激动」）');

// ── D18 自持标记（核心 ④）─────────────────────────────────────
const m2 = mk({});
m2.M.seed({ crowd: 'street', emotion: 'panic', intensity: 0.02, density: 2 });
let firstSelf = null, results = [];
[1, 2, 3, 4, 5, 6, 8].forEach(function (step) {
  const r = m2.M.spread({ crowd: 'street' }, step);
  results.push({ step: step, value: r.value, self: r.selfSustaining, just: r.justSelfSustained });
  if (r.justSelfSustained && firstSelf === null) firstSelf = r;
});
a(firstSelf !== null, 'D18: 某一轮之后真的自持了（value=' + (firstSelf && firstSelf.value) + '）');
a(firstSelf !== null && firstSelf.justSelfSustained === true, 'D19: 自持那一轮 justSelfSustained=true（只报一次）');
a(firstSelf !== null && firstSelf.note.indexOf('不可逆') >= 0, 'D20: 自持时说明里写明「不可逆」');
const afterSelf = m2.M.spread({ crowd: 'street' }, 1);
a(afterSelf.selfSustaining === true && afterSelf.justSelfSustained === false,
  'D21: 自持之后仍报 selfSustaining=true，但 justSelfSustained 只在那一轮为真（不重复报警）');
// 反证：未自持时不许谎报
const m3 = mk({});
m3.M.seed({ crowd: 'quiet', emotion: 'calm', intensity: 0.02, density: 0 });
const low = m3.M.spread({ crowd: 'quiet' }, 1);
a(low.selfSustaining === false, 'D22: 只传一轮远未到阈值时 selfSustaining=false（不提前宣布失控）');

// ── D23 饱和如实报 ─────────────────────────────────────────────
const sat = m.M.spread({ crowd: 'market' }, 20);
a(sat.saturated === true && sat.value === 1, 'D23: 传到饱和时 saturated=true 且 value 恰为 1（' + sat.value + '）');
a(sat.note.indexOf('饱和') >= 0, 'D24: 饱和时说明里点明「没有未感染者了」');
const sat2 = m.M.spread({ crowd: 'market' }, 5);
a(sat2.value === 1 && sat2.saturated === true, 'D25: 已饱和后再传仍是 1（不会掉下来）');

// ── D26 不自造情绪（核心 ⑤）───────────────────────────────────
const noEmo = e.M.seed({ crowd: 'x' });
a(noEmo.reason === 'missing-emotion', 'D26: 不给情绪名 ⇒ missing-emotion（本台不自造情绪）');
a(noEmo.note.indexOf('不自造') >= 0, 'D27: 拒收回执写明「不自造情绪名」');
const noCrowd = e.M.seed({ emotion: 'fear' });
a(noCrowd.reason === 'missing-crowd', 'D28: 不给人群 ⇒ missing-crowd');

// ── D29 轮数必须取整（核心 ⑥）─────────────────────────────────
const m4 = mk({});
m4.M.seed({ crowd: 'c', emotion: 'fear', intensity: 0.05, density: 1 });
a(m4.M.spread({ crowd: 'c' }, 1.5).reason === 'bad-rounds', 'D29: 传 1.5 轮 ⇒ bad-rounds（轮数是整数）');
a(m4.M.spread({ crowd: 'c' }, 0).reason === 'bad-rounds', 'D30: 传 0 轮 ⇒ bad-rounds（从 1 起）');
a(m4.M.spread({ crowd: 'zzz' }, 3).reason === 'not-tracked', 'D31: 对没种过的人群 spread ⇒ not-tracked');

// ── D32 有界 ───────────────────────────────────────────────────
const capM = mk({});
capM.M.setSettings({ maxCrowds: 2 });
capM.M.seed({ crowd: 'p1', emotion: 'fear' });
capM.M.seed({ crowd: 'p2', emotion: 'fear' });
const over = capM.M.seed({ crowd: 'p3', emotion: 'fear' });
a(over.reason === 'too-many-crowds', 'D32: 人群数超过上限 ⇒ too-many-crowds（' + over.cap + '/' + over.got + '）');
const capR = mk({});
capR.M.setSettings({ maxRounds: 10 });
capR.M.seed({ crowd: 'r', emotion: 'fear' });
const overR = capR.M.spread({ crowd: 'r' }, 11);
a(overR.reason === 'too-many-rounds', 'D33: 轮数超上限 ⇒ too-many-rounds（' + overR.cap + '/' + overR.got + '）');

// ── D34 state / view ──────────────────────────────────────────
const st = m.M.state({ crowd: 'market' });
a(st.ok === true && st.value === 1 && st.selfSustaining === true, 'D34: state 报出此刻感染率与自持（' + st.value + '/' + st.selfSustaining + '）');
a(st.emotion === 'fear' && st.density === 1.5, 'D35: state 同时带回情绪名与密度（' + st.emotion + '/' + st.density + '）');
a(m.M.state({ crowd: 'nope' }).reason === 'not-tracked', 'D36: state 未登记人群 ⇒ not-tracked');
const v = m.M.view();
a(v.crowds === 1 && v.selfSustaining === 1 && v.saturated === 1,
  'D37: view 报 1 个群 / 1 个自持 / 1 个饱和（' + v.crowds + '/' + v.selfSustaining + '/' + v.saturated + '）');
a(v.hottest[0].crowd === 'market', 'D38: hottest 按感染率排序（第一名 market）');
a(v.storeKey === 'crowdContagion', 'D39: view 暴露 storeKey');

// ── E 边界 ────────────────────────────────────────────────────
const bnd = mk({});
const stS = bnd.M.setSettings({ maxCrowds: 9999, rate: 99, selfSustainAt: 99, maxRounds: 99999 });
a(stS.ok === true && stS.settings.maxCrowds === 128 && stS.settings.rate === 1
  && stS.settings.selfSustainAt === 0.95 && stS.settings.maxRounds === 1000,
  'E1: settings 越界夹回（maxCrowds 128 / rate 1 / selfSustainAt 0.95 / maxRounds 1000）');
const bad = mk({ data: { crowdContagion: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 crowdContagion 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.seed({ crowd: 'a', emotion: 'fear' });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.seed({ crowd: 'a', emotion: 'fear' });
a(clr.M.clear().ok === true && clr.M.view().crowds === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 去掉上限（允许越过 1）—— D5/D8 应当当场变红
const n1src = broken('return clamp01(next);', 'return next;', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  const v0 = nb.M.stepOnce(0.9, 1, 5);
  a(v0 > 1, 'N1: 去掉 [0,1] 夹取后，单步就能算出超过 1 的感染率（' + v0 + '）—— D5/D8 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.stepOnce(0.9, 1, 5) <= 1, 'N1-反证: 真引擎上恒 ≤ 1 —— 破坏与真值的差异是真的');
}

// N2 让密度不起作用 —— D11 应当当场变红
const n2src = broken('const next = c + r * c * (1 - c) * (1 + d);',
  'const next = c + r * c * (1 - c);', 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  const d0 = nb.M.runRounds(0.05, 5, 0.35, 3);
  const s0 = nb.M.runRounds(0.05, 5, 0.35, 0);
  a(d0.value === s0.value, 'N2: 去掉密度项后，人多与人少传得一模一样（' + d0.value + ' = ' + s0.value + '）—— D11 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.runRounds(0.05, 5, 0.35, 3).value > nc.M.runRounds(0.05, 5, 0.35, 0).value,
    'N2-反证: 真引擎上人多传得更快 —— 破坏与真值的差异是真的');
}

// N3 让自持永不标记 —— D18/D19 应当当场变红
const n3src = broken('const isSelf = wasSelf || value >= satAt;', 'const isSelf = false;', 'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  nb.M.seed({ crowd: 'k', emotion: 'panic', intensity: 0.02, density: 2 });
  const r0 = nb.M.spread({ crowd: 'k' }, 8);
  a(r0.value > 0.5 && r0.selfSustaining === false,
    'N3: 感染率已过 ' + r0.selfSustainAt + '（' + r0.value + '）却仍报未自持 —— D18 当场变红，破坏有效');
  const nc = mk({});
  nc.M.seed({ crowd: 'k', emotion: 'panic', intensity: 0.02, density: 2 });
  a(nc.M.spread({ crowd: 'k' }, 8).selfSustaining === true, 'N3-反证: 真引擎上同样输入会自持 —— 破坏与真值的差异是真的');
}

// N4 让情绪名被改写 —— D14/D17 应当当场变红
const n4src = broken("const emotion = clean(s.emotion, 24);",
  "const emotion = clean(s.emotion, 24) ? 'panic' : '';", 'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  const s0 = nb.M.seed({ crowd: 'q', emotion: 'fear' });
  a(s0.emotion === 'panic', 'N4: 破坏后调用方说「fear」却记成「panic」—— D14 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.seed({ crowd: 'q', emotion: 'fear' }).emotion === 'fear', 'N4-反证: 真引擎原样保留 —— 破坏与真值的差异是真的');
}

// N5 让轮数取整失效（接受 1.5 轮）—— D29 应当当场变红
const n5src = broken("if (!isFinite(n) || n < 1 || Math.floor(n) !== n) {",
  "if (!isFinite(n) || n < 1) {", 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  nb.M.seed({ crowd: 'h', emotion: 'fear', intensity: 0.05, density: 1 });
  const r0 = nb.M.spread({ crowd: 'h' }, 1.5);
  a(r0.ok === true, 'N5: 破坏后 1.5 轮被接受并执行（' + r0.value + '）—— D29 当场变红，破坏有效');
  const nc = mk({});
  nc.M.seed({ crowd: 'h', emotion: 'fear', intensity: 0.05, density: 1 });
  a(nc.M.spread({ crowd: 'h' }, 1.5).reason === 'bad-rounds', 'N5-反证: 真引擎回 bad-rounds —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX08: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
