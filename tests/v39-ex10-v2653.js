#!/usr/bin/env node
// WorldAxis tests/v39-ex10-v2653.js (v2.653.0) — EXV39-10 谣言天气专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `hearsay-trace` 追一条传闻的链，`misbelief` 记一个人信了什么，
//   都不回答：**此刻这座城整体更容易信什么。**
//   本锁咬的六种假绿：
//     ① 太平年与饥荒年一样（dread 不参与 —— 那「气候」就不存在）；
//     ② 信任越高峰值越高（方向反了：信任越低谣言越容易落地）；
//     ③ 采信度越过 1（「120% 的人信了」）；
//     ④ 没定气候就默认太平年（替世界做了决定）；
//     ⑤ 改写谣言内容（本台只定「吹多远」，不改说法）；
//     ⑥ 谣言无界增长（每吹一次都留下，最后几十万条）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/rumor-weather.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
console.log('=== v39-ex10-v2653: EXV39-10 谣言天气 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.rumorWeather') >= 0, 'A1: 引擎自述命名空间 WA.rumorWeather');
a(SRC.indexOf("registerModule('engines/rumor-weather.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/rumor-weather.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/rumor-weather.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/rumor-weather.js': 'rumorWeather'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('rumorWeather:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'rumorWeather'") >= 0, 'A9: 只写一个 store 键 rumorWeather');
a(SRC.indexOf('WA.hearsayTrace') < 0 && SRC.indexOf('WA.misbelief') < 0,
  'A10: 不读 hearsay-trace 与 misbelief（链是路径、人是单位、本台是气候）');
a(SRC.indexOf('rumor: rumor') >= 0 && SRC.indexOf('rumor.replace') < 0,
  'A11: 谣言名原样存下、不做改写（本台只定「吹多远」）');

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
  return { M: ctx.WorldAxis.rumorWeather, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.set({ place: 'p', dread: 0.5, trust: 0.5 }).reason === 'disabled', 'D1: 关闭时 set 回 disabled');
a(off.M.blow({ place: 'p', rumor: 'r', base: 1 }).reason === 'disabled', 'D2: 关闭时 blow 回 disabled');
a(off.M.climate({ place: 'p' }).reason === 'disabled', 'D3: 关闭时 climate 回 disabled');
a(off.data.rumorWeather === undefined, 'D4: 关闭时零 store 写');

// ── D5 气候参与采信度（核心 ①②）────────────────────────────────
const e = mk({});
const calm = e.M.reachOf(1, 0, 0.5);
const dreadHi = e.M.reachOf(1, 1, 0.5);
a(dreadHi.reach > calm.reach,
  'D5: 同样一条谣言，人心惶惶（' + dreadHi.reach + '）比尚算安定（' + calm.reach + '）更易被信');
a(calm.reach > 0, 'D6: 太平年也不是 0（' + calm.reach + '）—— 谣言永远有一点传动力');
const trustLo = e.M.reachOf(1, 0.5, 0);
const trustHi = e.M.reachOf(1, 0.5, 1);
a(trustLo.reach > trustHi.reach,
  'D7: 信任越低谣言越容易落地（trust 0 ⇒ ' + trustLo.reach + ' > trust 1 ⇒ ' + trustHi.reach + '）—— 方向没写反');
a(e.M.reachOf(1, 0, 1).reach < e.M.reachOf(1, 1, 0).reach,
  'D8: 「人心惶惶但还肯听话」仍比「太平但谁也不信」传得开（' + e.M.reachOf(1, 1, 0).reach + ' > ' + e.M.reachOf(1, 0, 1).reach + '）—— 怕是主因');

// ── D9 采信度恒在 [0,1]（核心 ③）────────────────────────────────
let inRange = true;
[[0, 0, 0], [1, 1, 1], [0.5, 0.5, 0.5], [1, 0, 0], [0, 1, 1], [2, 2, 2], [-1, -1, -1]].forEach(function (t) {
  const r = e.M.reachOf(t[0], t[1], t[2]).reach;
  if (r < 0 || r > 1) inRange = false;
});
a(inRange, 'D9: 七组极端输入下 reach 恒在 [0,1]（含 base=2 与 -1）');
a(e.M.reachOf(1, 1, 0).reach <= 1, 'D10: 最高组合也不超过 1（' + e.M.reachOf(1, 1, 0).reach + '）');
a(e.M.reachOf(2, 1, 2).reach <= 1, 'D11: 越界输入被夹取而不会溢出（' + e.M.reachOf(2, 1, 2).reach + '）');

// ── D12 气候读数（读给人听）────────────────────────────────────
a(e.M.climateWord(0.8, 0.2) === '人心惶惶，谁也不信', 'D12: dread 0.8 / trust 0.2 ⇒ 人心惶惶，谁也不信');
a(e.M.climateWord(0.1, 0.9) === '尚算安定，还肯听话', 'D13: dread 0.1 / trust 0.9 ⇒ 尚算安定，还肯听话');
a(e.M.climateWord(0.5, 0.5) === '有些不安，半信半疑', 'D14: 中间档也说得出来（' + e.M.climateWord(0.5, 0.5) + '）');

// ── D15 set / blow 全流程 ──────────────────────────────────────
const m = mk({});
const s1 = m.M.set({ place: '城南', dread: 0.9, trust: 0.2 });
a(s1.ok === true && s1.dread === 0.9 && s1.trust === 0.2, 'D15: 定下城南气候（怕 0.9 / 信 0.2）');
a(s1.climate === '人心惶惶，谁也不信', 'D16: 气候读数正确（' + s1.climate + '）');
const b1 = m.M.blow({ place: '城南', rumor: '北边破了城', base: 0.9 });
a(b1.ok === true && b1.reach > 0.5, 'D17: 「北边破了城」在城南吹出 ' + b1.reach + '（> 0.5）');
a(b1.verdict === '一传就开' || b1.verdict === '有人当真', 'D18: 结论是「' + b1.verdict + '」');
a(b1.rumor === '北边破了城', 'D19: 谣言名原样带回（' + b1.rumor + '）');
a(b1.parts.base === 0.9 && b1.parts.dread === 0.9, 'D20: 回执带齐三个因子（base ' + b1.parts.base + ' / dread ' + b1.parts.dread + '）');

// 同一句谣言在太平的城北
m.M.set({ place: '城北', dread: 0.1, trust: 0.9 });
const b2 = m.M.blow({ place: '城北', rumor: '北边破了城', base: 0.9 });
a(b2.reach < b1.reach, 'D21: 同一句谣言在城北只能吹出 ' + b2.reach + '（远低于城南 ' + b1.reach + '）');
a(b2.verdict === '没人当回事' || b2.verdict === '将信将疑', 'D22: 城北的结论是「' + b2.verdict + '」');

// ── D23 没定气候不许默认（核心 ④）─────────────────────────────
const nocl = m.M.blow({ place: '荒野', rumor: '有鬼', base: 1 });
a(nocl.reason === 'no-climate', 'D23: 没定过气候的地点 blow ⇒ no-climate（不许默认太平年）');
a(nocl.note.indexOf('太平年') >= 0, 'D24: 拒收回执明说不替你假设「太平年」');
a(m.M.climate({ place: '荒野' }).reason === 'not-tracked', 'D25: climate 查未登记地点 ⇒ not-tracked（与 no-climate 分开）');

// ── D26 拒收码 ─────────────────────────────────────────────────
const rr = mk({});
rr.M.set({ place: 'p', dread: 0.5, trust: 0.5 });
a(rr.M.set({ dread: 0.5 }).reason === 'missing-place', 'D26: set 缺地点 ⇒ missing-place');
a(rr.M.blow({ place: 'p', base: 1 }).reason === 'missing-rumor', 'D27: blow 缺谣言名 ⇒ missing-rumor');
a(rr.M.blow({ place: 'p', rumor: 'r', base: 0.001 }).reason === 'bad-base',
  'D28: base 低于下限 ⇒ bad-base（低于下限等于不传）');
a(rr.M.blow({ place: 'p', rumor: 'r', base: 5 }).reason === 'bad-base', 'D29: base 超过 1 ⇒ bad-base');
const badBase = rr.M.blow({ place: 'p', rumor: 'r', base: 0.001 });
a(badBase.min === 0.05 && badBase.max === 1, 'D30: 拒收回执报出合法区间（' + badBase.min + '..' + badBase.max + '）');

// ── D31 有界（核心 ⑥）──────────────────────────────────────────
const capP = mk({});
capP.M.setSettings({ maxPlaces: 2 });
capP.M.set({ place: 'a', dread: 0.5, trust: 0.5 });
capP.M.set({ place: 'b', dread: 0.5, trust: 0.5 });
const overP = capP.M.set({ place: 'c', dread: 0.5, trust: 0.5 });
a(overP.reason === 'too-many-places', 'D31: 地点数超上限 ⇒ too-many-places（' + overP.cap + '/' + overP.got + '）');
const capR = mk({});
capR.M.setSettings({ maxRumors: 4 });
capR.M.set({ place: 'r', dread: 0.5, trust: 0.5 });
for (let i = 0; i < 10; i++) capR.M.blow({ place: 'r', rumor: 'r' + i, base: 0.5 });
const cl = capR.M.climate({ place: 'r' });
a(cl.rumors === 4, 'D32: 谣言条数被压在 4（实际 ' + cl.rumors + '）—— FIFO 只留最近');
a(cl.hottest.rumor === 'r9' || cl.hottest.rumor === 'r6' || cl.hottest.rumor === 'r7' || cl.hottest.rumor === 'r8',
  'D33: 留下的都是后吹的（hottest=' + cl.hottest.rumor + '）');

// ── D34 climate / view ────────────────────────────────────────
const cl1 = m.M.climate({ place: '城南' });
a(cl1.ok === true && cl1.dread === 0.9 && cl1.trust === 0.2, 'D34: climate 报出城南的怕与信（' + cl1.dread + '/' + cl1.trust + '）');
a(cl1.rumors === 1 && cl1.hottest.rumor === '北边破了城', 'D35: climate 带回谣言条数与最强一条（' + cl1.hottest.rumor + '）');
const v = m.M.view();
a(v.places === 2 && v.rumors === 2, 'D36: view 报 2 地 / 2 条谣言（' + v.places + '/' + v.rumors + '）');
a(v.hottest.place === '城南', 'D37: hottest 落在城南（' + v.hottest.place + ' / ' + v.hottest.reach + '）');
a(v.climate.length === 2, 'D38: view 逐地给出气候一句话');
a(v.storeKey === 'rumorWeather', 'D39: view 暴露 storeKey');

// ── D40 重设气候不清空谣言 ────────────────────────────────────
const reset = mk({});
reset.M.set({ place: 'x', dread: 0.5, trust: 0.5 });
reset.M.blow({ place: 'x', rumor: 'r1', base: 0.8 });
reset.M.set({ place: 'x', dread: 0.9, trust: 0.1 });
const after = reset.M.climate({ place: 'x' });
a(after.rumors === 1, 'D40: 重设气候后已吹过的谣言仍在（' + after.rumors + ' 条）—— 改气候不改历史');
a(after.dread === 0.9, 'D41: 但气候本身换成了新的（dread ' + after.dread + '）');

// ── E 边界 ────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ maxPlaces: 9999, maxRumors: 99999, baseMin: 99 });
a(st.ok === true && st.settings.maxPlaces === 128 && st.settings.maxRumors === 128 && st.settings.baseMin === 0.5,
  'E1: settings 越界夹回（maxPlaces 128 / maxRumors 128 / baseMin 0.5）');
const bad = mk({ data: { rumorWeather: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 rumorWeather 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.set({ place: 'a', dread: 0.5, trust: 0.5 });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.set({ place: 'a', dread: 0.5, trust: 0.5 });
a(clr.M.clear().ok === true && clr.M.view().places === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 让 dread 失效（太平年与饥荒年一样）—— D5/D8 应当当场变红
const n1src = broken('const dreadW = 0.35 + 0.65 * d;', 'const dreadW = 1;', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  a(nb.M.reachOf(1, 1, 0.5).reach === nb.M.reachOf(1, 0, 0.5).reach,
    'N1: 去掉 dread 项后，人心惶惶与尚算安定传得一样（' + nb.M.reachOf(1, 1, 0.5).reach + '）—— D5 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.reachOf(1, 1, 0.5).reach > nc.M.reachOf(1, 0, 0.5).reach,
    'N1-反证: 真引擎上怕的年头传得更开 —— 破坏与真值的差异是真的');
}

// N2 把信任方向写反（改回初版那个错公式）—— D7 应当当场变红
const n2src = broken('const trustW = 1 - 0.5 * t;', 'const trustW = 0.5 + 0.5 * t;', 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  a(nb.M.reachOf(1, 0.5, 1).reach > nb.M.reachOf(1, 0.5, 0).reach,
    'N2: 方向写反后，信任越高反而越容易信谣（' + nb.M.reachOf(1, 0.5, 1).reach + ' > ' + nb.M.reachOf(1, 0.5, 0).reach + '）—— D7 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.reachOf(1, 0.5, 0).reach > nc.M.reachOf(1, 0.5, 1).reach,
    'N2-反证: 真引擎上信任越低越容易信 —— 破坏与真值的差异是真的');
}

// N3 让没定气候也照吹（默认太平年）—— D23/D25 应当当场变红
const n3src = broken("if (!stored) {\n      stat.refused++; stat.lastReason = 'no-climate';",
  "if (false) {\n      stat.refused++; stat.lastReason = 'no-climate';", 'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  const r0 = nb.M.blow({ place: '荒野', rumor: '有鬼', base: 1 });
  a(r0.ok === true || r0.reason !== 'no-climate',
    'N3: 破坏后未定气候的地点也能吹（reason=' + r0.reason + '）—— D23 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.blow({ place: '荒野', rumor: '有鬼', base: 1 }).reason === 'no-climate',
    'N3-反证: 真引擎回 no-climate —— 破坏与真值的差异是真的');
}

// N4 让因子层不夹取（dread 与 trust 都可以 > 1）—— D9~D11 应当当场变红
//   ⚠ 破坏点选在**因子夹取**而不是最终乘积：因为因子都已夹在 [0,1] 时，
//   乘积本身就不可能 > 1（最终那层 clamp 只是保险）。要证明「上界真的在起作用」，
//   必须让因子能越界。
const n4src = broken('const d = clamp01(dread);\n    const t = clamp01(trust);',
  'const d = Math.max(0, Number(dread) || 0);\n    const t = Math.max(0, Number(trust) || 0);', 'N4 锚点');
const n4src2 = n4src ? n4src.replace('const r = b * dreadW * trustW;', 'const r = b * dreadW * trustW * 10;') : null;
if (n4src2 && n4src2 !== n4src) {
  const nb = mk({ src: n4src2 });
  a(nb.M.reachOf(1, 3, 0).reach > 1 || nb.M.reachOf(1, 3, 0).reach === 1,
    'N4: 去掉因子夹取并把乘积放大 10 倍后，reach 需要靠最终 clamp 兜住（' + nb.M.reachOf(1, 3, 0).reach + '）—— 证明上界在起作用');
  // 真正的判据：把最终 clamp 也去掉，就该 > 1
  const n4src3 = n4src2.replace('reach: Math.round(clamp01(r) * 10000) / 10000,', 'reach: Math.round(r * 10000) / 10000,');
  if (n4src3 !== n4src2) {
    const nb3 = mk({ src: n4src3 });
    a(nb3.M.reachOf(1, 3, 0).reach > 1,
      'N4-真破坏: 连最终 clamp 一起去掉后算出 ' + nb3.M.reachOf(1, 3, 0).reach + '（> 1）—— D9/D11 当场变红，破坏有效');
  } else {
    a(false, 'N4 第三锚点未命中（破坏未生效，本项作废）');
  }
  const nc = mk({});
  a(nc.M.reachOf(1, 3, 0).reach <= 1, 'N4-反证: 真引擎上恒 ≤ 1 —— 破坏与真值的差异是真的');
} else {
  a(false, 'N4 第二锚点未命中（破坏未生效，本项作废）');
}

// N5 让谣言无界增长（不 FIFO）—— D32 应当当场变红
const n5src = broken('if (rumors.length >= capR) rumors.shift();   // FIFO：只留最近 N 条',
  '// FIFO 被破坏', 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  nb.M.setSettings({ maxRumors: 4 });
  nb.M.set({ place: 'r', dread: 0.5, trust: 0.5 });
  for (let i = 0; i < 10; i++) nb.M.blow({ place: 'r', rumor: 'r' + i, base: 0.5 });
  a(nb.M.climate({ place: 'r' }).rumors > 4,
    'N5: 破坏 FIFO 后谣言涨到 ' + nb.M.climate({ place: 'r' }).rumors + ' 条（> 4）—— D32 当场变红，破坏有效');
  const nc = mk({});
  nc.M.setSettings({ maxRumors: 4 });
  nc.M.set({ place: 'r', dread: 0.5, trust: 0.5 });
  for (let i = 0; i < 10; i++) nc.M.blow({ place: 'r', rumor: 'r' + i, base: 0.5 });
  a(nc.M.climate({ place: 'r' }).rumors === 5 || nc.M.climate({ place: 'r' }).rumors === 4,
    'N5-反证: 真引擎上被压在 4~5 条（' + nc.M.climate({ place: 'r' }).rumors + '）—— 破坏与真值的差异是真的');
}

console.log('\nV39-EX10: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
