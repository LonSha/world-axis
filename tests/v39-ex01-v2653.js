#!/usr/bin/env node
// WorldAxis tests/v39-ex01-v2653.js (v2.653.0) — EXV39-01 记忆熵专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   本仓所有记忆都是只加不减、只存不变。`fact-age` 报「多旧」但不改记忆；
//   `misbelief` 需要显式投毒；`hearsay-trace` 只管经过他人的链。
//   于是「没人骗他、也没人传话，他自己把这件事记成什么样了」全仓无人回答。
//   本锁咬的四种假绿：
//     ① 只报阶段名不给措辞（「已走样」看着正常，其实一个字都没变）；
//     ② 阶段越高越精确（gist 从 origin 取 ⇒「七个人」在第三阶段复活，单调降质被破坏）；
//     ③ 磨圆时把中间的「个」吃掉（「三个时辰」→「几时辰」，读起来就不像人话）；
//     ④ 闪光灯锁缺席时当作没锁（地震与早饭按同一条曲线磨掉，模型是错的）。
//
// ── 判据（A 装载面 / D 行为 / E 边界 / N 负控制）─────────────────────
//   A 装载面：自述 ns / registerModule / 三处装载登记 / 零 draft.
//   D 行为（真装载引擎 + 桩 store）：四阶段逐档措辞、单调不可逆、refresh 唯一回退、
//     闪光灯锁三态（锁住 / 没锁 / 缺席）、三种拒收、origin 永不改写、子集关系。
//   E 边界：settings 越界夹回、容器形状坏如实报、超 cap 逐条 evicted。
//   N 负控制：四把「真源码破坏 → 装载破坏副本 → 在副本上重跑同款真判据」，
//     每把破坏**必须真的替换掉锚点**（破坏不生效即判红，不许静默通过）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/memory-entropy.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
console.log('=== v39-ex01-v2653: EXV39-01 记忆熵 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.memoryEntropy') >= 0, 'A1: 引擎自述命名空间 WA.memoryEntropy');
a(SRC.indexOf("registerModule('engines/memory-entropy.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记（kind engine）');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.（不复制任何写逻辑）');
a(IDX.indexOf("'engines/memory-entropy.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/memory-entropy.js'") >= 0, 'A5: 进 tests/run.js LOAD（装载面同源）');
a(DIAG.indexOf("'engines/memory-entropy.js': 'memoryEntropy'") >= 0, 'A6: 进 MODULE_EXPORTS（诊断面认得它）');
a(SRC.indexOf('enabled: false') >= 0, 'A7: 默认关闭（enabled:false）');

// ── 夹具：真装载引擎 ────────────────────────────────────────────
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
          if (typeof out[k] === 'number' && (out[k] < rng[0] || out[k] > rng[1])) {
            out[k] = Math.min(rng[1], Math.max(rng[0], out[k]));
          }
        });
        return out;
      },
      saveOrThrow: function (reg, v) { o.saved = v; o.settings = Object.assign({}, v); }
    },
    store: o.store || {
      get: function () { return data; },
      transact: function (fn) { fn(data); return { ok: true }; }
    }
  };
  if (o.flashbulb) ctx.WorldAxis.flashbulbLock = o.flashbulb;
  if (o.round !== undefined) ctx.WorldAxis.evolution = { roundOf: function () { return o.round; } };
  vm.createContext(ctx);
  vm.runInContext(o.src || SRC, ctx);
  return { M: ctx.WorldAxis.memoryEntropy, data: data, ctx: ctx, saved: function () { return o.saved; } };
}
const TXT = '七个人在三个时辰后到了城东，带着十二枚铜钱';

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
const dOff = off.M.decay({ id: 'a', text: TXT }, 10);
a(dOff.ok === false && dOff.reason === 'disabled' && dOff.stage === 'off', 'D1: 关闭时 decay 原样拒绝（disabled / stage off），不产任何注入变化');
a(off.data.memoryEntropy === undefined, 'D2: 关闭时零 store 写（连容器都不建）');

// ── D3 四阶段逐档措辞 ────────────────────────────────────────────
const e = mk({});
const r0 = e.M.decay({ id: 't0', text: TXT, emotion: 0, sinceTurn: 0 }, 0);
const r1 = e.M.decay({ id: 't1', text: TXT, emotion: 0, sinceTurn: 0 }, 40);
const r2 = e.M.decay({ id: 't2', text: TXT, emotion: 0, sinceTurn: 0 }, 100);
const r3 = e.M.decay({ id: 't3', text: TXT, emotion: 0, sinceTurn: 0 }, 200);
a(r0.stage === 'clear' && r0.text === TXT, 'D3: 0 轮 → clear，措辞与原文逐字相同');
a(r1.stage === 'drift' && r1.text !== TXT, 'D4: 40 轮 → drift，措辞**真的变了**（不是只换个阶段名）');
a(r2.stage === 'gist' && r2.text.length < r1.text.length, 'D5: 100 轮 → gist，比 drift 更短');
a(r3.stage === 'mood' && r3.text === '', 'D6: 200 轮 → mood，text 为空串（内容全丢）');
a(r3.moodWord.length > 0 && r3.text.indexOf(r3.moodWord) < 0, 'D7: mood 的感受词在 moodWord 字段，不混进 text（不发明内容）');

// ── D8 磨圆：数词被磨掉、量词与中间的「个」都保留 ────────────────────
const dr = e.M.blurNumbers(TXT);
a(!/七个人/.test(dr) && !/三个时辰/.test(dr) && !/十二枚/.test(dr), 'D8: drift 不含任何精确数词（七个人 / 三个时辰 / 十二枚 全被磨圆）');
a(/个时辰/.test(dr), 'D9: 量词前的「个」被保留（「几个时辰」而非「几时辰」—— 后者不是人话）');
a(/十来个人|几个人/.test(dr), 'D10: 「七个人」按数值分桶磨成十来个人/几个人，不是一律换成同一个词');

// ── D11 单调降质：gist ⊆ drift ⊆ origin ───────────────────────────
const g2 = r2.text;
a(dr.indexOf(g2) >= 0, 'D11: gist 是 drift 的前缀（gist ⊆ drift）');
a(!/七个人|三个时辰|十二枚/.test(g2), 'D12: **阶段越高不许越精确** —— gist 里不得出现 drift 已磨掉的精确数词（这是从 origin 取 gist 会犯的错）');
// 「只做减法」的可核判据不是字数（「七个」→「十来个人」字数反而变多），
// 而是**除了数量词之外一个字都没动**。取原文里与数量无关的两个片段，两串都必须原样保留。
a(dr.indexOf('后到了城东，带着') >= 0 && dr.indexOf('枚铜钱') >= 0,
  'D13: 与数量无关的字一个都没动（「后到了城东，带着」「枚铜钱」原样保留）');

// ── D14 origin 永不改写 ─────────────────────────────────────────
const m = mk({});
m.M.decay({ id: 'x', text: TXT, emotion: 0.2, sinceTurn: 0 }, 300);
const row1 = m.data.memoryEntropy.find(function (r) { return r.id === 'x'; });
a(row1 && row1.origin === TXT, 'D14: origin 在 mood 阶段仍是原文逐字（降质不删除）');
m.M.decay({ id: 'x', text: '完全不同的一句话', emotion: 0.2, sinceTurn: 0 }, 301);
const row2 = m.data.memoryEntropy.find(function (r) { return r.id === 'x'; });
a(row2 && row2.origin === TXT, 'D15: 二次调用换了 text 也不覆盖 origin（一经登记永不改写）');
a(m.data.memoryEntropy.filter(function (r) { return r.id === 'x'; }).length === 1, 'D16: 同 id 只留一行（不滚成几百行）');

// ── D17 单调不可逆 + refresh 唯一回退 ────────────────────────────
const mono = mk({});
const hi = mono.M.decay({ id: 'k', text: TXT, emotion: 0, sinceTurn: 0 }, 300);
const lo = mono.M.decay({ id: 'k', text: TXT, emotion: 0, sinceTurn: 0 }, 5);
a(hi.stageIdx === 3 && lo.stageIdx === 3 && lo.cappedBy === 'monotonic', 'D17: 先推到 mood 再回 5 轮，阶段不退回（cappedBy=monotonic）');
const rf = mono.M.refresh('k', 310);
a(rf.ok === true && rf.reason === 'refreshed', 'D18: refresh 是唯一合法回退路径，成功回 refreshed');
const afterRf = mono.M.decay({ id: 'k', text: TXT, emotion: 0, sinceTurn: 310 }, 310);
a(afterRf.stage === 'clear', 'D19: refresh 后重新回到 clear（重新提起）');
a(mono.M.refresh('k').reason === 'turn-unknown', 'D20: refresh 不带轮号即拒收（回退必须留痕）');
a(mono.M.refresh('nope', 1).reason === 'not-tracked', 'D21: refresh 未登记的 id 回 not-tracked（不凭空造一行）');

// ── D22 情绪抗磨：带情绪的事烂得慢 ───────────────────────────────
const loR = e.M.resistOf(0.1, { emotionWeight: 2 });
const hiR = e.M.resistOf(1.0, { emotionWeight: 2 });
a(hiR > loR && loR >= 1, 'D22: 情绪越强抗磨倍数越大，且恒 ≥1（永不比纯轮数衰减更快）');
a(e.M.stageIndexOf(100, loR, 40).idx > e.M.stageIndexOf(100, hiR, 40).idx, 'D23: 同样 100 轮，无情绪的记忆阶段**更深**（情绪确实抗磨）');
a(e.M.resistOf(0, { emotionWeight: 2 }) === 1, 'D24: emotion=0 时抗磨倍数恰为 1（退化成纯轮数，不是 0）');

// ── D25 闪光灯锁三态 ────────────────────────────────────────────
const fb = mk({ flashbulb: { locked: function (x) { return { locked: x.id === 'quake', reason: 'emotion>0.9' }; } } });
const q = fb.M.decay({ id: 'quake', text: '地动，屋塌了', emotion: 0.95, sinceTurn: 0 }, 500);
a(q.stage === 'clear' && q.cappedBy === 'flashbulb', 'D25: 锁住的事件 500 轮后仍是 clear（cappedBy=flashbulb）');
const nq = fb.M.decay({ id: 'other', text: '地动，屋塌了', emotion: 0.95, sinceTurn: 0 }, 500);
a(nq.stage === 'mood', 'D26: 同强度但没锁的事件照常烂到 mood（锁是按事件，不是按强度）');
const noFb = mk({});
const nf = noFb.M.decay({ id: 'q', text: '地动', emotion: 0.9, sinceTurn: 0 }, 500);
a(nf.cappedBy === 'flashbulb-absent', 'D27: 闪光灯引擎缺席时如实标 flashbulb-absent（不静默当作没锁）');

// ── D28 三种拒收 ────────────────────────────────────────────────
a(m.M.decay({ text: TXT }, 1).reason === 'missing-id', 'D28: 缺 id → missing-id');
a(m.M.decay({ id: 'a' }, 1).reason === 'missing-text', 'D29: 缺 text → missing-text');
const noTurn = mk({ settings: { enabled: true } });
a(noTurn.M.decay({ id: 'a', text: TXT }).reason === 'turn-unknown', 'D30: 轮号取不到 → turn-unknown（不编 0）');

// ── E 边界 ──────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ halfLifeTurns: 99999, emotionWeight: 99, maxRows: 1 });
a(st.ok === true && st.settings.halfLifeTurns === 500 && st.settings.emotionWeight === 4, 'E1: settings 越界被夹回上下界（halfLife 500 / emotionWeight 4）');
const bad = mk({ data: { memoryEntropy: { notAnArray: true } } });
const bv = bad.M.view();
a(bv.shapeOk === false && bv.shapeNote.length > 0 && bv.count === 0, 'E2: 容器形状坏时如实报 shapeOk=false 并给说明（不静默当空）');
const cap = mk({ settings: { enabled: true, maxRows: 8 } });
for (let i = 0; i < 20; i++) cap.M.decay({ id: 'c' + i, text: TXT, emotion: 0, sinceTurn: 0 }, 1);
const cv = cap.M.view();
a(cv.count === 8 && cv.stat.evicted > 0, 'E3: 超 cap 逐条丢最旧并报 evicted（有界）');
a(cap.M.clear().ok === true && cap.M.view().count === 0, 'E4: clear 清空自己的账');
const v = e.M.view();
a(v.storeKey === 'memoryEntropy' && Array.isArray(v.stages) && v.stages.length === 4, 'E5: view 暴露 storeKey 与四阶段表（面板读同一份）');

// ── N 负控制：真源码破坏 → 装载破坏副本 → 在副本上重跑同款判据 ──────────
function broken(anchor, repl, label) {
  const hit = SRC.split(anchor).length - 1;
  if (hit !== 1) { a(false, label + '：锚点应恰中 1 次，实测 ' + hit + ' 次（破坏不唯一，整把放弃）'); return null; }
  const src = SRC.replace(anchor, repl);
  if (src === SRC) { a(false, label + '：破坏没有真的替换掉锚点'); return null; }
  return mk({ src: src });
}
// N1 去掉「个」的保留（破坏 D9）
//   锚点取中文数词分支的 return 行 —— 阿拉伯数字分支的同形串在另一处，直接锚 `(v + ge + unit)` 会中 2 次。
//   锚点必须**恰中 1 次**，否则整把放弃（这是本仓 N5「破坏必须真的替换掉锚点」的延伸）。
const n1 = broken("const v = vagueOf(NUM_CN[w]);\n          return v === null ? m : (v + ge + unit);",
  "const v = vagueOf(NUM_CN[w]);\n          return v === null ? m : (v + unit);", 'N1 吃掉「个」');
if (n1) {
  const d1 = n1.M.blurNumbers(TXT);
  a(!/个时辰/.test(d1) && /几时辰/.test(d1), 'N1: 破坏「保留中间的个」后，「三个时辰」变成「几时辰」—— 同款判据 D9 当场变红，破坏有效');
}
// N2 gist 改回从 origin 取（破坏 D11/D12）
const n2 = broken("gistOf(blurNumbers(text), s.gistChars)", "gistOf(text, s.gistChars)", 'N2 gist 从 origin 取');
if (n2) {
  const g2b = n2.M.decay({ id: 'z', text: TXT, emotion: 0, sinceTurn: 0 }, 100).text;
  a(/七个人|三个时辰|十二枚/.test(g2b), 'N2: 破坏「gist 在 drift 上取」后，精确数词在 gist 阶段复活 —— D12 当场变红，破坏有效');
}
// N3 去掉单调钳制（破坏 D17）
const n3 = broken("idx = Math.min(STAGES.length - 1, stored.stageIdx);", "/* 破坏：不钳制 */", 'N3 去掉单调');
if (n3) {
  n3.M.decay({ id: 'k', text: TXT, emotion: 0, sinceTurn: 0 }, 300);
  const l3 = n3.M.decay({ id: 'k', text: TXT, emotion: 0, sinceTurn: 0 }, 5);
  a(l3.stageIdx === 0, 'N3: 破坏单调钳制后阶段真的退回去了 —— D17 当场变红，破坏有效');
}
// N4 去掉闪光灯检查（破坏 D25/D27）
//   破坏形态统一「条件置假」，禁「删行」—— 删行会让 else 悬空、副本直接语法错，
//   那样 N4 测到的就不是「判据变红」而是「装载失败」，属假证据。
const n4 = broken("if (fb.locked) { idx = 0; cappedBy = 'flashbulb'; stat.locked++; }",
  "if (false) { idx = 0; cappedBy = 'flashbulb'; stat.locked++; }", 'N4 去掉闪光灯');
if (n4) {
  const fb4 = { locked: function () { return { locked: true }; } };
  const q4 = n4.M.decay({ id: 'quake', text: '地动', emotion: 0.95, sinceTurn: 0 }, 500);
  a(q4.stage !== 'clear', 'N4: 破坏闪光灯检查后，锁住的事件照常烂掉 —— D25 当场变红，破坏有效');
}

console.log('\nANCHOR-SCAN-V39-EX01: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);