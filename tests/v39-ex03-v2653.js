#!/usr/bin/env node
// WorldAxis tests/v39-ex03-v2653.js (v2.653.0) — EXV39-03 怀旧偏置专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `memory-entropy` 管变淡、`testimony-drift` 管说走样，两者都**不分好坏**。
//   于是缺一件事：**同一份账，被情绪反复描过之后，方向由当时的情绪定**。
//   本锁咬的五种假绿：
//     ① 只会变好（把「偏置」退化成「一律升格」—— 中性对照组必须一动不动）；
//     ② 没有方向（同一句原话，valence 翻号后结果不变，说明根本没读 valence）；
//     ③ 动到事实（数字串被改掉 —— 记忆可以变味，不能改数）；
//     ④ 越描越狠没有上限（「无限变好」是妄想，不是怀旧）；
//     ⑤ 名义档数与实际施加档数不一致（算到第 3 档，文本一个字没变）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/nostalgia-bias.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
console.log('=== v39-ex03-v2653: EXV39-03 怀旧偏置 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.nostalgiaBias') >= 0, 'A1: 引擎自述命名空间 WA.nostalgiaBias');
a(SRC.indexOf("registerModule('engines/nostalgia-bias.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/nostalgia-bias.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/nostalgia-bias.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/nostalgia-bias.js': 'nostalgiaBias'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(SRC.indexOf('enabled: false') >= 0, 'A7: 默认关闭');
a(SRC.indexOf('WA.memoryEntropy') < 0 && SRC.indexOf('WA.testimonyDrift') < 0,
  'A8: 不调用 01 / 02（三者各自独立，互不写对方容器）');
a(SRC.indexOf("STORE_KEY = 'nostalgiaBias'") >= 0, 'A9: 只写一个 store 键 nostalgiaBias');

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
  return { M: ctx.WorldAxis.nostalgiaBias, data: data, ctx: ctx };
}
const P = '那年在南城住了三个月，日子还不错，人也挺热闹。';
const N = '那天被关在柴房两个时辰，有点难过，也很冷。';

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.recall({ id: 'a', text: P, valence: 1, intensity: 0.5 }, 3).reason === 'disabled',
  'D1: 关闭时 recall 回 disabled，不动任何字');
a(off.data.nostalgiaBias === undefined, 'D2: 关闭时零 store 写');

// ── D3 三档手法逐档可测 ─────────────────────────────────────────
const e = mk({});
a(e.M.upgradeWord('日子还不错', 1).indexOf('很好') >= 0, 'D3: ① 玫瑰色把「还不错」升格成「很好」');
a(e.M.upgradeWord('有点难过', -1).indexOf('很难过') >= 0, 'D4: ① 伤疤化把「有点难过」升格成「很难过」');
a(e.M.dropSoften('还算顺利').indexOf('还算') < 0, 'D5: ② 删对冲词「还算」');
a(e.M.appendRemark('那天晴。', 1).indexOf('——现在想起来') >= 0, 'D6: ③ 玫瑰色补同极性追忆语');
a(e.M.appendRemark('那天晴。', -1).indexOf('——到现在想起来') >= 0, 'D7: ③ 伤疤化补同极性追忆语');
a(e.M.appendRemark(e.M.appendRemark('那天晴。', 1), 1) === e.M.appendRemark('那天晴。', 1),
  'D8: ③ 追忆语只补一次（不重复叠同一句）');
a(e.M.upgradeWord('已经很好了', 1).indexOf('很很好') < 0, 'D9: ① 已带程度词不叠（禁「很很好」这类病句）');
a(e.M.upgradeWord('很好', 1) === '很好', 'D10: ① 已是强词不再升（幂等）');

// ── D11 方向由 valence 定（核心 ①）──────────────────────────────
const up = mk({});
const dn = mk({});
const rUp = up.M.recall({ id: 'x', text: P, valence: 1, intensity: 0.6 }, 6);
const rDn = dn.M.recall({ id: 'x', text: P, valence: -1, intensity: 0.6 }, 6);
a(rUp.text !== rDn.text, 'D11: 同一句原话，valence 翻号后结果不同（说明真的读了方向）');
a(rUp.text.indexOf('——现在想起来') >= 0, 'D12: valence=+1 ⇒ 玫瑰色追忆语');
a(rDn.text.indexOf('——到现在想起来') >= 0, 'D13: valence=-1 ⇒ 伤疤化追忆语');

// ── D14 中性是对照组（核心 ②）──────────────────────────────────
const neutral = mk({});
let neutralClean = true;
let neutralFirstDiff = null;
[1, 2, 3, 4, 6, 9, 12].forEach(function (k) {
  const r = neutral.M.recall({ id: 'z', text: P, valence: 0, intensity: 1 }, k);
  if (r.text !== P) neutralClean = false;
  if (neutralFirstDiff === null && r.diff > 0) neutralFirstDiff = k;
});
a(neutralClean, 'D14: valence=0 时 7 个次数下原话一字不动（中性是对照组）');
a(neutralFirstDiff === null, 'D15: valence=0 的 diff 恒为 0（偏置量为零）');
a(neutral.M.view().neutral === 1 && neutral.M.view().rose === 0 && neutral.M.view().scar === 0,
  'D16: view 把中性事件单独计为 neutral，不计入 rose/scar');

// ── D17 单调累积 ────────────────────────────────────────────────
const mono = mk({});
const seq = [1, 2, 3, 4, 5, 6, 7, 8].map(function (k) {
  return mono.M.recall({ id: 'm', text: P, valence: 1, intensity: 0.6 }, k).diff;
});
let monoOk = true;
for (let i = 1; i < seq.length; i++) if (seq[i] < seq[i - 1]) monoOk = false;
a(monoOk, 'D17: 次数递增时 diff 单调不减（' + seq.join('→') + '）');
a(seq[seq.length - 1] > 0, 'D18: 最终确实漂了（diff ' + seq[seq.length - 1] + ' > 0）');

// ── D19 原话永存 ────────────────────────────────────────────────
const keep = mk({});
keep.M.recall({ id: 'k', text: P, valence: 1, intensity: 0.6 }, 1);
const kLast = keep.M.recall({ id: 'k', text: '这是完全不同的另一句话', valence: 1, intensity: 0.6 }, 9);
a(kLast.origin === P, 'D19: 第 9 次换一句新 text 进来，origin 仍是第一次的原话（永存）');

// ── D20 事实不许动（核心 ③）────────────────────────────────────
const fact = mk({});
const FP = '那天来了37个人，收了125两银子，闹了4个时辰。';
let factOk = true, factNote = '';
[1, 2, 3, 4, 6, 9].forEach(function (k) {
  const r = fact.M.recall({ id: 'f', text: FP, valence: 1, intensity: 1 }, k);
  const before = fact.M.numbersOf(FP).join(',');
  const after = fact.M.numbersOf(r.text).join(',');
  if (before !== after) { factOk = false; factNote = '第 ' + k + ' 次：' + before + ' → ' + after; }
});
a(factOk, 'D20: 六次重描后全部数字串一个不少、一个不改' + (factOk ? '' : '（' + factNote + '）'));

// ── D21 有上限（核心 ④）────────────────────────────────────────
const capped = mk({});
const c3 = capped.M.recall({ id: 'c', text: P, valence: 1, intensity: 1 }, 3);
const c30 = capped.M.recall({ id: 'c', text: P, valence: 1, intensity: 1 }, 30);
a(c30.rounds <= c30.cap, 'D21: 次数 30 时名义档数被 biasCap 夹住（' + c30.rounds + ' ≤ ' + c30.cap + '）');
a(c30.text === c3.text, 'D22: 第 30 次与第 3 次文本相同 —— 到顶就不再加强');
a(c30.capped === true, 'D23: 超顶时 capped=true（如实报「已到上限」，不假装还在加深）');

// ── D24 名义档数 vs 实际档数（核心 ⑤）──────────────────────────
const stall = mk({});
const s6 = stall.M.recall({ id: 's', text: P, valence: 1, intensity: 0.6 }, 9);
a(s6.appliedRounds <= s6.rounds, 'D24: appliedRounds 不超过 rounds（实际施加 ≤ 名义）');
a(s6.rounds === s6.appliedRounds || s6.stalled === true,
  'D25: 名义档数没走满时 stalled=true（如实报「无料可改」，不假装进阶）');

// ── D26 方向第一次定死，翻号不拉回（边界 ④）────────────────────
const flip = mk({});
const f1 = flip.M.recall({ id: 'v', text: P, valence: 1, intensity: 0.6 }, 6);
const f2 = flip.M.recall({ id: 'v', text: P, valence: -1, intensity: 0.6 }, 6);
a(f2.valence === 1, 'D26: 第一次登记 valence=+1 后，翻号不再改方向（' + f2.valence + '）');
a(f2.flipped === true, 'D27: 翻号如实记为 flipped=true（记账，不改已描过的）');
a(f2.text.indexOf('——现在想起来') >= 0, 'D28: 已描成玫瑰色的不会被翻号拉回成伤疤化');
a(f2.diff >= f1.diff, 'D29: 翻号那一次 diff 不回退（' + f2.diff + ' ≥ ' + f1.diff + '）');

// ── D42 报低次数时文本不收回（边界 ⑤ 的「单向」面）──────────────
const backMk = mk({});
const bHigh = backMk.M.recall({ id: 'b', text: P, valence: 1, intensity: 0.6 }, 9);
const bLow = backMk.M.recall({ id: 'b', text: P, valence: 1, intensity: 0.6 }, 1);
a(bLow.text === bHigh.text, 'D42: 已描到第 9 次后再报「第 1 次」，文本仍是第 9 次那版（不收回）');
a(bLow.diff === bHigh.diff, 'D43: 同时 diff 也不回退（' + bLow.diff + ' = ' + bHigh.diff + '）');

// ── D30 强度越大描得越狠 ───────────────────────────────────────
const lowI = mk({});
const highI = mk({});
const rLow = lowI.M.recall({ id: 'i', text: P, valence: 1, intensity: 0.1 }, 4);
const rHigh = highI.M.recall({ id: 'i', text: P, valence: 1, intensity: 0.9 }, 4);
a(rHigh.rounds >= rLow.rounds, 'D30: 强度高的同样 4 次，档数不少于强度低的（' + rHigh.rounds + ' ≥ ' + rLow.rounds + '）');

// ── D31 trace / view ───────────────────────────────────────────
const tv = mk({});
tv.M.recall({ id: 't', text: P, valence: 1, intensity: 0.6 }, 1);
tv.M.recall({ id: 't', text: P, valence: 1, intensity: 0.6 }, 9);
const tr = tv.M.trace('t');
a(tr.ok === true && tr.history.length >= 2, 'D31: trace 记下每一版（' + tr.history.length + ' 条）');
a(tr.firstBiasAt === 9 || tr.firstBiasAt === 1, 'D32: firstBiasAt 指明「第几次开始变」（' + tr.firstBiasAt + '）');
a(tr.origin === P, 'D33: trace 能回看原话');
a(tv.M.trace('nope').reason === 'not-tracked', 'D34: trace 未登记 id 回 not-tracked');
const v = tv.M.view();
a(v.enabled === true && v.count === 1 && v.rose === 1, 'D35: view 报 enabled / count / rose');
a(v.storeKey === 'nostalgiaBias', 'D36: view 暴露 storeKey');
a(v.tricks.length === 3, 'D37: view 暴露三档手法表');

// ── D38 三种拒收 ───────────────────────────────────────────────
const rr = mk({});
a(rr.M.recall({ text: P }, 2).reason === 'missing-id', 'D38: 缺 id → missing-id');
a(rr.M.recall({ id: 'a' }, 2).reason === 'missing-text', 'D39: 缺 text → missing-text');
a(rr.M.recall({ id: 'a', text: P }, 1.5).reason === 'bad-times', 'D40: 次数 1.5 → bad-times（次数必须是正整数）');
a(rr.M.recall({ id: 'a', text: P }, 0).reason === 'bad-times', 'D41: 次数 0 → bad-times（从 1 起）');

// ── E 边界 ─────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ maxRows: 9999, baseStep: 99, intensityWeight: 0, biasCap: 99 });
a(st.ok === true && st.settings.maxRows === 256 && st.settings.baseStep === 2
  && st.settings.intensityWeight === 1 && st.settings.biasCap === 5,
  'E1: settings 越界夹回（maxRows 256 / baseStep 2 / intensityWeight 1 / biasCap 5）');
const bad = mk({ data: { nostalgiaBias: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 nostalgiaBias 不是数组时 shapeOk=false 且有说明（不静默当空）');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.recall({ id: 'a', text: P, valence: 1, intensity: 0.5 }, 3);
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.recall({ id: 'a', text: P, valence: 1, intensity: 0.5 }, 3);
a(clr.M.clear().ok === true && clr.M.view().count === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(patchFrom, patchTo, label) {
  const src = SRC.replace(patchFrom, patchTo);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 去掉「中性不描」这条 —— 中性对照组应当当场变红
const n1src = broken(
  'const rounds = valence === 0 ? 0 : Math.max(0, Math.min(cap, raw));',
  'const rounds = Math.max(0, Math.min(cap, raw));',
  'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  let dirty = false;
  [1, 3, 6, 9].forEach(function (k) {
    if (nb.M.recall({ id: 'z', text: P, valence: 0, intensity: 1 }, k).text !== P) dirty = true;
  });
  a(dirty === true, 'N1: 去掉「中性不描」后中性事件真的被描了 —— D14 当场变红，破坏有效');
  // 反证：真引擎上中性确实不动（否则 N1 测到的差异不是这条判据造成的）
  const nc = mk({});
  let clean = true;
  [1, 3, 6, 9].forEach(function (k) { if (nc.M.recall({ id: 'z', text: P, valence: 0, intensity: 1 }, k).text !== P) clean = false; });
  a(clean === true, 'N1-反证: 真引擎上中性事件一字不动 —— 破坏与真值的差异是真的');
}

// N2 让 valence 不参与方向选择 —— D4/D13 应当当场变红
//   注意：不能用「文本里出现玫瑰色追忆语」当判据 —— 伤疤化那一版也会走到
//   appendRemark(…, valence) 之外的地方，词表被写死成 UP_POS 时**升格词**会错，
//   而追忆语由 appendRemark 独立按 valence 取，仍是对的。故必须直接测**升格词**。
const n2src = broken(
  'const table = valence >= 0 ? UP_POS : UP_NEG;',
  'const table = UP_POS;',
  'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  const badNeg = nb.M.upgradeWord('有点难过', -1);
  a(badNeg.indexOf('很难过') < 0,
    'N2: 让 valence 不参与方向后，伤疤化不再升格成「很难过」（得到「' + badNeg + '」）—— D4 当场变红，破坏有效');
  // 反证：真引擎上伤疤化确实升格（否则 N2 测到的差异不是这条判据造成的）
  const nc = mk({});
  a(nc.M.upgradeWord('有点难过', -1).indexOf('很难过') >= 0,
    'N2-反证: 真引擎上伤疤化确实升格成「很难过」—— 破坏与真值的差异是真的');
}

// N3 让 biasCap 失效 —— D21/D22 应当当场变红
const n3src = broken(
  'const rounds = valence === 0 ? 0 : Math.max(0, Math.min(cap, raw));',
  'const rounds = valence === 0 ? 0 : Math.max(0, raw);',
  'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  nb.M.recall({ id: 'c', text: P, valence: 1, intensity: 1 }, 3);
  const b30 = nb.M.recall({ id: 'c', text: P, valence: 1, intensity: 1 }, 30);
  a(b30.rounds > b30.cap, 'N3: 去掉 biasCap 夹取后名义档数能超上限（' + b30.rounds + ' > ' + b30.cap + '）—— D21 当场变红，破坏有效');
  // 反证：真引擎上次数 30 会被夹在 cap 上
  const nc3 = mk({});
  nc3.M.recall({ id: 'c', text: P, valence: 1, intensity: 1 }, 3);
  const c30n = nc3.M.recall({ id: 'c', text: P, valence: 1, intensity: 1 }, 30);
  a(c30n.rounds === c30n.cap, 'N3-反证: 真引擎上次数 30 的档数被夹在 cap 上（' + c30n.rounds + ' = ' + c30n.cap + '）');
}

// N4 让方向在每次登记时重取 —— D26/D28 应当当场变红
const n4src = broken(
  'const valence = (stored && isFinite(stored.valence)) ? stored.valence : clampPM(s.valence);',
  'const valence = clampPM(s.valence);',
  'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  nb.M.recall({ id: 'v', text: P, valence: 1, intensity: 0.6 }, 6);
  const f2b = nb.M.recall({ id: 'v', text: P, valence: -1, intensity: 0.6 }, 6);
  a(f2b.valence === -1, 'N4: 让 valence 每次重取后，翻号真的把方向改了（' + f2b.valence + '）—— D26 当场变红，破坏有效');
  // 反证：真引擎上翻号不动方向
  const nc4 = mk({});
  nc4.M.recall({ id: 'v', text: P, valence: 1, intensity: 0.6 }, 6);
  const f2n = nc4.M.recall({ id: 'v', text: P, valence: -1, intensity: 0.6 }, 6);
  a(f2n.valence === 1, 'N4-反证: 真引擎上翻号后方向仍是 +1 —— 破坏与真值的差异是真的');
}

// N5 让 diff 可回退（去掉单调钳制）—— D17 应当当场变红
const n5src = broken(
  'const finalText = diff >= prevDiff ? r.text : (stored && stored.text) || r.text;',
  'const finalText = r.text;',
  'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  nb.M.recall({ id: 'm', text: P, valence: 1, intensity: 0.6 }, 9);   // 先描到高档
  const back = nb.M.recall({ id: 'm', text: P, valence: 1, intensity: 0.6 }, 1); // 再报第 1 次
  a(back.text === P, 'N5: 去掉单调钳制后，报第 1 次时文本真的退回了原话 —— D42 当场变红，破坏有效');
  // 反证：真引擎上文本不收回
  const nc5 = mk({});
  nc5.M.recall({ id: 'm', text: P, valence: 1, intensity: 0.6 }, 9);
  const backN = nc5.M.recall({ id: 'm', text: P, valence: 1, intensity: 0.6 }, 1);
  a(backN.text !== P, 'N5-反证: 真引擎上报第 1 次时文本仍是被描过的那版 —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX03: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
