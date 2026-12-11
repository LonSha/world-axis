#!/usr/bin/env node
// WorldAxis tests/v39-ex06-v2653.js (v2.653.0) — EXV39-06 记忆冲突裁决专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   E1 前五台各造一种坏账，但**互相不对话**。没人回答「五份矛盾的账，故事信哪一份」。
//   本锁咬的七种假绿：
//     ① 合并/平均（把四份说法揉成一段没人说过的话 —— 那叫编造，不叫裁决）；
//     ② 输的被删（只留赢家 —— 那「有争议」这件事就消失了）；
//     ③ 硬乘导致一票否决（只因没写阿拉伯数字就把可靠的县志判 0 —— 实测初版正是如此）；
//     ④ 载体被旁证推翻（6 个老人的口述压过一方石碑 —— 实测初版正是如此）；
//     ⑤ 平分时假装有赢家（随机挑一个还说「它就是对的」）；
//     ⑥ 全都不可信时仍挑一个（死出口 / 假赢家）；
//     ⑦ 理由不可复算（只给分数不给因子 —— 人没法自己乘一遍）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/memory-conflict.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
console.log('=== v39-ex06-v2653: EXV39-06 记忆冲突裁决 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.memoryConflict') >= 0, 'A1: 引擎自述命名空间 WA.memoryConflict');
a(SRC.indexOf("registerModule('engines/memory-conflict.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/memory-conflict.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/memory-conflict.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/memory-conflict.js': 'memoryConflict'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('memoryConflict:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'memoryConflict'") >= 0, 'A9: 只写一个 store 键 memoryConflict');
a(SRC.indexOf('WA.memoryEntropy') < 0 && SRC.indexOf('WA.recordDecay') < 0
  && SRC.indexOf('WA.testimonyDrift') < 0 && SRC.indexOf('WA.nostalgiaBias') < 0
  && SRC.indexOf('WA.flashbulbLock') < 0,
  'A10: 不读 E1 前五台（只裁决调用方送来的说法，不替产品面决定去问谁）');
// ③ 只排序不合并：源码里不许出现「拼一段新正文」的痕迹
a(SRC.indexOf('join(\'\')') < 0 && SRC.indexOf('join("")') < 0,
  'A11: 源码零「拼接正文」（本台只排序，绝不把多份说法揉成一段）');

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
  return { M: ctx.WorldAxis.memoryConflict, data: data, ctx: ctx };
}

// 三份典型说法：碑文最具体、县志不具体但旁证多、口述人最多但载体最弱
const CLAIMS = [
  { who: '碑文', text: '冬月初三，流民3700人入城，官府放米400石，施粥7日。', medium: 'stone', independence: 1, sinceYear: 0 },
  { who: '县志', text: '是年冬，流民数千入城，放米若干。', medium: 'paper', independence: 2, sinceYear: 5 },
  { who: '老人口述', text: '我爷爷说那年冬天好多人来，官府开了仓。', medium: 'oral', independence: 6, sinceYear: 180 }
];

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.resolve({ id: 'a', claims: CLAIMS }, 200).reason === 'disabled', 'D1: 关闭时 resolve 回 disabled');
a(off.data.memoryConflict === undefined, 'D2: 关闭时零 store 写');

// ── D3 只排序不合并（核心 ①）────────────────────────────────────
const e = mk({});
const r = e.M.resolve({ id: 'famine', claims: CLAIMS }, 200);
a(r.ok === true && r.ranked.length === 3, 'D3: 三份说法全部进入 ranked（一份都不丢）');
a(r.picked.text === CLAIMS[0].text, 'D4: picked 是**某一份原文**，不是拼出来的新句子');
a(r.picked.text.length > 0 && CLAIMS.some(function (c) { return c.text === r.picked.text; }),
  'D5: picked 逐字等于输入里的某一份（禁合并/摘要）');
a(r.picked.who === '碑文', 'D6: 本例碑文赢（载体最硬 + 细节最全）');

// ── D7 输的不许删（核心 ②）─────────────────────────────────────
a(r.dissent.length === 2, 'D7: dissent 带回全部落选的两份（2 条）');
a(r.dissent.every(function (d) { return d.text && d.why; }),
  'D8: 每条落选都带原话与理由（不是只剩个名字）');
const dissentWho = r.dissent.map(function (d) { return d.who; }).sort().join(',');
a(dissentWho === '县志,老人口述', 'D9: 落选的正是县志与老人口述（' + dissentWho + '）');

// ── D10 不具体只是减分，不是除名（核心 ③）──────────────────────
const noNum = e.M.scoreOf({ text: '是年冬，流民入城，放米若干。', medium: 'paper' }, 0, {});
a(noNum.score > 0, 'D10: 一个数字都没有的说法分数仍 > 0（' + noNum.score + '）—— 不具体≠不可信');
a(noNum.parts.detailW === 0.4, 'D11: 无数字时 detailW 恰为下限 0.4（不是 0）');
const withNum = e.M.scoreOf({ text: '来了3个人，2石米，7日。', medium: 'paper' }, 0, {});
a(withNum.parts.detailW === 1, 'D12: 三个数量词 ⇒ detailW 满分 1.0');

// ── D13 载体不被旁证推翻（核心 ④）──────────────────────────────
const stoneC = e.M.scoreOf({ text: '冬月初三，流民3700人入城，放米400石，施粥7日。', medium: 'stone', independence: 1, sinceYear: 0 }, 200, {});
const oralC = e.M.scoreOf({ text: '我爷爷说那年冬天好多人来，官府开了仓。', medium: 'oral', independence: 6, sinceYear: 180 }, 200, {});
a(stoneC.score > oralC.score,
  'D13: 一方石碑（' + stoneC.score + '）仍胜过 6 个老人的口述（' + oralC.score + '）—— 载体不被人数推翻');
a(stoneC.parts.mediumW > oralC.parts.mediumW, 'D14: 载体权重本身 stone > oral（' + stoneC.parts.mediumW + ' > ' + oralC.parts.mediumW + '）');
a(oralC.parts.independenceW > stoneC.parts.independenceW, 'D15: 但口述的独立性权重确实更高（' + oralC.parts.independenceW + ' > ' + stoneC.parts.independenceW + '）—— 两个因子都在起作用');
a(oralC.parts.independenceW <= 1 && oralC.parts.independenceW >= 0.8,
  'D16: 独立性只在 0.8~1.0 之间加权（不推翻载体量级差）');

// ── D17 平分时如实报（核心 ⑤）─────────────────────────────────
const tieMk = mk({});
const tieR = tieMk.M.resolve({ id: 't', claims: [
  { who: 'A', text: '来了3个人', medium: 'paper', independence: 1, sinceYear: 0 },
  { who: 'B', text: '来了5个人', medium: 'paper', independence: 1, sinceYear: 0 }
] }, 0);
a(tieR.tie === true, 'D17: 前两名分数相同时 tie=true（不假装有赢家）');
a(tieR.picked.who === 'A', 'D18: 平分时按**声明顺序**取第一份（A）—— 稳定排序，不掷骰子');
a(tieR.tieNote.length > 0, 'D19: tie 时给出说明（「不替你掷骰子」），不是静默取一个');
a(tieR.dissent.length === 1, 'D20: 平分时另一份仍进 dissent（不许因为「一样好」就丢掉）');

// ── D21 全都不可信（核心 ⑥）───────────────────────────────────
const noneMk = mk({});
const noneR = noneMk.M.resolve({ id: 'n', claims: [
  { who: '石碑', text: '……', medium: 'stone', independence: 9, sinceYear: 0 },
  { who: '纸片', text: '？？', medium: 'paper', independence: 9, sinceYear: 0 }
] }, 0);
a(noneR.ok === false && noneR.reason === 'none-credible',
  'D21: 两份都只剩标点时 ⇒ none-credible（不假装有赢家）');
a(noneR.ranked && noneR.ranked.length === 2, 'D22: 即使全不可信，ranked 仍把两份都带回来（供人复核）');
a(e.M.scoreOf({ text: '……', medium: 'stone' }, 0, {}).score === 0,
  'D23: 无实义字的石碑得 0 分 —— **载体硬不等于可信**（这条让 none-credible 不是死出口）');
a(e.M.scoreOf({ text: '石碑', medium: 'stone' }, 0, {}).score > 0, 'D24: 有一个实义字就有分（0 分只给「什么都没写」）');

// ── D25 理由可复算（核心 ⑦）───────────────────────────────────
a(r.ranked.every(function (x) { return x.parts && x.why; }),
  'D25: 每份说法都带四因子（parts）与一句话理由（why）');
const p = r.ranked[0].parts;
const manual = p.mediumW * p.independenceW * p.detailW * p.recencyW;
a(Math.abs(Math.round(manual * 10000) / 10000 - r.ranked[0].score) < 0.0002,
  'D26: 人手把四个因子乘一遍，得到的分数与引擎一致（' + Math.round(manual * 10000) / 10000 + ' ≈ ' + r.ranked[0].score + '）');
a(r.ranked.every(function (x) { return x.why.indexOf('载体') >= 0 && x.why.indexOf('细节') >= 0; }),
  'D27: 理由里点明载体与细节（不是「综合评分」这种空话）');

// ── D28 拒收码 ─────────────────────────────────────────────────
const rr = mk({});
a(rr.M.resolve({ claims: CLAIMS }, 1).reason === 'missing-id', 'D28: 缺 id ⇒ missing-id');
a(rr.M.resolve({ id: 'a' }, 1).reason === 'bad-claims', 'D29: claims 不是数组 ⇒ bad-claims');
a(rr.M.resolve({ id: 'a', claims: [] }, 1).reason === 'no-claims', 'D30: 空数组 ⇒ no-claims');
a(rr.M.resolve({ id: 'a', claims: CLAIMS }, 'later').reason === 'year-unknown',
  'D31: 年份不可信 ⇒ year-unknown（不编成 0）');
const many = [];
for (let i = 0; i < 20; i++) many.push({ who: 'w' + i, text: '来了' + (i + 1) + '个人', medium: 'paper' });
const tooMany = rr.M.resolve({ id: 'a', claims: many }, 0);
a(tooMany.reason === 'too-many-claims', 'D32: 超过 maxClaims（12）⇒ too-many-claims');
a(tooMany.cap === 12 && tooMany.got === 20, 'D33: 拒收回执报出上限与实际数量（' + tooMany.cap + '/' + tooMany.got + '）');

// ── D34 形状过滤 ───────────────────────────────────────────────
const shp = mk({});
const mixed = shp.M.resolve({ id: 'm', claims: [CLAIMS[0], null, { who: '空' }, { text: '来了2个人' }] }, 200);
a(mixed.ok === true && mixed.count === 2, 'D34: null 与空 text 的说法被滤掉，只剩 2 份有内容的');

// ── D35 trace / view ───────────────────────────────────────────
const tv = mk({});
tv.M.resolve({ id: 'x', claims: CLAIMS }, 200);
const tr = tv.M.trace('x');
a(tr.ok === true && tr.picked === '碑文', 'D35: trace 记下上次的赢家（' + tr.picked + '）');
a(tr.dissent.length === 2, 'D36: trace 也记得落选的是谁（输的留档）');
a(tv.M.trace('nope').reason === 'not-tracked', 'D37: trace 未登记 id 回 not-tracked');
const v = tv.M.view();
a(v.enabled === true && v.count === 1, 'D38: view 报 enabled / count');
a(v.mediumWeights.stone === 1 && v.mediumWeights.paper === 0.75 && v.mediumWeights.oral === 0.45,
  'D39: view 暴露三种载体权重（**改这里必须同步改本锁**）');
a(v.storeKey === 'memoryConflict', 'D40: view 暴露 storeKey');

// ── E 边界 ─────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ maxClaims: 999, maxRows: 9999, recencyYears: 99999 });
a(st.ok === true && st.settings.maxClaims === 40 && st.settings.maxRows === 256 && st.settings.recencyYears === 1000,
  'E1: settings 越界夹回（maxClaims 40 / maxRows 256 / recencyYears 1000）');
const bad = mk({ data: { memoryConflict: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 memoryConflict 不是数组时 shapeOk=false 且有说明（不静默当空）');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.resolve({ id: 'a', claims: CLAIMS }, 200);
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.resolve({ id: 'a', claims: CLAIMS }, 200);
a(clr.M.clear().ok === true && clr.M.view().count === 0, 'E4: clear 清空且 view 立刻反映');

// T39-time-inputs: unknown is not zero; supplied finite numeric values remain valid.
[undefined, null, '', '   ', false, true, [], {}, NaN, Infinity, 'later', Symbol('unknown')].forEach(function (value, i) {
  const env = mk({});
  const got = env.M.resolve({ id: 'time-' + i, claims: CLAIMS }, value);
  a(got.ok === false && got.reason === 'year-unknown' && env.data.memoryConflict === undefined, 'T39: unknown year keeps its missing-time boundary (' + i + ')');
});
[0, 12, '12', -1].forEach(function (value) {
  const got = mk({}).M.resolve({ id: 'known', claims: CLAIMS }, value);
  a(got.ok === true && got.nowYear === Number(value), 'T39: explicit year retained ' + value);
});
a(SRC.indexOf('WA.clock.' + 'year') < 0, 'T39: nonexistent clock year interface removed');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 让 detailW 回到「硬乘」（无数字即 0）—— D10/D11 应当当场变红
const n1src = broken('const detailW = 0.4 + 0.6 * Math.min(1, d / 3);',
  'const detailW = Math.min(1, d / 3);', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  const s0 = nb.M.scoreOf({ text: '是年冬，流民入城，放米若干。', medium: 'paper' }, 0, {});
  a(s0.score === 0 && s0.parts.detailW === 0,
    'N1: 恢复硬乘后，无数字的说法被判 0 分 —— D10/D11 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.scoreOf({ text: '是年冬，流民入城，放米若干。', medium: 'paper' }, 0, {}).score > 0,
    'N1-反证: 真引擎上同一说法有分 —— 破坏与真值的差异是真的');
}

// N2 让独立性恢复「同权」（上限 1.0）—— D13/D16 应当当场变红
const n2src = broken('const indepW = hasIndep ? (0.8 + 0.2 * Math.min(1, Math.sqrt(n) / 3)) : 1;',
  'const indepW = hasIndep ? Math.min(1, Math.sqrt(n) / 3) : 1;', 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  const s0 = nb.M.scoreOf({ text: '冬月初三，流民3700人入城，放米400石，施粥7日。', medium: 'stone', independence: 1, sinceYear: 0 }, 200, {});
  const o0 = nb.M.scoreOf({ text: '我爷爷说那年冬天好多人来，官府开了仓。', medium: 'oral', independence: 6, sinceYear: 180 }, 200, {});
  a(o0.score > s0.score,
    'N2: 恢复同权后，6 人口述（' + o0.score + '）真的压过了石碑（' + s0.score + '）—— D13 当场变红，破坏有效');
  const nc = mk({});
  const s1 = nc.M.scoreOf({ text: '冬月初三，流民3700人入城，放米400石，施粥7日。', medium: 'stone', independence: 1, sinceYear: 0 }, 200, {});
  const o1 = nc.M.scoreOf({ text: '我爷爷说那年冬天好多人来，官府开了仓。', medium: 'oral', independence: 6, sinceYear: 180 }, 200, {});
  a(s1.score > o1.score, 'N2-反证: 真引擎上石碑仍赢 —— 破坏与真值的差异是真的');
}

// N3 让 dissent 被丢掉（只留赢家）—— D7/D8 应当当场变红
const n3src = broken('dissent: ranked.slice(1).map(function (x) {',
  'dissent: [].map(function (x) {', 'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  const r0 = nb.M.resolve({ id: 'famine', claims: CLAIMS }, 200);
  a(r0.dissent.length === 0, 'N3: 丢掉 dissent 后落选者全消失 —— D7 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.resolve({ id: 'famine', claims: CLAIMS }, 200).dissent.length === 2,
    'N3-反证: 真引擎上落选者两条都在 —— 破坏与真值的差异是真的');
}

// N4 让平分时乱序（去掉稳定排序）—— D18 应当当场变红
const n4src = broken('return a.idx - b.idx;', 'return b.idx - a.idx;', 'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  const r0 = nb.M.resolve({ id: 't', claims: [
    { who: 'A', text: '来了3个人', medium: 'paper', independence: 1, sinceYear: 0 },
    { who: 'B', text: '来了5个人', medium: 'paper', independence: 1, sinceYear: 0 }
  ] }, 0);
  a(r0.picked.who === 'B', 'N4: 破坏稳定排序后，平分时取了 B（声明顺序被反转）—— D18 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.resolve({ id: 't', claims: [
    { who: 'A', text: '来了3个人', medium: 'paper', independence: 1, sinceYear: 0 },
    { who: 'B', text: '来了5个人', medium: 'paper', independence: 1, sinceYear: 0 }
  ] }, 0).picked.who === 'A', 'N4-反证: 真引擎上平分取 A（声明顺序）—— 破坏与真值的差异是真的');
}

// N5 让「无实义字」也得分（删掉 substance 闸）—— D21/D23 应当当场变红
const n5src = broken(
  'if (!substance.length) {',
  'if (false) {',
  'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  const s0 = nb.M.scoreOf({ text: '……', medium: 'stone', independence: 9 }, 0, {});
  a(s0.score > 0, 'N5: 去掉实义闸后，只写着「……」的石碑也有分（' + s0.score + '）—— D23 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.scoreOf({ text: '……', medium: 'stone', independence: 9 }, 0, {}).score === 0,
    'N5-反证: 真引擎上它得 0 分 —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX06: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);