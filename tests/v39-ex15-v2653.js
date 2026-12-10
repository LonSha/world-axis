#!/usr/bin/env node
// WorldAxis tests/v39-ex15-v2653.js (v2.653.0) — EXV39-15 时间密度专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `storyclock` 管锚点、`time-ledger` 管三栏对读、`pace-write` 管张弛档、`playtime` 计游玩时长
//   —— 都在量「时间走了多久」「写得松还是紧」。**没有一台量「这段时间里塞了多少件事」。**
//   本锁咬的六种假绿：
//     ① 时段能无限装（三天塞三十件事 —— 读者会算这笔账然后合上书）；
//     ② 同时长同容量（葬礼 60 分钟和追杀 60 分钟一样能装 —— 那世界就没有重量）；
//     ③ 超装不拒收（塞进去再说 —— 读者会在心里替作者减，而作者不知道）；
//     ④ 剩余能为负（任何路径下都不许）；
//     ⑤ 时段类型可以随便传（那不是世界的性质，是调用方的参数）；
//     ⑥ 改小时长后已用量被悄悄清零（挤爆了就该说挤爆了）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/time-density.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
console.log('=== v39-ex15-v2653: EXV39-15 时间密度 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.timeDensity') >= 0, 'A1: 引擎自述命名空间 WA.timeDensity');
a(SRC.indexOf("registerModule('engines/time-density.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/time-density.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/time-density.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/time-density.js': 'timeDensity'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('timeDensity:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'timeDensity'") >= 0, 'A9: 只写一个 store 键 timeDensity');
a(SRC.indexOf('WA.storyclock') < 0 && SRC.indexOf('WA.timeLedger') < 0
  && SRC.indexOf('WA.paceWrite') < 0 && SRC.indexOf('WA.playtime') < 0,
  'A10: 不读 storyclock / time-ledger / pace-write / playtime（各自量的是别的事）');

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
  return { M: ctx.WorldAxis.timeDensity, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.slot({ scene: 's', minutes: 60 }).reason === 'disabled', 'D1: 关闭时 slot 回 disabled');
a(off.M.fill({ slot: 's', what: 'w' }).reason === 'disabled', 'D2: 关闭时 fill 回 disabled');
a(off.M.check({ slot: 's' }).reason === 'disabled', 'D3: 关闭时 check 回 disabled');
a(off.data.timeDensity === undefined, 'D4: 关闭时零 store 写');

// ── D5 容量公式（核心 ②）──────────────────────────────────────
const e = mk({});
const cap = e.M.capacityOf;
// unitMinutes 默认 20 ⇒ 60/20 = 3 个基础单位
a(cap(60, 'dialogue', { unitMinutes: 20 }) === 4.8, 'D5: 60 分钟对话 = 3 × 1.6 = 4.8（' + cap(60, 'dialogue', { unitMinutes: 20 }) + '）');
a(cap(60, 'action', { unitMinutes: 20 }) === 3.6, 'D6: 60 分钟动作 = 3 × 1.2 = 3.6');
a(cap(60, 'funeral', { unitMinutes: 20 }) === 0.9, 'D7: 60 分钟葬礼 = 3 × 0.3 = 0.9（连一件都装不满）');
a(cap(60, 'funeral', { unitMinutes: 20 }) * 4 === cap(60, 'action', { unitMinutes: 20 }),
  'D8: 葬礼与动作的容量差 4 倍（0.9 vs 3.6）—— **同时长不等于同容量**');
a(cap(0, 'action', { unitMinutes: 20 }) === 0, 'D9: 零分钟 ⇒ 零容量');
a(cap(60, 'nope', { unitMinutes: 20 }) === null, 'D10: 不认识的类型 ⇒ null（不是 0，也不是默认值）');

// ── D11 时段类型封闭表（核心 ⑤）────────────────────────────────
const bk = e.M.slot({ scene: 's', minutes: 60, kind: 'orgy' });
a(bk.reason === 'bad-kind', 'D11: 类型传 orgy ⇒ bad-kind');
a(bk.allowed.length === 7, 'D12: 拒收回执列出 7 类（' + bk.allowed.join('/') + '）');

// ── D13 开槽与装事 ─────────────────────────────────────────────
const m = mk({});
const s1 = m.M.slot({ scene: '客栈', slot: 'inn-dinner', minutes: 60, kind: 'dialogue' });
a(s1.ok === true && s1.capacity === 4.8, 'D13: 客栈 60 分钟对话容量 4.8');
a(s1.used === 0 && s1.remaining === 4.8, 'D14: 初始用量 0 / 剩余 4.8');
const f1 = m.M.fill({ slot: 'inn-dinner', what: '两句口角', weight: 'light' });
a(f1.ok === true && f1.used === 1, 'D15: 放一件轻事 ⇒ 用量 1');
a(f1.remaining === 3.8, 'D16: 剩余 3.8（' + f1.remaining + '）');
a(f1.fillNumber === 1, 'D17: 这是第 1 件');
const f2 = m.M.fill({ slot: 'inn-dinner', what: '有人摔了碗', weight: 'normal' });
a(f2.used === 3, 'D18: 再放一件中事 ⇒ 用量 3');
const f3 = m.M.fill({ slot: 'inn-dinner', what: '巡街的进门', weight: 'normal' });
a(f3.reason === 'over-capacity', 'D19: 第三件要 2 只剩 1.8 ⇒ over-capacity（不许塞进去）');
a(f3.need === 0.2, 'D20: 拒收回执算出缺口 0.2（' + f3.need + '）');
a(f3.note.indexOf('物理常识') >= 0, 'D21: 说明里点明「世界的物理常识不许被剧情推翻」');
a(m.M.check({ slot: 'inn-dinner' }).used === 3, 'D22: 拒收后用量未变（3）');

// ── D23 装到满 ────────────────────────────────────────────────
const f4 = m.M.fill({ slot: 'inn-dinner', what: '一句话', weight: 'light' });
a(f4.ok === true && f4.used === 4, 'D23: 再放一件轻事 ⇒ 用量 4（未满 4.8）');
a(f4.packed === false, 'D24: 4 < 4.8 ⇒ packed=false');
const f5 = m.M.fill({ slot: 'inn-dinner', what: '收拾碗筷', weight: 'light' });
a(f5.ok === false || f5.used <= 4.8, 'D25: 4 + 1 > 4.8 ⇒ 拒收（容量是硬的）');

// ── D26 重场面装不下几件（核心 ②）──────────────────────────────
const fn = mk({});
const funeral = fn.M.slot({ scene: '灵堂', slot: 'funeral-1', minutes: 60, kind: 'funeral' });
a(funeral.capacity === 0.9, 'D26: 60 分钟葬礼容量只有 0.9（' + funeral.capacity + '）');
const fr = fn.M.fill({ slot: 'funeral-1', what: '一件轻事', weight: 'light' });
a(fr.reason === 'over-capacity', 'D27: 连一件「轻事」（1）都装不下（只剩 0.9）—— 葬礼的本相');
const act = fn.M.slot({ scene: '长街', slot: 'chase-1', minutes: 60, kind: 'action' });
a(act.capacity === 3.6 && act.capacity > funeral.capacity * 3.5,
  'D28: 同样 60 分钟的追杀容量 3.6，是葬礼的 4 倍');

// ── D29 不许负剩余（核心 ④）────────────────────────────────────
const neg = mk({});
neg.M.slot({ scene: 's', slot: 'z', minutes: 20, kind: 'funeral' });  // 容量 0.3
const nr = neg.M.check({ slot: 'z' });
a(nr.remaining === 0.3, 'D29: 20 分钟葬礼容量 0.3');
const nf = neg.M.fill({ slot: 'z', what: 'x', weight: 'light' });
a(nf.reason === 'over-capacity', 'D30: 0.3 装不下 1');
a(neg.M.check({ slot: 'z' }).remaining === 0.3, 'D31: 连拒之后剩余仍是 0.3（绝不 -0.7）');
a(neg.M.check({ slot: 'z' }).remaining >= 0, 'D32: 剩余恒 ≥ 0');

// ── D33 改小时长时如实报挤爆（核心 ⑥）─────────────────────────
const shrink = mk({});
shrink.M.slot({ scene: 's', slot: 'sh', minutes: 60, kind: 'action' });  // 3.6
shrink.M.fill({ slot: 'sh', what: 'heavy1', weight: 'heavy' });          // used 3
shrink.M.fill({ slot: 'sh', what: 'light1', weight: 'light' });          // used 4? 3.6-3=0.6 <1 → 拒
const beforeShrink = shrink.M.check({ slot: 'sh' });
a(beforeShrink.used === 3, 'D33: 装了一件重事 ⇒ 用量 3（' + beforeShrink.used + '）');
const afterShrink = shrink.M.slot({ scene: 's', slot: 'sh', minutes: 20, kind: 'action' }); // 1.2
a(afterShrink.capacity === 1.2, 'D34: 改小到 20 分钟 ⇒ 容量 1.2');
a(afterShrink.used === 3, 'D35: **已用量没有被清零**（仍是 3）—— 改容量不改历史');
a(afterShrink.overloaded === true, 'D36: 如实报 overloaded=true（3 > 1.2）');
a(afterShrink.note.indexOf('挤爆') >= 0, 'D37: 说明里点明「已经把已用量挤爆了」');
a(afterShrink.remaining === 0, 'D38: 挤爆时剩余报 0（不是负数）');

// ── D39 拒收码 ────────────────────────────────────────────────
const rr = mk({});
a(rr.M.slot({ minutes: 60 }).reason === 'missing-scene', 'D39: 开槽缺 scene ⇒ missing-scene');
a(rr.M.slot({ scene: 's', minutes: -5 }).reason === 'bad-minutes', 'D40: 负时长 ⇒ bad-minutes');
a(rr.M.slot({ scene: 's', minutes: 'later' }).reason === 'bad-minutes', 'D41: 时长不可信 ⇒ bad-minutes');
a(rr.M.fill({ what: 'x' }).reason === 'missing-slot', 'D42: 装事缺 slot ⇒ missing-slot');
rr.M.slot({ scene: 's', slot: 'q', minutes: 60, kind: 'action' });
a(rr.M.fill({ slot: 'q' }).reason === 'missing-what', 'D43: 装事缺 what ⇒ missing-what');
a(rr.M.fill({ slot: 'q', what: 'x', weight: '1.5' }).reason === 'bad-weight', 'D44: 权重传 "1.5" ⇒ bad-weight');
a(rr.M.fill({ slot: 'zzz', what: 'x' }).reason === 'not-tracked', 'D45: 往没开的槽装事 ⇒ not-tracked');
a(rr.M.check({ slot: 'zzz' }).reason === 'not-tracked', 'D46: check 没开的槽 ⇒ not-tracked');

// ── D47 有界 ──────────────────────────────────────────────────
const capS = mk({});
capS.M.setSettings({ maxSlots: 4 });
['a', 'b', 'c', 'd'].forEach(function (k) { capS.M.slot({ scene: 's', slot: k, minutes: 60 }); });
const overS = capS.M.slot({ scene: 's', slot: 'e', minutes: 60 });
a(overS.reason === 'too-many-slots', 'D47: 时段数超上限 ⇒ too-many-slots（' + overS.cap + '/' + overS.got + '）');
const capL = mk({});
capL.M.setSettings({ maxLogs: 4 });
capL.M.slot({ scene: 's', slot: 'l', minutes: 600, kind: 'dialogue' });  // 容量 48
for (let i = 0; i < 10; i++) capL.M.fill({ slot: 'l', what: 'x' + i, weight: 'light' });
const lg = capL.M.check({ slot: 'l' });
a(lg.items === 10, 'D48: 用量记了 10 件（items=' + lg.items + '）—— items 不受日志上限约束');
const raw = capL.data.timeDensity[0];
a(raw.logs.length === 4, 'D49: 日志被压在 4 条（' + raw.logs.length + '）—— FIFO');
a(raw.logs[3].what === 'x9', 'D50: 留下的是最近的（what=' + raw.logs[3].what + '）');

// ── D51 report ────────────────────────────────────────────────
const rp = mk({});
rp.M.slot({ scene: '城', slot: 'p1', minutes: 60, kind: 'dialogue' });  // 4.8
rp.M.fill({ slot: 'p1', what: 'a', weight: 'light' });
rp.M.fill({ slot: 'p1', what: 'b', weight: 'light' });
rp.M.slot({ scene: '城', slot: 'p2', minutes: 120, kind: 'action' });    // 7.2
rp.M.fill({ slot: 'p2', what: 'c', weight: 'normal' });
const rep = rp.M.report({ scene: '城' });
a(rep.ok === true && rep.slots === 2, 'D51: report 报 2 个时段（' + rep.slots + '）');
a(rep.minutes === 180, 'D52: 总时长 180 分钟（' + rep.minutes + '）');
a(rep.items === 3, 'D53: 共装 3 件事（' + rep.items + '）');
a(rep.perHour === 1, 'D54: 密度 = 3 件 / 180 分钟 × 60 = 1 件每小时（' + rep.perHour + '）');
a(rep.packed === 0, 'D55: 没有时段装满（' + rep.packed + '）');
a(rp.M.report({ scene: '荒野' }).reason === 'not-tracked', 'D56: report 未登记场景 ⇒ not-tracked');

// ── D57 view ─────────────────────────────────────────────────
const vw = mk({});
vw.M.slot({ scene: 's', slot: 'v1', minutes: 20, kind: 'funeral' });  // 0.3
vw.M.slot({ scene: 's', slot: 'v2', minutes: 60, kind: 'dialogue' }); // 4.8
vw.M.fill({ slot: 'v1', what: 'x', weight: 'light' });   // 拒
const v = vw.M.view();
a(v.slots === 2 && v.items === 0, 'D57: view 报 2 时段 / 0 件（' + v.slots + '/' + v.items + '）');
a(v.kinds.length === 7, 'D58: view 暴露 7 类时段（' + v.kinds.length + '）');
a(v.kinds.filter(function (k) { return k.key === 'funeral'; })[0].rate === 0.3,
  'D59: 葬礼的倍率如实是 0.3');
a(v.weights.length === 3 && v.weights[2].value === 3, 'D60: view 暴露三档权重');
a(v.storeKey === 'timeDensity', 'D61: view 暴露 storeKey');

// ── E 边界 ────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ unitMinutes: 9999, maxSlots: 9999, maxLogs: 99999 });
a(st.ok === true && st.settings.unitMinutes === 120 && st.settings.maxSlots === 256
  && st.settings.maxLogs === 64, 'E1: settings 越界夹回（120 / 256 / 64）');
const bad = mk({ data: { timeDensity: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 timeDensity 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.slot({ scene: 's', minutes: 60 });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.slot({ scene: 's', minutes: 60 });
a(clr.M.clear().ok === true && clr.M.view().slots === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 让超装不拒收 —— D19/D22 应当当场变红
const n1src = broken('if (weight > remaining) {', 'if (false) {', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  nb.M.slot({ scene: 's', slot: 'sl', minutes: 60, kind: 'funeral' });  // 0.9
  const r0 = nb.M.fill({ slot: 'sl', what: 'x', weight: 'heavy' });
  a(r0.ok === true && r0.used === 3, 'N1: 破坏后 0.9 的容量硬塞进权重 3 的事（used=' + r0.used + '）—— D19 当场变红，破坏有效');
  const nc = mk({});
  nc.M.slot({ scene: 's', slot: 'sl', minutes: 60, kind: 'funeral' });
  a(nc.M.fill({ slot: 'sl', what: 'x', weight: 'heavy' }).reason === 'over-capacity',
    'N1-反证: 真引擎回 over-capacity —— 破坏与真值的差异是真的');
}

// N2 让容量与类型无关（一律按 1.0 算）—— D8/D26/D28 应当当场变红
const n2src = broken("const rate = rateOf(kind);\n    if (rate === null) return null;\n    return Math.round(((m / unit) * rate) * 100) / 100;",
  "const rate = rateOf(kind);\n    if (rate === null) return null;\n    return Math.round((m / unit) * 100) / 100;", 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  a(nb.M.capacityOf(60, 'funeral', { unitMinutes: 20 }) === nb.M.capacityOf(60, 'action', { unitMinutes: 20 }),
    'N2: 破坏后葬礼与追杀容量相同（都 ' + nb.M.capacityOf(60, 'funeral', { unitMinutes: 20 }) + '）—— D8 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.capacityOf(60, 'funeral', { unitMinutes: 20 }) !== nc.M.capacityOf(60, 'action', { unitMinutes: 20 }),
    'N2-反证: 真引擎上两者不同 —— 破坏与真值的差异是真的');
}

// N3 让改小时长时把已用量清零 —— D35/D36 应当当场变红
//   ⚠ `slot()` 里有**两处**读 `stored.used`：一处写进 kept 行（落盘），一处用来算回执。
//   只破一处的话，另一处仍会把 3 带回来 —— 初版就踩了这个坑（测到 used=3，判据没变红）。
//   必须两处同破：先破落盘那处，再破回执那处。
const n3src = broken('capacity: capacity, used: (stored && isFinite(stored.used)) ? stored.used : 0,',
  'capacity: capacity, used: 0,', 'N3 锚点');
const n3src2 = n3src ? n3src.replace('const used = (stored && isFinite(stored.used)) ? stored.used : 0;',
  'const used = 0;') : null;
if (n3src2 && n3src2 !== n3src) {
  const nb = mk({ src: n3src2 });
  nb.M.slot({ scene: 's', slot: 'sh', minutes: 60, kind: 'action' });
  nb.M.fill({ slot: 'sh', what: 'x', weight: 'heavy' });
  const r0 = nb.M.slot({ scene: 's', slot: 'sh', minutes: 20, kind: 'action' });
  a(r0.used === 0 && r0.overloaded === false, 'N3: 破坏后改小时长把已用量清零了（used=' + r0.used + '）—— D35/D36 当场变红，破坏有效');
  const nc = mk({});
  nc.M.slot({ scene: 's', slot: 'sh', minutes: 60, kind: 'action' });
  nc.M.fill({ slot: 'sh', what: 'x', weight: 'heavy' });
  const r1 = nc.M.slot({ scene: 's', slot: 'sh', minutes: 20, kind: 'action' });
  a(r1.used === 3 && r1.overloaded === true, 'N3-反证: 真引擎上用量仍是 3 且报挤爆 —— 破坏与真值的差异是真的');
} else {
  a(false, 'N3 第二锚点未命中（破坏未生效，本项作废）');
}

// N4 让类型校验失效（随意类型也接受）—— D11 应当当场变红
const n4src = broken("if (rate === null) {\n      stat.refused++; stat.lastReason = 'bad-kind';",
  "if (false) {\n      stat.refused++; stat.lastReason = 'bad-kind';", 'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  const r0 = nb.M.slot({ scene: 's', minutes: 60, kind: 'orgy' });
  a(r0.ok !== false || r0.reason !== 'bad-kind', 'N4: 破坏后随意类型也被接受（reason=' + r0.reason + '）—— D11 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.slot({ scene: 's', minutes: 60, kind: 'orgy' }).reason === 'bad-kind',
    'N4-反证: 真引擎回 bad-kind —— 破坏与真值的差异是真的');
}

// N5 让剩余能变负（不夹 0）—— D31/D32/D38 应当当场变红
const n5src = broken('return { ok: true, slot: slotId, kind: row.kind, rate: row.rate, minutes: row.minutes,\n      capacity: cap, used: used, remaining: Math.round(Math.max(0, cap - used) * 100) / 100,',
  'return { ok: true, slot: slotId, kind: row.kind, rate: row.rate, minutes: row.minutes,\n      capacity: cap, used: used, remaining: Math.round((cap - used) * 100) / 100,', 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  nb.M.slot({ scene: 's', slot: 'sh', minutes: 60, kind: 'action' });
  nb.M.fill({ slot: 'sh', what: 'x', weight: 'heavy' });
  nb.M.slot({ scene: 's', slot: 'sh', minutes: 20, kind: 'action' });
  a(nb.M.check({ slot: 'sh' }).remaining < 0,
    'N5: 破坏后剩余算出 ' + nb.M.check({ slot: 'sh' }).remaining + '（负数）—— D38 当场变红，破坏有效');
  const nc = mk({});
  nc.M.slot({ scene: 's', slot: 'sh', minutes: 60, kind: 'action' });
  nc.M.fill({ slot: 'sh', what: 'x', weight: 'heavy' });
  nc.M.slot({ scene: 's', slot: 'sh', minutes: 20, kind: 'action' });
  a(nc.M.check({ slot: 'sh' }).remaining === 0,
    'N5-反证: 真引擎上剩余夹在 0 —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX15: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
