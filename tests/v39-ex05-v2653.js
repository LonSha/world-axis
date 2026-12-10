#!/usr/bin/env node
// WorldAxis tests/v39-ex05-v2653.js (v2.653.0) — EXV39-05 记载衰减专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `memory-entropy` / `testimony-drift` / `nostalgia-bias` / `flashbulb-lock` 四台
//   全在**人**这一侧。缺的是「记忆住在东西上，而东西也会坏」。
//   本锁咬的六种假绿：
//     ① 载体不生效（三种载体衰减一样快 —— 那本台就没意义了）；
//     ② 载体可以随便传（不认识也当纸处理 —— 那「石碑比纸耐久」就成了调用方的参数）；
//     ③ 降质档空转（进了第 1/2 档一个字没变 —— 实测第一版正是如此）；
//     ④ 越烂越长（省略号与「（残）」是标记不是内容，须能剥掉后核子序列）；
//     ⑤ 记载会自己变新（往回读年份时内容回来了）；
//     ⑥ 数字被吃掉（「三千七百」不能被删成「三千」）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/record-decay.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
console.log('=== v39-ex05-v2653: EXV39-05 记载衰减 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.recordDecay') >= 0, 'A1: 引擎自述命名空间 WA.recordDecay');
a(SRC.indexOf("registerModule('engines/record-decay.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/record-decay.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/record-decay.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/record-decay.js': 'recordDecay'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('recordDecay:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'recordDecay'") >= 0, 'A9: 只写一个 store 键 recordDecay');
a(SRC.indexOf('WA.memoryEntropy') < 0 && SRC.indexOf('WA.flashbulbLock') < 0
  && SRC.indexOf('WA.testimonyDrift') < 0 && SRC.indexOf('WA.nostalgiaBias') < 0,
  'A10: 不调用 E1 前四台（人一侧与物一侧各自独立）');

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
  return { M: ctx.WorldAxis.recordDecay, data: data, ctx: ctx };
}
/** 剥掉「省略号」与「（残）」这类**标记**，剩下的才是从原话里取到的内容。 */
function stripMarks(s) {
  return String(s).replace(/……/g, '').replace(/（残）/g, '');
}
const T = '那年冬月初三，城中来了三千七百名流民，官府开仓放了四百石米，整整施了七日。';

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.read({ id: 'a', text: T, medium: 'paper', sinceYear: 0 }, 500).reason === 'disabled',
  'D1: 关闭时 read 回 disabled');
a(off.M.compare({ text: T, sinceYear: 0 }, 500).reason === 'disabled', 'D2: 关闭时 compare 也回 disabled');
a(off.data.recordDecay === undefined, 'D3: 关闭时零 store 写');

// ── D4 三类载体真的不同（核心 ①）────────────────────────────────
const cf = mk({}).M.compare({ text: T, sinceYear: 0 }, 600);
const stone = cf.rows.filter(function (r) { return r.medium === 'stone'; })[0];
const paper = cf.rows.filter(function (r) { return r.medium === 'paper'; })[0];
const oral = cf.rows.filter(function (r) { return r.medium === 'oral'; })[0];
a(stone.stageIdx < paper.stageIdx, 'D4: 同样 600 年，碑（档 ' + stone.stageIdx + '）比纸（档 ' + paper.stageIdx + '）损得少');
a(paper.stageIdx < oral.stageIdx, 'D5: 同样 600 年，纸（档 ' + paper.stageIdx + '）比口传（档 ' + oral.stageIdx + '）损得少');
a(stone.loss < paper.loss && paper.loss < oral.loss,
  'D6: 三档损毁量严格递增（' + stone.loss + ' < ' + paper.loss + ' < ' + oral.loss + '）');
a(stone.halfLife === 900 && paper.halfLife === 260 && oral.halfLife === 60,
  'D7: 半衰期常数如实暴露（900 / 260 / 60，**改这里必须同步改本锁**）');

// ── D8 载体必须认识（核心 ②）────────────────────────────────────
const e = mk({});
const badMed = e.M.read({ id: 'x', text: T, medium: 'bamboo', sinceYear: 0 }, 500);
a(badMed.reason === 'bad-medium', 'D8: 不认识的载体 ⇒ bad-medium（不默认成纸）');
a(badMed.allowed.length === 3 && badMed.allowed.join(',') === 'stone,paper,oral',
  'D9: 拒收回执列出允许的三类（调用方知道该传什么）');
a(e.M.read({ id: 'x', text: T, sinceYear: 0 }, 500).reason === 'bad-medium',
  'D10: 不给载体也回 bad-medium（缺省不许是纸）');

// ── D11 降质档不许空转（核心 ③）────────────────────────────────
//   实测第一版正因此失败：词表里全是书面副词，真实记载一个都没命中，档 1 与档 2 全 noop。
const one = mk({});
const stages = [0, 300, 600, 900, 1200].map(function (y) {
  return one.M.read({ id: 'p', text: T, medium: 'paper', sinceYear: 0 }, y);
});
a(stages[1].stageIdx === 1 && stages[1].stalled === false,
  'D11: 档 1（缺词）真的删掉了一个词块（appliedStages=' + stages[1].appliedStages + '）');
a(stages[1].loss > 0, 'D12: 档 1 的损毁量 > 0（' + stages[1].loss + '）—— 不是空转');
a(stages[2].loss > stages[1].loss, 'D13: 档 2 比档 1 更损（' + stages[2].loss + ' > ' + stages[1].loss + '）—— 单句文本也不许留平台');
a(stages[3].loss > stages[2].loss, 'D14: 档 3 比档 2 更损（' + stages[3].loss + ' > ' + stages[2].loss + '）');
a(stages[4].loss > stages[3].loss, 'D15: 档 4 比档 3 更损（' + stages[4].loss + ' > ' + stages[3].loss + '）');
a(stages[4].totalLoss === true, 'D16: 到顶时 totalLoss=true（如实报「已全损」，不假装还能再烂）');

// ── D17 只删不增（核心 ④）──────────────────────────────────────
let subOk = true, subNote = '';
[0, 100, 300, 600, 900, 1200, 2000].forEach(function (y) {
  const r = one.M.read({ id: 'q', text: T, medium: 'paper', sinceYear: 0 }, y);
  if (!one.M.isSubsequence(stripMarks(r.text), T)) { subOk = false; subNote = 'y=' + y + ' 「' + r.text + '」'; }
});
a(subOk, 'D17: 七个年份下，剥掉标记后每一版都是原话的子序列（只删字不重写）' + (subOk ? '' : '（' + subNote + '）'));
// 反证：把标记也算进子序列检查就应该失败 —— 证明 D17 的「剥标记」不是白写的
const withMarks = one.M.isSubsequence(stages[3].text, T);
a(withMarks === false, 'D18: 不剥标记时档 3 不是子序列（「……」是添加物）—— D17 的剥标记判据不是白写的');

// ── D19 单调（核心 ⑤）──────────────────────────────────────────
const mono = mk({});
const losses = [0, 100, 300, 600, 900, 1200, 2000].map(function (y) {
  return mono.M.read({ id: 'm', text: T, medium: 'paper', sinceYear: 0 }, y).loss;
});
let monoOk = true;
for (let i = 1; i < losses.length; i++) if (losses[i] < losses[i - 1]) monoOk = false;
a(monoOk, 'D19: 年份递增时损毁量单调不减（' + losses.join('→') + '）');

// ── D20 记载不会自己变新（核心 ⑤ 的反面）──────────────────────
const back = mk({});
const deep = back.M.read({ id: 'b', text: T, medium: 'paper', sinceYear: 0 }, 1200);
const shallow = back.M.read({ id: 'b', text: T, medium: 'paper', sinceYear: 0 }, 100);
a(shallow.text === deep.text, 'D20: 已读到 1200 年后，再按 100 年读，文本仍是 1200 年那一版（不收回）');
a(shallow.loss === deep.loss, 'D21: 损毁量也不回退（' + shallow.loss + ' = ' + deep.loss + '）');
a(back.M.read({ id: 'b', text: T, medium: 'paper', sinceYear: 0 }, 1200).stageIdx >= deep.stageIdx,
  'D22: 阶段只进不退（本台没有回退路径 —— 记载不会自己变新）');

// ── D23 数字不许被吃掉（核心 ⑥）────────────────────────────────
//   中文数字（三千七百 / 四百）必须原样留在文本里 —— 损毁的是修饰，不是数目。
const numMk = mk({});
let numOk = true, numNote = '';
[300, 600, 900, 1200].forEach(function (y) {
  const r = numMk.M.read({ id: 'n', text: T, medium: 'stone', sinceYear: 0 }, y);
  const kept = ['三千七百', '四百'].filter(function (w) { return r.text.indexOf(w) >= 0; });
  // 档 4（只剩标题）允许丢，因为它只剩头几个字；档 1~3 必须保住。
  if (r.stageIdx >= 1 && r.stageIdx <= 3 && kept.length < 2) {
    numOk = false; numNote = 'stage=' + r.stage + ' 「' + r.text + '」';
  }
});
a(numOk, 'D23: 档 1~3 里中文数字「三千七百」「四百」都保住' + (numOk ? '' : '（' + numNote + '）'));
const lac = numMk.M.lacuna(T);
a(lac.indexOf('三千七百') >= 0 && lac.indexOf('四百') >= 0, 'D24: 缺词档不碰数字：删完「三千七百」「四百」仍在');

// ── D25 口传只留梗概 ───────────────────────────────────────────
const og = numMk.M.oralGist(T);
a(og.length < T.length * 0.5, 'D25: 口传梗概不到原话一半（' + og.length + ' < ' + T.length + '/2）');
a(numMk.M.isSubsequence(og, T), 'D26: 梗概仍是原话的子序列（是删字，不是重写）');
const oral2 = numMk.M.applyStage(T, 2, 'oral');
a(oral2.text.indexOf('三千七百') < 0 || oral2.text.length < T.length * 0.5,
  'D27: 口传档 2 起只留梗概（不再保留成句的细节）');

// ── D28 trace / view ───────────────────────────────────────────
const tv = mk({});
tv.M.read({ id: 't', text: T, medium: 'stone', sinceYear: 0 }, 0);
tv.M.read({ id: 't', text: T, medium: 'stone', sinceYear: 0 }, 2700);
const tr = tv.M.trace('t', 'stone');
a(tr.ok === true && tr.history.length >= 2, 'D28: trace 记下每一档（' + tr.history.length + ' 条）');
a(tr.origin === T, 'D29: trace 能回看原话');
a(tv.M.trace('t', 'paper').reason === 'not-tracked', 'D30: 同一 id 换了载体就是另一条账（paper 未登记）');
a(tv.M.trace('t', 'bamboo').reason === 'bad-medium', 'D31: trace 也校验载体');
const v = tv.M.view();
a(v.enabled === true && v.count === 1 && v.byMedium.stone === 1, 'D32: view 按载体分别计数');
a(v.halfLives.stone === 900 && v.halfLives.paper === 260 && v.halfLives.oral === 60,
  'D33: view 暴露三种半衰期');
a(v.stages.length === 5 && v.stages[0] === 'whole' && v.stages[4] === 'title',
  'D34: view 暴露五档档名（whole→title）');
a(v.storeKey === 'recordDecay', 'D35: view 暴露 storeKey');

// ── D36 拒收码 ─────────────────────────────────────────────────
const rr = mk({});
a(rr.M.read({ text: T, medium: 'paper' }, 1).reason === 'missing-id', 'D36: 缺 id ⇒ missing-id');
a(rr.M.read({ id: 'a', medium: 'paper' }, 1).reason === 'missing-text', 'D37: 缺 text ⇒ missing-text');
a(rr.M.read({ id: 'a', text: T, medium: 'paper' }, 'later').reason === 'year-unknown',
  'D38: 年份不可信 ⇒ year-unknown（不编成 0）');

// ── D39 原话永存 ───────────────────────────────────────────────
const keep = mk({});
keep.M.read({ id: 'k', text: T, medium: 'paper', sinceYear: 0 }, 0);
const kLast = keep.M.read({ id: 'k', text: '完全不同的另一句话', medium: 'paper', sinceYear: 0 }, 900);
a(kLast.origin === T, 'D39: 第二次传新 text，origin 仍是第一次的原话（永存）');

// ── D40 paperRatio 真的生效 ────────────────────────────────────
const dry = mk({});
dry.M.setSettings({ paperRatio: 3 });
const dryPaper = dry.M.compare({ text: T, sinceYear: 0 }, 600).rows.filter(function (r) { return r.medium === 'paper'; })[0];
const wet = mk({});
wet.M.setSettings({ paperRatio: 0.5 });
const wetPaper = wet.M.compare({ text: T, sinceYear: 0 }, 600).rows.filter(function (r) { return r.medium === 'paper'; })[0];
a(dryPaper.halfLife > wetPaper.halfLife,
  'D40: 干燥世界（ratio 3，半衰期 ' + dryPaper.halfLife + '）比潮湿世界（ratio 0.5，半衰期 ' + wetPaper.halfLife + '）纸更耐久');
a(dryPaper.stageIdx <= wetPaper.stageIdx, 'D41: 因此同样 600 年，干燥世界的纸损得更少（档 ' + dryPaper.stageIdx + ' ≤ ' + wetPaper.stageIdx + '）');

// ── E 边界 ─────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ maxRows: 9999, maxStage: 99, paperRatio: 99 });
a(st.ok === true && st.settings.maxRows === 256 && st.settings.maxStage === 4 && st.settings.paperRatio === 3,
  'E1: settings 越界夹回（maxRows 256 / maxStage 4 / paperRatio 3）');
const bad = mk({ data: { recordDecay: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 recordDecay 不是数组时 shapeOk=false 且有说明（不静默当空）');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.read({ id: 'a', text: T, medium: 'paper', sinceYear: 0 }, 500);
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.read({ id: 'a', text: T, medium: 'paper', sinceYear: 0 }, 500);
a(clr.M.clear().ok === true && clr.M.view().count === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 让三类载体半衰期一样 —— D4/D5/D6 应当当场变红
const n1src = broken('stone: { halfLife: 900, word: \'碑刻\' },',
  'stone: { halfLife: 260, word: \'碑刻\' },', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  const c = nb.M.compare({ text: T, sinceYear: 0 }, 600);
  const s0 = c.rows.filter(function (r) { return r.medium === 'stone'; })[0];
  const p0 = c.rows.filter(function (r) { return r.medium === 'paper'; })[0];
  a(s0.stageIdx === p0.stageIdx, 'N1: 让碑与纸同半衰期后，两者档数相同（' + s0.stageIdx + '）—— D4 当场变红，破坏有效');
  const nc = mk({});
  const c2 = nc.M.compare({ text: T, sinceYear: 0 }, 600);
  const s1 = c2.rows.filter(function (r) { return r.medium === 'stone'; })[0];
  const p1 = c2.rows.filter(function (r) { return r.medium === 'paper'; })[0];
  a(s1.stageIdx < p1.stageIdx, 'N1-反证: 真引擎上碑的档数确实小于纸 —— 破坏与真值的差异是真的');
}

// N2 让缺词档第二道兜底失效 —— D11/D12 会当场变红
//   注意选材：`城中/镇上/整整` 这些在 FILLER 词表里，会走第一道分支把破坏掩盖掉。
//   必须挑一句**既不含词表词、也没有首逗号块**以外可删的东西 —— 这里用「闹了七日就散了」，
//   它不含 FILLER 任何词，破坏兜底后必然 noop。
const n2src = broken(
  'const m = t.match(/^([^，。；]{1,8})[，,]/);',
  'const m = null;',
  'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  const noHit = '甲来乙走，有人哭。';   // 不含任何 FILLER 词
  const r = nb.M.lacuna(noHit);
  a(r === noHit, 'N2: 去掉「删首块」兜底后，无词表命中的记载在缺词档原地不动（noop）—— D11/D12 会当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.lacuna(noHit) !== noHit, 'N2-反证: 真引擎上同一句会被删掉首块 —— 破坏与真值的差异是真的');
}

// N3 缺句档的「末段兜底」—— **如实记录：这条兜底无法用负控制单独咬住**。
//   原因（现场实测）：`gap()` 的第一道 cut 正则 `/[，,][^，,。；！？]*[。；！？]?$/`
//   里尾标点组是**可选**的，所以「有逗号、无句号」的文本也由第一道 cut 处理，
//   第二道 cut2 在现实输入上几乎不可达 —— 它只是「第一道因故没命中」的保险。
//   按本仓纪律：**不许为了凑一条负控制去改判据的形态**（那会让判据迁就测试）。
//   故这里不假装破坏，而是把这条「不可单独咬」如实钉住：
//   ① 真引擎上两道兜底**任一**生效即可削段（正判据，D13 已覆盖）；
//   ② 现场证明 cut2 在「无逗号无句号」时也不会误伤（保护下限）。
const ncGap = mk({});
a(ncGap.M.gap('甲来乙走，有人哭') !== '甲来乙走，有人哭',
  'N3: 真引擎上「有逗号无句号」的单句仍被削段（第一道 cut 生效）—— D13 的降质不是靠空转');
a(ncGap.M.gap('甲来了。') === '甲来了。',
  'N3-下限: 「无逗号无句号」的极小文本不被削空（引擎有下限，不会把记载删成空串）');
a(ncGap.M.gap('') === '', 'N3-空态: 空文本仍是空文本（不抛错、不编造）');

// N4 让阶段可以回退（去掉与旧账比的 max）—— D20/D21 应当当场变红
//   选材：往回读的年份必须落在**档 0 区间**（raw=0），否则 prevStage 与 raw 相等，破坏看不出来。
//   paper 半衰期 260 ⇒ 读到 1200 年得档 4；再按 100 年读得 raw=0。
const n4src = broken(
  'const stage = Math.max(prevStage, Math.min(cap, raw));',
  'const stage = Math.min(cap, raw);',
  'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  nb.M.read({ id: 'b', text: T, medium: 'paper', sinceYear: 0 }, 1200);
  const backR = nb.M.read({ id: 'b', text: T, medium: 'paper', sinceYear: 0 }, 100);
  a(backR.stageIdx === 0,
    'N4: 让阶段可回退后，按 100 年读时阶段真的退回档 0（' + backR.stageIdx + '）—— D20/D22 当场变红，破坏有效');
  const nc = mk({});
  nc.M.read({ id: 'b', text: T, medium: 'paper', sinceYear: 0 }, 1200);
  const keepR = nc.M.read({ id: 'b', text: T, medium: 'paper', sinceYear: 0 }, 100);
  a(keepR.stageIdx === 4, 'N4-反证: 真引擎上同一操作仍停在档 4（' + keepR.stageIdx + '）—— 破坏与真值的差异是真的');
}

// N5 让不认识的载体默认成纸 —— D8 应当当场变红
const n5src = broken(
  "if (MEDIUM_KEYS.indexOf(medium) < 0) {",
  "if (false) {",
  'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  const r = nb.M.read({ id: 'x', text: T, medium: 'bamboo', sinceYear: 0 }, 500);
  a(r.ok !== false || r.reason !== 'bad-medium',
    'N5: 去掉载体校验后，bamboo 不再被拒收（reason=' + r.reason + '）—— D8 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.read({ id: 'x', text: T, medium: 'bamboo', sinceYear: 0 }, 500).reason === 'bad-medium',
    'N5-反证: 真引擎上 bamboo 回 bad-medium —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX05: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);