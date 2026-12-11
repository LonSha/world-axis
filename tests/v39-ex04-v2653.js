#!/usr/bin/env node
// WorldAxis tests/v39-ex04-v2653.js (v2.653.0) — EXV39-04 闪光灯锁专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `memory-entropy`（01）在 flashbulbOf() 里**早就假定本台存在**，此前无人提供，
//   于是 01 只能如实记 cappedBy:'flashbulb-absent'（module-cycle-gate 的
//   「flashbulbLock 读了无人提供」就是这条缺口的现场证据，不是误报）。
//   本锁咬的四种假绿：
//     ① 什么都锁（不看阈值）—— 那等于把 01 整台废掉，所有记忆都停在 clear；
//     ② 锁会自动解除（随时间/随轮号失效）—— 那就不叫「定影」；
//     ③ 能静默解锁（revoke 不写谁、不写为什么）；
//     ④ 锁了却改文本（本台只回答「要不要烂」，一个字的文本都不该变）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/flashbulb-lock.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const ME_SRC = fs.readFileSync(path.join(BASE, 'engines/memory-entropy.js'), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
console.log('=== v39-ex04-v2653: EXV39-04 闪光灯锁 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.flashbulbLock') >= 0, 'A1: 引擎自述命名空间 WA.flashbulbLock');
a(SRC.indexOf("registerModule('engines/flashbulb-lock.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/flashbulb-lock.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/flashbulb-lock.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/flashbulb-lock.js': 'flashbulbLock'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(SRC.indexOf('enabled: false') >= 0, 'A7: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'flashbulbLock'") >= 0, 'A8: 只写一个 store 键 flashbulbLock');
// A9：本台是 01 的 owner —— 01 必须真的问它（读口名字与形状要一致）
a(ME_SRC.indexOf('WA.flashbulbLock') >= 0 && ME_SRC.indexOf('.locked(') >= 0,
  'A9: memory-entropy（01）真的问本台的 locked() —— 本台是它的 owner');
a(ME_SRC.indexOf('flashbulb-absent') >= 0, 'A10: 01 保留了 owner 缺席时的如实码 flashbulb-absent');
// A11：装载顺序 —— 提供者必须在读者之前
const idxFlash = IDX.indexOf("'engines/flashbulb-lock.js'");
const idxEntropy = IDX.indexOf("'engines/memory-entropy.js'");
a(idxFlash >= 0 && idxEntropy >= 0 && idxFlash < idxEntropy,
  'A11: index.js 里 flashbulb-lock 排在 memory-entropy **之前**（提供者在前）');
a(SRC.indexOf('WA.memoryEntropy') < 0, 'A12: 本台不读 01（单向依赖：01 问 04，04 不问 01）');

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
  if (o.clock) ctx.WorldAxis.clock = o.clock;
  vm.createContext(ctx);
  vm.runInContext(o.src || SRC, ctx);
  return { M: ctx.WorldAxis.flashbulbLock, data: data, ctx: ctx };
}
const T = '那一夜的雨声，我到现在还记得。';

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.lock({ id: 'a', text: T, emotion: 1 }, 1).reason === 'disabled', 'D1: 关闭时 lock 回 disabled');
a(off.M.locked({ id: 'a' }).locked === false, 'D2: 关闭时 locked 回 false（不误报「锁着」）');
a(off.data.flashbulbLock === undefined, 'D3: 关闭时零 store 写');

// ── D4 阈值是分界线（核心 ①）───────────────────────────────────
const e = mk({});
const hi = e.M.lock({ id: 'hi', text: T, emotion: 0.95 }, 3);
a(hi.ok === true && hi.locked === true, 'D4: 情绪 0.95 ≥ 阈值 0.85 ⇒ 锁上');
const lo = e.M.lock({ id: 'lo', text: T, emotion: 0.4 }, 3);
a(lo.ok === false && lo.reason === 'below-threshold', 'D5: 情绪 0.4 < 阈值 ⇒ below-threshold（不越权锁）');
a(e.M.locked({ id: 'lo' }).locked === false, 'D6: 未锁的那条 locked() 回 false（不误报）');
a(lo.emotion === 0.4 && lo.threshold === 0.85, 'D7: 拒收回执如实报 emotion 与 threshold（调用方知道自己差多少）');
const edge = e.M.lock({ id: 'edge', text: T, emotion: 0.85 }, 3);
a(edge.locked === true, 'D8: 恰好等于阈值 ⇒ 锁（≥ 不是 >，边界不模糊）');

// ── D9 阈值可调，且调完立刻生效 ─────────────────────────────────
const tunable = mk({});
tunable.M.setSettings({ threshold: 0.6 });
a(tunable.M.lock({ id: 'x', text: T, emotion: 0.65 }, 1).locked === true,
  'D9: 阈值调到 0.6 后，情绪 0.65 能锁上（设置真的被读）');
const strict = mk({});
strict.M.setSettings({ threshold: 1 });
a(strict.M.lock({ id: 'x', text: T, emotion: 0.99 }, 1).reason === 'below-threshold',
  'D10: 阈值调到 1 后，0.99 锁不上（上限不是摆设）');

// ── D11 永久（核心 ②）──────────────────────────────────────────
const perm = mk({});
perm.M.lock({ id: 'p', text: T, emotion: 0.9 }, 1);
let stillLocked = true;
[10, 100, 1000, 100000].forEach(function (t) {
  if (perm.M.locked({ id: 'p' }).locked !== true) stillLocked = false;
});
a(stillLocked, 'D11: 锁定后不论问到多晚都仍锁着（locked() 不看轮号）');
a(perm.M.locked({ id: 'p' }).reason === 'locked', 'D12: 锁着时 reason 是 locked（不是 ok/true 之类含糊话）');

// ── D13 可推翻但必须留据（核心 ③）──────────────────────────────
const rv = mk({});
rv.M.lock({ id: 'r', text: T, emotion: 0.9 }, 1);
a(rv.M.revoke({ id: 'r' }).reason === 'missing-by', 'D13: revoke 缺 by ⇒ missing-by（不许静默解锁）');
a(rv.M.revoke({ id: 'r', by: '林九' }).reason === 'missing-why', 'D14: revoke 缺 why ⇒ missing-why');
a(rv.M.locked({ id: 'r' }).locked === true, 'D15: 两次拒收之后，那条**仍然锁着**（拒收不是解锁）');
const okR = rv.M.revoke({ id: 'r', by: '林九', why: '他自己想起来那天在下雨，整夜没停' });
a(okR.ok === true && okR.reason === 'revoked', 'D16: 给全 by+why 才真的推翻');
a(rv.M.locked({ id: 'r' }).locked === false && rv.M.locked({ id: 'r' }).reason === 'revoked',
  'D17: 推翻后 locked() 回 false 且 reason=revoked（与「没登记过」区分开）');
const row = (rv.data.flashbulbLock || []).filter(function (x) { return x.id === 'r'; })[0];
a(row && row.revoke && row.revoke.by === '林九' && row.revoke.why.length > 0,
  'D18: 推翻理由落到账上（谁、为什么，都可回看）');
a(rv.M.revoke({ id: 'r', by: '林九', why: '再说一次' }).reason === 'already-revoked',
  'D19: 重复推翻 ⇒ already-revoked（不重复记账）');

// ── D20 原话永存 / 不改文本（核心 ④）───────────────────────────
const keep = mk({});
keep.M.lock({ id: 'k', text: T, emotion: 0.9 }, 1);
const kAgain = keep.M.lock({ id: 'k', text: '完全不同的另一句话', emotion: 0.95 }, 9);
a(kAgain.origin === T, 'D20: 第二次用新 text 登记，origin 仍是第一次的原话（永存）');
a(kAgain.already === true, 'D21: 已锁过的再锁 ⇒ already=true（如实报「本来就在」）');
const kv = keep.M.view();
a(kv.locked === 1 && kv.revoked === 0, 'D22: view 把锁着/已推翻分开计（' + kv.locked + '/' + kv.revoked + '）');
a(SRC.indexOf('moodWord') < 0 && SRC.indexOf('blurNumbers') < 0,
  'D23: 本台不产出任何降质文本（不模糊数字、不给感受词）——它只回答要不要烂');

// ── D24 空态四分 ────────────────────────────────────────────────
const empty = mk({});
a(empty.M.locked({ id: 'nope' }).reason === 'not-tracked', 'D24: 没登记过 ⇒ not-tracked');
a(empty.M.locked({}).reason === 'missing-id', 'D25: 没给 id ⇒ missing-id');
a(mk({ settings: { enabled: false } }).M.locked({ id: 'a' }).reason !== 'not-tracked',
  'D26: 「关着」与「没登记过」是两句话（不是同一个 reason）');

// ── D27 拒收码 ─────────────────────────────────────────────────
const rr = mk({});
a(rr.M.lock({ text: T, emotion: 1 }, 1).reason === 'missing-id', 'D27: lock 缺 id ⇒ missing-id');
a(rr.M.lock({ id: 'a', emotion: 1 }, 1).reason === 'missing-text', 'D28: lock 缺 text ⇒ missing-text');
a(rr.M.revoke({ by: 'x', why: 'y' }).reason === 'missing-id', 'D29: revoke 缺 id ⇒ missing-id');
a(rr.M.revoke({ id: 'zzz', by: 'x', why: 'y' }).reason === 'not-tracked', 'D30: revoke 未登记的 id ⇒ not-tracked');

// ── D31 与 01 的联动（真跑）─────────────────────────────────────
//  这是本锁最要紧的一组：**同一句话、同样的轮数，锁上之后 01 不许让它烂**。
//  它不是「04 自己说锁了」，而是「01 读了 04 之后行为真的变了」。
function mkBoth(opt) {
  const o = opt || {};
  const data = o.data || {};
  const ctx = { console: { log() {} }, Date };
  ctx.window = ctx;
  const sb = {
    read: function () { return { enabled: true }; },
    normalize: function (reg, v) { return Object.assign({}, v); },
    saveOrThrow: function () {}
  };
  ctx.WorldAxis = { settingsBus: sb, store: { get: function () { return data; }, transact: function (fn) { fn(data); return { ok: true }; } } };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);                                        // 先装 04（提供者）
  vm.runInContext(fs.readFileSync(path.join(BASE, 'engines/memory-entropy.js'), 'utf8'), ctx); // 再装 01
  return { FB: ctx.WorldAxis.flashbulbLock, ME: ctx.WorldAxis.memoryEntropy, data: data, ctx: ctx };
}
const both = mkBoth({});
const O = '三年前那个雪夜，他母亲在门口等了他四个时辰。';
// 同一句话、同样 400 轮（远超半衰期 40 的十倍）：
const unlockedRun = both.ME.decay({ id: 'mc1', text: O, emotion: 0.2, sinceTurn: 0 }, 400);
// 先锁上再跑同样的推演：
both.FB.lock({ id: 'mc2', text: O, emotion: 0.95 }, 0);
const lockedRun = both.ME.decay({ id: 'mc2', text: O, emotion: 0.95, sinceTurn: 0 }, 400);
a(both.FB.locked({ id: 'mc2' }).locked === true, 'D31: 前置条件成立：mc2 确实锁着');
a(unlockedRun.stageIdx > 0, 'D32: 没锁的那条 400 轮后真的烂了（stage=' + unlockedRun.stage + '，不是恒 clear）');
a(lockedRun.stageIdx === 0 && lockedRun.stage === 'clear',
  'D33: 锁住的那条 400 轮后**仍是 clear**（01 读了 04，真的没让它烂）');
a(lockedRun.cappedBy === 'flashbulb', 'D34: 01 如实报 cappedBy=flashbulb（谁拦的，说得出来）');
a(lockedRun.text === O, 'D35: 锁住的那条文本与原话逐字相同（连数字都没模糊）');
// 反证：同一个 id 解锁后再跑同样轮数 ⇒ 立刻开始烂（证明 D33 是锁造成的，不是别的）
both.FB.revoke({ id: 'mc2', by: '林九', why: '他后来把那晚的细节全忘了，只剩一句「等过」' });
const afterRevoke = both.ME.decay({ id: 'mc2', text: O, emotion: 0.95, sinceTurn: 0 }, 400);
a(afterRevoke.stageIdx > 0, 'D36: 解锁后同一 id 同样 400 轮立刻开始烂（stage=' + afterRevoke.stage +
  '）—— 证明 D33 是锁造成的，不是轮数或别的因素');
// 但 01 的单调纪律仍生效：它已经烂到高档了就不会自己回退（解锁是「允许继续烂」，不是「倒回去」）
a(afterRevoke.cappedBy !== 'monotonic', 'D37: 解锁后不是靠单调钳制在硬撑（cappedBy=' + afterRevoke.cappedBy + '）');

// ── E 边界 ─────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ threshold: 99, maxRows: 9999 });
a(st.ok === true && st.settings.threshold === 1 && st.settings.maxRows === 256,
  'E1: settings 越界夹回（threshold 1 / maxRows 256）');
const bad = mk({ data: { flashbulbLock: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 flashbulbLock 不是数组时 shapeOk=false 且有说明（不静默当空）');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.lock({ id: 'a', text: T, emotion: 1 }, 1);
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.lock({ id: 'a', text: T, emotion: 1 }, 1);
a(clr.M.clear().ok === true && clr.M.view().count === 0, 'E4: clear 清空且 view 立刻反映');
const noClock = mk({});
a(noClock.M.lock({ id: 'nc', text: T, emotion: 1 }).turn === null,
  'E5: 没给轮号 ⇒ turn=null（不编 0：编 0 等于说「刚发生」）');

// T39-time-inputs: unknown is not zero; supplied finite numeric values remain valid.
[undefined, null, '', '   ', false, true, [], {}, NaN, Infinity, 'later', Symbol('unknown')].forEach(function (value, i) {
  const env = mk({});
  const got = env.M.lock({ id: 'time-' + i, text: T, emotion: 1 }, value);
  a(got.ok === true && got.turn === null && env.data.flashbulbLock[0].turn === null, 'T39: unknown turn keeps its missing-time boundary (' + i + ')');
});
[0, 12, '12', -1].forEach(function (value) {
  const got = mk({}).M.lock({ id: 'known', text: T, emotion: 1 }, value);
  a(got.ok === true && got.turn === Number(value), 'T39: explicit turn retained ' + value);
});
a(SRC.indexOf('WA.clock.' + 'turn') < 0, 'T39: nonexistent clock turn interface removed');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 去掉阈值判断（什么都锁）—— D5/D6 应当当场变红
const n1src = broken(
  'if (emotion < thr) {',
  'if (false) {',
  'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  const r = nb.M.lock({ id: 'lo', text: T, emotion: 0.4 }, 3);
  a(r.ok === true && r.locked === true,
    'N1: 去掉阈值判断后，情绪 0.4 也被锁上 —— D5 当场变红，破坏有效');
  // 反证：真引擎上同样输入是 below-threshold
  const nc = mk({});
  a(nc.M.lock({ id: 'lo', text: T, emotion: 0.4 }, 3).reason === 'below-threshold',
    'N1-反证: 真引擎上情绪 0.4 回 below-threshold —— 破坏与真值的差异是真的');
}

// N2 让 revoke 不必给 by —— D13 应当当场变红
const n2src = broken(
  'if (!by) { stat.refused++; stat.lastReason = \'missing-by\'; return { ok: false, reason: \'missing-by\' }; }',
  'if (false) { return { ok: false, reason: \'missing-by\' }; }',
  'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  nb.M.lock({ id: 'r', text: T, emotion: 0.9 }, 1);
  a(nb.M.revoke({ id: 'r', why: '随便' }).ok === true,
    'N2: 去掉 by 必填后，只给 why 也能解锁 —— D13 当场变红，破坏有效');
  const nc = mk({});
  nc.M.lock({ id: 'r', text: T, emotion: 0.9 }, 1);
  a(nc.M.revoke({ id: 'r', why: '随便' }).reason === 'missing-by',
    'N2-反证: 真引擎上只给 why 回 missing-by —— 破坏与真值的差异是真的');
}

// N3 让 locked() 也不看 locked 字段（一律回 true）—— D6/D27 应当当场变红
const n3src = broken(
  "if (row.locked !== true) return { ok: true, locked: false, reason: 'revoked' };",
  "if (row.locked !== true) return { ok: true, locked: true, reason: 'locked' };",
  'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  nb.M.lock({ id: 'r', text: T, emotion: 0.9 }, 1);
  nb.M.revoke({ id: 'r', by: '林九', why: '他想起来了' });
  a(nb.M.locked({ id: 'r' }).locked === true,
    'N3: 让 locked() 不看锁定字段后，已推翻的仍回 locked:true —— D17 当场变红，破坏有效');
  const nc = mk({});
  nc.M.lock({ id: 'r', text: T, emotion: 0.9 }, 1);
  nc.M.revoke({ id: 'r', by: '林九', why: '他想起来了' });
  a(nc.M.locked({ id: 'r' }).locked === false,
    'N3-反证: 真引擎上推翻后回 locked:false —— 破坏与真值的差异是真的');
}

// N4 让 01 不问 04（破坏联动的**上游**半边，做在 01 的源码上）—— D33 应当当场变红
//   这是唯一一条「破坏另一台」的负控制：本锁要证明的不是「04 说自己锁了」，
//   而是「01 读了 04 之后行为真的变了」。若不破坏 01，D33 测到的就只是 04 的自述。
const meSrc = fs.readFileSync(path.join(BASE, 'engines/memory-entropy.js'), 'utf8');
const ANCHOR = "if (fb.locked) { idx = 0; cappedBy = 'flashbulb'; stat.locked++; }";
const n4me = meSrc.replace(ANCHOR, "if (false) { idx = 0; cappedBy = 'flashbulb'; stat.locked++; }");
if (n4me === meSrc) {
  a(false, 'N4 锚点未命中（破坏未生效，本项作废）');
} else {
  const data = { enabled: true };
  const ctx = { console: { log() {} }, Date };
  ctx.window = ctx;
  ctx.WorldAxis = { settingsBus: { read: function () { return { enabled: true }; }, normalize: function (r, v) { return Object.assign({}, v); }, saveOrThrow: function () {} },
    store: { get: function () { return data; }, transact: function (fn) { fn(data); return { ok: true }; } } };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  vm.runInContext(n4me, ctx);
  ctx.WorldAxis.flashbulbLock.lock({ id: 'mc2', text: O, emotion: 0.95 }, 0);
  const r = ctx.WorldAxis.memoryEntropy.decay({ id: 'mc2', text: O, emotion: 0.95, sinceTurn: 0 }, 400);
  a(ctx.WorldAxis.flashbulbLock.locked({ id: 'mc2' }).locked === true,
    'N4: 前置条件成立：mc2 仍锁着（破坏的是 01 的反应，不是锁本身）');
  a(r.stageIdx > 0 && r.stage !== 'clear',
    'N4: 让 01 不问 04 后，锁住的记忆照常烂（stage=' + r.stage + '）—— D33 当场变红，破坏有效');
}

console.log('\nV39-EX04: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);