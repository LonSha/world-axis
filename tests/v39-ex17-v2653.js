#!/usr/bin/env node
// WorldAxis tests/v39-ex17-v2653.js (v2.653.0) — EXV39-17 空档填充专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `interlude-tick` 要有 tick、`offline-tick` 要有玩家回来、`elsewhere` 要有名有姓 ——
//   都要**一个触发**。缺的是：**正文什么都没提的那段时间，世界在做什么。**
//   本锁咬的六种假绿：
//     ① 空档可以为空（「三天过去了，一切如常」—— 那段时间等于被抹掉）；
//     ② 空档可以无限塞（小事太多写成流水账）；
//     ③ 大事能偷渡进空档（把「主角杀了国师」当小事件填进去）；
//     ④ 负的空档时长也接受；
//     ⑤ 目标件数不算（只报「填了几件」，不报「该有几件」）；
//     ⑥ 覆盖度不可核（只给结论不给分子分母）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/idle-fill.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
console.log('=== v39-ex17-v2653: EXV39-17 空档填充 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.idleFill') >= 0, 'A1: 引擎自述命名空间 WA.idleFill');
a(SRC.indexOf("registerModule('engines/idle-fill.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/idle-fill.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/idle-fill.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/idle-fill.js': 'idleFill'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('idleFill:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'idleFill'") >= 0, 'A9: 只写一个 store 键 idleFill');
a(SRC.indexOf('WA.interludeTick') < 0 && SRC.indexOf('WA.offlineTick') < 0 && SRC.indexOf('WA.elsewhere') < 0,
  'A10: 不读 interlude-tick / offline-tick / elsewhere（那三台都要触发，本台管没人要求的那段）');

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
  return { M: ctx.WorldAxis.idleFill, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.open({ scene: 's', gapHours: 12 }).reason === 'disabled', 'D1: 关闭时 open 回 disabled');
a(off.M.fill({ slot: 's', what: 'w' }).reason === 'disabled', 'D2: 关闭时 fill 回 disabled');
a(off.M.close({ slot: 's' }).reason === 'disabled', 'D3: 关闭时 close 回 disabled');
a(off.data.idleFill === undefined, 'D4: 关闭时零 store 写');

// ── D5 目标件数（核心 ⑤）──────────────────────────────────────
const e = mk({});
const tg = e.M.targetOf;
a(tg(6, { hoursPerEvent: 6 }) === 1, 'D5: 6 小时 ⇒ 1 件（每 6 小时一件）');
a(tg(12, { hoursPerEvent: 6 }) === 2, 'D6: 12 小时 ⇒ 2 件');
a(tg(24, { hoursPerEvent: 6 }) === 4, 'D7: 24 小时 ⇒ 4 件');
a(tg(72, { hoursPerEvent: 6 }) === 12, 'D8: 三天（72 小时）⇒ 12 件');
a(tg(0, { hoursPerEvent: 6 }) === 1, 'D9: 零小时 ⇒ 最少 1 件（不许为零）');
a(tg(7, { hoursPerEvent: 6 }) === 2, 'D10: 7 小时 ⇒ 2 件（向上取整）');
a(tg(72, { hoursPerEvent: 12 }) === 6, 'D11: 参数改 12 小时后 ⇒ 6 件（参数真的生效）');

// ── D12 开空档 ─────────────────────────────────────────────────
const m = mk({});
const o1 = m.M.open({ scene: '城', slot: 'gap1', gapHours: 72 });
a(o1.ok === true && o1.target === 12, 'D12: 三天空档 ⇒ 目标 12 件');
a(o1.filled === 0 && o1.remaining === 12, 'D13: 初始 0 件 / 差 12 件');

// ── D14 填小事 ─────────────────────────────────────────────────
const f1 = m.M.fill({ slot: 'gap1', what: '下了一场雨', scale: 'minor' });
a(f1.ok === true && f1.filled === 1, 'D14: 填一件 ⇒ 1 件');
a(f1.remaining === 11 && f1.enough === false, 'D15: 还差 11 件（enough=false）');
const f2 = m.M.fill({ slot: 'gap1', what: '巷口吵了一架', scale: 'tiny' });
a(f2.filled === 2, 'D16: 再填一件 tiny ⇒ 2 件');
a(f2.scale === 'tiny', 'D17: 规模如实记下（' + f2.scale + '）');

// ── D18 大事不许偷渡（核心 ③）────────────────────────────────
const big = m.M.fill({ slot: 'gap1', what: '主角杀了国师', scale: 'major' });
a(big.reason === 'bad-scale', 'D18: 大事传 major ⇒ bad-scale');
a(big.allowed.length === 2 && big.allowed.join(',') === 'tiny,minor',
  'D19: 拒收回执只列 tiny/minor（' + big.allowed.join('/') + '）');
a(big.note.indexOf('elsewhere') >= 0, 'D20: 说明里指路「大事请走 elsewhere / interlude-tick」');
a(m.M.check({ slot: 'gap1' }).filled === 2, 'D21: 拒收后件数未变（2）');

// ── D22 不许过量（核心 ②）────────────────────────────────────
const cap = mk({});
cap.M.open({ scene: 's', slot: 'c1', gapHours: 6 });   // target 1, overBudget 2 ⇒ 上限 2
const c1 = cap.M.fill({ slot: 'c1', what: 'a', scale: 'minor' });
const c2 = cap.M.fill({ slot: 'c1', what: 'b', scale: 'minor' });
const c3 = cap.M.fill({ slot: 'c1', what: 'c', scale: 'minor' });
a(c1.ok === true && c2.ok === true, 'D22: 目标 1 件时填 2 件仍可（上限 = ceil(1×2) = 2）');
a(c3.reason === 'over-filled', 'D23: 第 3 件 ⇒ over-filled（' + c3.filled + ' 件 / 目标 ' + c3.target + '）');
a(c3.cap === 2, 'D24: 拒收回执报出上限 2');
a(c3.note.indexOf('流水账') >= 0, 'D25: 说明里点明「会把空档写成流水账」');

// ── D26 close 报空档（核心 ①）─────────────────────────────────
const emp = mk({});
emp.M.open({ scene: 's', slot: 'e1', gapHours: 72 });
const ce = emp.M.close({ slot: 'e1' });
a(ce.ok === true && ce.empty === true, 'D26: 一件没填就收束 ⇒ empty=true');
a(ce.verdict === '这段时间不存在', 'D27: 判定「这段时间不存在」（' + ce.verdict + '）');
a(ce.note.indexOf('三天过去了，一切如常') >= 0, 'D28: 说明里点出那句最典型的话');
const thin = mk({});
thin.M.open({ scene: 's', slot: 't1', gapHours: 72 });   // target 12
thin.M.fill({ slot: 't1', what: 'a', scale: 'minor' });
const ct = thin.M.close({ slot: 't1' });
a(ct.empty === false && ct.enough === false, 'D29: 只填 1 件 / 目标 12 ⇒ 不空但不够');
a(ct.verdict === '偏薄', 'D30: 判定「偏薄」（' + ct.verdict + '）');
a(ct.missing === 11, 'D31: 如实报差 11 件（' + ct.missing + '）');

// ── D32 够了 ──────────────────────────────────────────────────
const full = mk({});
full.M.open({ scene: 's', slot: 'f1', gapHours: 6 });   // target 1
full.M.fill({ slot: 'f1', what: 'a', scale: 'minor' });
const cf = full.M.close({ slot: 'f1' });
a(cf.enough === true && cf.verdict === '够了', 'D32: 1 件即够 ⇒ 「够了」');

// ── D33 收束后不许再填 ────────────────────────────────────────
a(full.M.fill({ slot: 'f1', what: 'b' }).reason === 'already-closed', 'D33: 收束后再填 ⇒ already-closed');
a(full.M.close({ slot: 'f1' }).reason === 'already-closed', 'D34: 重复收束 ⇒ already-closed');

// ── D35 拒收码 ────────────────────────────────────────────────
const rr = mk({});
a(rr.M.open({ gapHours: 6 }).reason === 'missing-scene', 'D35: 开空档缺 scene ⇒ missing-scene');
a(rr.M.open({ scene: 's', gapHours: -1 }).reason === 'bad-gap', 'D36: 负时长 ⇒ bad-gap（核心 ④）');
a(rr.M.open({ scene: 's', gapHours: 'later' }).reason === 'bad-gap', 'D37: 时长不可信 ⇒ bad-gap');
a(rr.M.fill({ what: 'w' }).reason === 'missing-slot', 'D38: 填事缺 slot ⇒ missing-slot');
rr.M.open({ scene: 's', slot: 'q', gapHours: 6 });
a(rr.M.fill({ slot: 'q' }).reason === 'missing-what', 'D39: 填事缺 what ⇒ missing-what（本台不生成事件）');
a(rr.M.fill({ slot: 'zzz', what: 'w' }).reason === 'not-tracked', 'D40: 填没开的空档 ⇒ not-tracked');
a(rr.M.close({ slot: 'zzz' }).reason === 'not-tracked', 'D41: 收没开的空档 ⇒ not-tracked');

// ── D42 有界 ──────────────────────────────────────────────────
const capS = mk({});
capS.M.setSettings({ maxSlots: 4 });
['a', 'b', 'c', 'd'].forEach(function (k) { capS.M.open({ scene: 's', slot: k, gapHours: 6 }); });
const overS = capS.M.open({ scene: 's', slot: 'e', gapHours: 6 });
a(overS.reason === 'too-many-slots', 'D42: 空档数超上限 ⇒ too-many-slots（' + overS.cap + '/' + overS.got + '）');

// ── D43 覆盖度可核（核心 ⑥）──────────────────────────────────
const cov = mk({});
cov.M.open({ scene: 's', slot: 'v1', gapHours: 24 });   // target 4
cov.M.fill({ slot: 'v1', what: 'a' });
cov.M.fill({ slot: 'v1', what: 'b' });
cov.M.open({ scene: 's', slot: 'v2', gapHours: 12 });   // target 2
cov.M.fill({ slot: 'v2', what: 'c' });
cov.M.open({ scene: 's', slot: 'v3', gapHours: 6 });    // target 1，空
const v = cov.M.view();
a(v.slots === 3 && v.filled === 3, 'D43: view 报 3 段 / 共填 3 件（' + v.slots + '/' + v.filled + '）');
a(v.targets === 7, 'D44: 目标合计 7 件（4+2+1）—— 分子分母都给出');
a(v.coverage === 0.43, 'D45: 覆盖度 3/7 = 0.43（' + v.coverage + '）');
a(v.empty === 1, 'D46: 报出 1 段完全为空（' + v.empty + '）');
a(v.scales.length === 2, 'D47: view 暴露 2 档小事规模');
a(v.storeKey === 'idleFill', 'D48: view 暴露 storeKey');

// ── E 边界 ────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ hoursPerEvent: 9999, maxSlots: 9999, maxLogs: 9999, overBudget: 99 });
a(st.ok === true && st.settings.hoursPerEvent === 48 && st.settings.maxSlots === 128
  && st.settings.maxLogs === 64 && st.settings.overBudget === 5,
  'E1: settings 越界夹回（48 / 128 / 64 / 5）');
const bad = mk({ data: { idleFill: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 idleFill 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.open({ scene: 's', gapHours: 6 });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.open({ scene: 's', gapHours: 6 });
a(clr.M.clear().ok === true && clr.M.view().slots === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 让目标件数恒为 0（空档永远「够」）—— D6~D11/D22/D23 应当当场变红
const n1src = broken('return Math.max(1, Math.ceil(h / per));', 'return 0;', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  a(nb.M.targetOf(72, { hoursPerEvent: 6 }) === 0,
    'N1: 破坏后三天空档的目标件数是 0 —— D8 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.targetOf(72, { hoursPerEvent: 6 }) === 12,
    'N1-反证: 真引擎上是 12 —— 破坏与真值的差异是真的');
}

// N2 让过量不拦 —— D23 应当当场变红
const n2src = broken('if (items.length >= Math.ceil(target * budget)) {', 'if (false) {', 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  nb.M.open({ scene: 's', slot: 'c1', gapHours: 6 });
  for (let i = 0; i < 5; i++) nb.M.fill({ slot: 'c1', what: 'x' + i, scale: 'minor' });
  a(nb.M.check({ slot: 'c1' }).filled === 5,
    'N2: 破坏后往目标 1 件的空档里塞了 5 件 —— D23 当场变红，破坏有效');
  const nc = mk({});
  nc.M.open({ scene: 's', slot: 'c1', gapHours: 6 });
  for (let i = 0; i < 5; i++) nc.M.fill({ slot: 'c1', what: 'x' + i, scale: 'minor' });
  a(nc.M.check({ slot: 'c1' }).filled === 2, 'N2-反证: 真引擎上被压在 2 件 —— 破坏与真值的差异是真的');
}

// N3 让大事也能进空档 —— D18 应当当场变红
const n3src = broken('if (weight === undefined) {', 'if (false) {', 'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  nb.M.open({ scene: 's', slot: 'q', gapHours: 6 });
  const r0 = nb.M.fill({ slot: 'q', what: '主角杀了国师', scale: 'major' });
  a(r0.ok === true, 'N3: 破坏后大事（major）也能偷渡进空档 —— D18 当场变红，破坏有效');
  const nc = mk({});
  nc.M.open({ scene: 's', slot: 'q', gapHours: 6 });
  a(nc.M.fill({ slot: 'q', what: '主角杀了国师', scale: 'major' }).reason === 'bad-scale',
    'N3-反证: 真引擎回 bad-scale —— 破坏与真值的差异是真的');
}

// N4 让空档可以为空且不报 —— D26/D27 应当当场变红
const n4src = broken("verdict: empty ? '这段时间不存在' : (enough ? '够了' : '偏薄'),",
  "verdict: enough ? '够了' : '偏薄',", 'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  nb.M.open({ scene: 's', slot: 'e1', gapHours: 72 });
  const r0 = nb.M.close({ slot: 'e1' });
  a(r0.empty === true && r0.verdict === '偏薄',
    'N4: 破坏后空的空档被误判成「偏薄」（verdict=' + r0.verdict + '）—— D27 当场变红，破坏有效');
  const nc = mk({});
  nc.M.open({ scene: 's', slot: 'e1', gapHours: 72 });
  a(nc.M.close({ slot: 'e1' }).verdict === '这段时间不存在',
    'N4-反证: 真引擎回「这段时间不存在」—— 破坏与真值的差异是真的');
}

// N5 让负时长也接受 —— D36 应当当场变红
const n5src = broken("if (!isFinite(gapHours) || gapHours < 0) {", "if (!isFinite(gapHours)) {", 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  a(nb.M.open({ scene: 's', gapHours: -1 }).ok === true,
    'N5: 破坏后负时长也被接受 —— D36 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.open({ scene: 's', gapHours: -1 }).reason === 'bad-gap',
    'N5-反证: 真引擎回 bad-gap —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX17: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
