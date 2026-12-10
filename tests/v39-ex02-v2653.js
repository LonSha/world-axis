#!/usr/bin/env node
// WorldAxis tests/v39-ex02-v2653.js (v2.653.0) — EXV39-02 口述漂移专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `hearsay-trace` 追跨人的链，`memory-entropy` 管脑内自烂，
//   **同一个人对同一件事说第二遍第三遍**无人覆盖。
//   本锁咬的四种假绿：
//     ① 每次随机变（那叫抖动不叫漂移 —— 方向必须由第一次定死）；
//     ② 说得越多反而越准（单调性被破坏）；
//     ③ 补角色时自己造一个名字（名字必须由调用方给，缺就不换）；
//     ④ 复述次数不取整也接受（1.5 次复述是算术，不是故事）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/testimony-drift.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
console.log('=== v39-ex02-v2653: EXV39-02 口述漂移 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.testimonyDrift') >= 0, 'A1: 引擎自述命名空间 WA.testimonyDrift');
a(SRC.indexOf("registerModule('engines/testimony-drift.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/testimony-drift.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/testimony-drift.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/testimony-drift.js': 'testimonyDrift'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(SRC.indexOf('enabled: false') >= 0, 'A7: 默认关闭');
a(SRC.indexOf('WA.memoryEntropy') < 0 && SRC.indexOf('WA.hearsayTrace') < 0, 'A8: 不调用 01 与 hearsay-trace（三者各自独立）');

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
  return { M: ctx.WorldAxis.testimonyDrift, data: data, ctx: ctx };
}
const O = '就在昨夜三更，他大概杀了七个人，我好像听见有人喊。';

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.retell({ id: 'a', text: O }, 2).reason === 'disabled', 'D1: 关闭时 retell 回 disabled，不动任何字');
a(off.data.testimonyDrift === undefined, 'D2: 关闭时零 store 写');

// ── D3 三档手法逐档可测 ─────────────────────────────────────────
const e = mk({});
const d1 = e.M.dropAdverbial(O);
a(d1.indexOf('就在昨夜三更') < 0 && d1.indexOf('他大概') >= 0, 'D3: ① 抹细节只删状语块，其余原样');
const d2 = e.M.dropHedge(O);
a(d2.indexOf('大概') < 0 && d2.indexOf('就在昨夜三更') >= 0, 'D4: ② 加断言只删一个不确定词，别处不动');
const d3 = e.M.namePronoun(O, '陈九');
a(d3.indexOf('陈九') >= 0 && d3.indexOf('他大概') < 0, 'D5: ③ 补角色把代词换成调用方给的名字');
a(e.M.namePronoun(O).indexOf('他大概') >= 0, 'D6: ③ 名字缺时保留代词 —— **不发明人名**');
a(e.M.namePronoun('他们来了', '陈九') === '他们来了', 'D7: 「他们」是复数不换（换了就改语义）');

// ── D8 单调递增（核心）──────────────────────────────────────────
const m = mk({});
const seq = [];
for (let n = 1; n <= 9; n++) seq.push(m.M.retell({ id: 'e1', text: O, emotion: 0, exaggeration: 0.5, name: '陈九' }, n).diff);
let mono = true;
for (let i = 1; i < seq.length; i++) if (seq[i] < seq[i - 1]) mono = false;
a(mono, 'D8: 第 1～9 次复述的差异量**单调不减**（' + seq.join('→') + '）');
a(seq[0] === 0 && seq[seq.length - 1] > 0, 'D9: 第一遍与原话一致，后面真的变了（不是一直 0）');

// ── D10 有方向：同一输入两次跑出的结果必须逐字相同 ─────────────────
const m2 = mk({});
const r5a = m2.M.retell({ id: 'x', text: O, emotion: 0, exaggeration: 0.5, name: '陈九' }, 5).text;
const m3 = mk({});
const r5b = m3.M.retell({ id: 'x', text: O, emotion: 0, exaggeration: 0.5, name: '陈九' }, 5).text;
a(r5a === r5b, 'D10: 同输入同次数 → 逐字相同（漂移有方向、可复现，不是随机抖动）');

// ── D11 单调钳制：先说到第 8 遍，再退回第 2 遍 ─────────────────────
const mono2 = mk({});
const hiT = mono2.M.retell({ id: 'k', text: O, emotion: 0, exaggeration: 0.5, name: '陈九' }, 8);
const loT = mono2.M.retell({ id: 'k', text: O, emotion: 0, exaggeration: 0.5, name: '陈九' }, 2);
a(loT.diff >= hiT.diff && loT.monotonic === true, 'D11: 说过 8 遍再退回 2 遍，漂移量不收回（monotonic=true）');

// ── D12 origin 永存 + history 可逐次回看 ─────────────────────────
const t = m.M.trace('e1');
a(t.ok === true && t.origin === O, 'D12: trace 的 origin 是原话逐字（降质不删除）');
a(t.history.length >= 3, 'D13: history 逐次留下不同版本（' + t.history.length + ' 条），可回看哪一遍开始变');
a(t.firstDriftAt !== null && t.firstDriftAt > 1, 'D14: firstDriftAt 记下「第几遍开始变」（' + t.firstDriftAt + '）');
const same = m.M.trace('e1').history.filter(function (h, i, arr) { return i > 0 && arr[i - 1].text === h.text; });
a(same.length === 0, 'D15: 同版本不重复入历史（只在真的变了才记一条）');

// ── D16 不发明内容：所有版本都是原话的「删减+换代词」────────────────
let invented = false;
m.M.trace('e1').history.forEach(function (h) {
  // 去掉可能被换进去的名字，剩下的必须是原话的子序列式收缩（用长度与关键片段判）
  const stripped = h.text.replace(/陈九/g, '他');
  if (stripped.length > O.length) invented = true;
});
a(!invented, 'D16: 任何一版都不比原话长（只做删减与等长替换，不新增内容词）');
// D17 判据：每版都能由原话「删掉一些字 + 换一次代词」得到。
//   换代词后开头会变成人名，故不能拿开头去原话里找（那是我第一版写错的判据）。
//   可核的做法：把名字换回代词，再检查它是不是原话的**子序列**（删字只减不增）。
function isSubsequence(small, big) {
  let i = 0;
  for (let j = 0; j < big.length && i < small.length; j++) if (big.charAt(j) === small.charAt(i)) i++;
  return i === small.length;
}
const allSub = m.M.trace('e1').history.every(function (h) { return isSubsequence(h.text.replace(/陈九/g, '他'), O); });
a(allSub, 'D17: 每版换回代词后都是原话的**子序列**（只删字不重写、不新增）');

// ── D18 情绪抗磨 ────────────────────────────────────────────────
const calm = mk({}).M.retell({ id: 'p', text: O, emotion: 0, exaggeration: 0.5 }, 6);
const hot = mk({}).M.retell({ id: 'p', text: O, emotion: 1, exaggeration: 0.5 }, 6);
a(hot.rounds <= calm.rounds, 'D18: 同样 6 遍，情绪强的漂移档数更少（抗磨，rounds ' + hot.rounds + ' ≤ ' + calm.rounds + '）');

// ── D19 夸张倾向越大漂得越快 ────────────────────────────────────
const shy = mk({}).M.retell({ id: 'q', text: O, emotion: 0, exaggeration: 0 }, 4);
const boast = mk({}).M.retell({ id: 'q', text: O, emotion: 0, exaggeration: 1 }, 4);
a(boast.rounds >= shy.rounds, 'D19: 爱夸张的人同样 4 遍漂得不少于不夸张的人（' + boast.rounds + ' ≥ ' + shy.rounds + '）');

// ── D20 三种拒收 ────────────────────────────────────────────────
a(e.M.retell({ text: O }, 2).reason === 'missing-id', 'D20: 缺 id → missing-id');
a(e.M.retell({ id: 'a' }, 2).reason === 'missing-text', 'D21: 缺 text → missing-text');
a(e.M.retell({ id: 'a', text: O }, 1.5).reason === 'bad-count', 'D22: 次数 1.5 → bad-count（复述次数必须是正整数）');
a(e.M.retell({ id: 'a', text: O }, 0).reason === 'bad-count', 'D23: 次数 0 → bad-count（从 1 起）');
a(e.M.trace('nope').reason === 'not-tracked', 'D24: trace 未登记的 id 回 not-tracked');

// ── E 边界 ──────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ maxTells: 999, baseStep: 99, emotionWeight: 0 });
a(st.ok === true && st.settings.maxTells === 40 && st.settings.baseStep === 1 && st.settings.emotionWeight === 1,
  'E1: settings 越界夹回（maxTells 40 / baseStep 1 / emotionWeight 1）');
const bad = mk({ data: { testimonyDrift: { nope: 1 } } });
const bv = bad.M.view();
a(bv.shapeOk === false && bv.shapeNote.length > 0, 'E2: 容器形状坏如实报，不静默当空');
const cap = mk({ settings: { enabled: true, maxTells: 3 } });
for (let n = 1; n <= 12; n++) cap.M.retell({ id: 'c', text: O, emotion: 0, exaggeration: 1, name: '陈九' }, n);
const ct = cap.M.trace('c');
a(ct.history.length <= 3 && cap.M.view().stat.evicted > 0, 'E3: 超 maxTells 丢最旧并报 evicted（有界）');
a(cap.M.clear().ok === true && cap.M.view().count === 0, 'E4: clear 清空自己的账');
a(e.M.view().storeKey === 'testimonyDrift' && e.M.view().tricks.length === 3, 'E5: view 暴露 storeKey 与三档手法表');

// ── N 负控制（真源码破坏 → 装载副本 → 重跑同款判据）──────────────────
function broken(anchor, repl, label) {
  const hit = SRC.split(anchor).length - 1;
  if (hit !== 1) { a(false, label + '：锚点应恰中 1 次，实测 ' + hit + ' 次'); return null; }
  const src = SRC.replace(anchor, repl);
  if (src === SRC) { a(false, label + '：破坏没有真的替换掉锚点'); return null; }
  return mk({ src: src });
}
// N1 去掉单调钳制（破坏 D11）
//   真引擎：说过 9 遍再退回 2 遍，文本**仍是 9 遍那一版**（不收回）。
//   破坏后：finalText 取 r.text，于是退回 2 遍时文本真的退回去了。
const n1 = broken("const finalText = diff >= prevDiff ? r.text : (stored && stored.text) || r.text;",
  "const finalText = r.text;", 'N1 去掉单调钳制');
if (n1) {
  const t9 = n1.M.retell({ id: 'k', text: O, emotion: 0, exaggeration: 1, name: '陈九' }, 9).text;
  const t2 = n1.M.retell({ id: 'k', text: O, emotion: 0, exaggeration: 1, name: '陈九' }, 2).text;
  a(t2 !== t9, 'N1: 破坏单调钳制后，退回 2 遍时文本真的退回去了（t2≠t9）—— 真引擎此处 t2===t9，D11 判据当场变红，破坏有效');
  // 同一判据在**真引擎**上必须成立（反向自证：证明 N1 咬的是真差异，不是环境差异）
  const realM = mk({});
  const r9 = realM.M.retell({ id: 'k', text: O, emotion: 0, exaggeration: 1, name: '陈九' }, 9).text;
  const r2 = realM.M.retell({ id: 'k', text: O, emotion: 0, exaggeration: 1, name: '陈九' }, 2).text;
  a(r2 === r9, 'N1-反证: 真引擎上退回 2 遍文本不收回（r2===r9）—— 破坏与真值的差异是真的');
}
// N2 名字缺时也强行补（破坏 D6）
const n2 = broken("if (!nm) return String(text);", "if (!nm) return String(text).replace('他', '某人');", 'N2 名字缺也补');
if (n2) {
  const r = n2.M.namePronoun(O);
  a(r.indexOf('某人') >= 0, 'N2: 破坏「名字缺就不换」后自己造了「某人」—— D6 当场变红，破坏有效');
}
// N3 接受小数次数（破坏 D22）
const n3 = broken("if (!isFinite(n) || n < 1 || Math.floor(n) !== n) {", "if (!isFinite(n) || n < 1) {", 'N3 接受小数次数');
if (n3) {
  a(n3.M.retell({ id: 'a', text: O }, 1.5).ok === true, 'N3: 破坏取整判据后 1.5 次复述被接受 —— D22 当场变红，破坏有效');
}
// N4 手法不作用在上一次的版本上（破坏单调累积）
//   真引擎：每一档都吃上一次的结果，故第 6 遍的差异量 > 第 1 遍。
//   破坏后：每一档都从 origin 重来，于是第 N 遍只是「单独施加第 N 档」，
//   差异量不再随遍数累积 —— 单调性判据当场变红。
const n4 = broken("const next = trick === 'dropAdverbial' ? dropAdverbial(cur)", "const next = trick === 'dropAdverbial' ? dropAdverbial(origin)", 'N4 手法作用于原话');
if (n4) {
  const seqN = [];
  for (let n = 1; n <= 6; n++) seqN.push(n4.M.retell({ id: 'z' + n, text: O, emotion: 0, exaggeration: 1, name: '陈九' }, n).diff);
  let monoN = true;
  for (let i = 1; i < seqN.length; i++) if (seqN[i] < seqN[i - 1]) monoN = false;
  a(!monoN, 'N4: 破坏「作用在上一次结果上」后差异量不再单调（' + seqN.join('→') + '）—— 单调累积判据变红，破坏有效');
}

console.log('\nV39-EX02: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);