#!/usr/bin/env node
// WorldAxis tests/v39-ex12-v2653.js (v2.653.0) — EXV39-12 众人之忆专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   01 `memory-entropy` 管**一个人**脑内降质，`world-autobiography` 管**分章**，
//   都不回答「一代人过去之后，这座城还记得那件事的什么」。
//   本锁咬的七种假绿：
//     ① 有碑和纯口传一样烂（文字载体没意义）；
//     ② 上千人目击也照烂（「都看见了」的事被当成没人看见）；
//     ③ 怕过的事不顽固（恐惧对记忆毫无影响）；
//     ④ 忘得干干净净（掉到 0 个记号 —— 一座城不会什么都不剩）；
//     ⑤ 越忘越多（年份变小反而记号回来）；
//     ⑥ 先丢最重要的（剩下的只是鸡毛蒜皮 —— 那不是遗忘，是扭曲）；
//     ⑦ 逐代不可复算（只给结果不给每代掉了什么）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/mass-memory.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
const ENT = fs.readFileSync(path.join(BASE, 'engines/memory-entropy.js'), 'utf8');
console.log('=== v39-ex12-v2653: EXV39-12 众人之忆 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.massMemory') >= 0, 'A1: 引擎自述命名空间 WA.massMemory');
a(SRC.indexOf("registerModule('engines/mass-memory.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/mass-memory.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/mass-memory.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/mass-memory.js': 'massMemory'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('massMemory:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'massMemory'") >= 0, 'A9: 只写一个 store 键 massMemory');
a(ENT.indexOf('WA.massMemory') < 0, 'A10: **01 不读本台**（一个人会忘与一座城会忘是两件事）');
a(SRC.indexOf('WA.memoryEntropy') < 0 && SRC.indexOf('WA.worldAutobiography') < 0,
  'A11: 本台不读 01 与 autobiography（各管一段，互不覆盖）');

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
  return { M: ctx.WorldAxis.massMemory, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.hold({ event: 'e', marks: ['place'] }).reason === 'disabled', 'D1: 关闭时 hold 回 disabled');
a(off.M.pass({ event: 'e' }, 100).reason === 'disabled', 'D2: 关闭时 pass 回 disabled');
a(off.M.read({ event: 'e' }).reason === 'disabled', 'D3: 关闭时 read 回 disabled');
a(off.data.massMemory === undefined, 'D4: 关闭时零 store 写');

// ── D5 只删不加（边界 ③）───────────────────────────────────────
const e = mk({});
const h = e.M.hold({ event: '城破', marks: ['place', 'taboo', 'ballad', 'craft', 'ruin'], witnesses: 50, dread: 0.5 });
a(h.ok === true && h.marks.length === 5, 'D5: 记下「城破」的五处痕迹');
a(h.textual === false && h.durable === false, 'D6: 没有碑/书、目击者不满千 ⇒ 纯口传（textual/durable 皆 false）');
const p1 = e.M.pass({ event: '城破' }, 25);
a(p1.generations === 1 && p1.after === 4, 'D7: 过一代掉一处（5 → 4）');
a(p1.marks.length === 4, 'D8: **只删不加**（记号数与 after 一致）');
a(p1.log.length === 1 && p1.log[0].why === 'oral', 'D9: 逐代记录原因（' + p1.log[0].why + '）');
a(p1.log[0].dropped === 'ruin', 'D10: 先丢权重最低的「废墟」（dropped=' + p1.log[0].dropped + '）—— 不是先丢碑');

// ── D11 单调（边界 ⑥）─────────────────────────────────────────
const mono = mk({});
mono.M.hold({ event: 'm', marks: ['place', 'taboo', 'ballad', 'craft', 'ruin'], witnesses: 10, dread: 0 });
const seq = [0, 25, 50, 75, 100, 150, 200].map(function (y) { return mono.M.pass({ event: 'm' }, y).after; });
let monoOk = true;
for (let i = 1; i < seq.length; i++) if (seq[i] > seq[i - 1]) monoOk = false;
a(monoOk, 'D11: 年份递增时剩余记号数单调不增（' + seq.join('→') + '）');

// ── D12 不留空（边界 ⑤）───────────────────────────────────────
const floorMk = mk({});
floorMk.M.hold({ event: 'f', marks: ['place', 'craft', 'ruin'], witnesses: 0, dread: 0 });
const deep = floorMk.M.pass({ event: 'f' }, 1000);
a(deep.after === 1, 'D12: 传一千年代后只剩 1 处痕迹（' + deep.after + '）—— 忘不干净');
a(deep.floor === true, 'D13: floor=true 如实报「到底了」');
a(deep.note.indexOf('再也不会更少') >= 0, 'D14: 说明里点明「再也不会更少」');
a(deep.marks.length === 1, 'D15: 剩下那一个仍在 marks 里（' + deep.words.join('') + '）');

// ── D16 有碑和口传不一样（核心 ①）─────────────────────────────
const stone = mk({});
stone.M.hold({ event: 's', marks: ['stele', 'place', 'craft'], witnesses: 10, dread: 0 });
const verbal = mk({});
verbal.M.hold({ event: 's', marks: ['place', 'craft', 'name'], witnesses: 10, dread: 0 });
const stoneR = stone.M.pass({ event: 's' }, 200);
const verbalR = verbal.M.pass({ event: 's' }, 200);
a(stoneR.textual === true, 'D16: 有碑的那件事 textual=true');
a(stoneR.after > verbalR.after,
  'D17: 同样 200 年，有碑剩 ' + stoneR.after + ' 处 > 纯口传剩 ' + verbalR.after + ' 处');
a(stoneR.log.every(function (x) { return x.why === 'textual' || x.why === 'floor'; }),
  'D18: 有碑时每一代的理由都是 textual/floor（一个都没掉）');

// ── D19 上千人目击也有效（核心 ②）─────────────────────────────
const crowd = mk({});
crowd.M.hold({ event: 'c', marks: ['place', 'craft', 'ruin', 'ballad'], witnesses: 3000, dread: 0 });
const crowdR = crowd.M.pass({ event: 'c' }, 500);
a(crowdR.after === 4, 'D19: 三千人看见的事传 500 年一处不掉（' + crowdR.after + '）');
a(crowdR.log.every(function (x) { return x.why === 'witnessed-by-many'; }),
  'D20: 每代理由都是 witnessed-by-many');
const few = mk({});
few.M.hold({ event: 'c', marks: ['place', 'craft', 'ruin', 'ballad'], witnesses: 10, dread: 0 });
a(few.M.pass({ event: 'c' }, 500).after < crowdR.after,
  'D21: 只有 10 人看见时同样 500 年只剩 ' + few.M.pass({ event: 'c' }, 500).after + ' 处（少得多）');

// ── D22 怕让记忆顽固（核心 ③）─────────────────────────────────
const scared = mk({});
scared.M.hold({ event: 'x', marks: ['place', 'craft', 'ruin', 'ballad'], witnesses: 10, dread: 0.9 });
const calm2 = mk({});
calm2.M.hold({ event: 'x', marks: ['place', 'craft', 'ruin', 'ballad'], witnesses: 10, dread: 0.1 });
const scaredR = scared.M.pass({ event: 'x' }, 100);
const calmR = calm2.M.pass({ event: 'x' }, 100);
a(scaredR.after > calmR.after,
  'D22: 同样 100 年，怕的事剩 ' + scaredR.after + ' 处 > 不怕的剩 ' + calmR.after + ' 处');
a(scaredR.log.some(function (x) { return x.why === 'dread-holds'; }),
  'D23: 怕的事有整代不掉的记录（dread-holds）');

// ── D24 逐代可复算（核心 ⑦）──────────────────────────────────
let sum = 0;
deep.log.forEach(function (x) { if (x.dropped) sum++; });
a(deep.log.length === deep.generations, 'D24: 日志条数 == 代数（' + deep.log.length + ' == ' + deep.generations + '）');
const orig = 3;
a(deep.after === orig - sum, 'D25: **人手数一遍掉的次数**：' + orig + ' − ' + sum + ' = ' + deep.after + '（与引擎一致）');
a(deep.log.every(function (x) { return typeof x.left === 'number'; }),
  'D26: 每代都记下「还剩几处」（' + deep.log.slice(-2).map(function (x) { return x.left; }).join(',') + '…）');

// ── D27 拒收码 ────────────────────────────────────────────────
const rr = mk({});
a(rr.M.hold({ marks: ['place'] }).reason === 'missing-event', 'D27: 缺 event ⇒ missing-event');
a(rr.M.hold({ event: 'e' }).reason === 'missing-marks', 'D28: 缺 marks ⇒ missing-marks');
a(rr.M.hold({ event: 'e', marks: [] }).reason === 'missing-marks', 'D29: 空 marks ⇒ missing-marks');
a(rr.M.hold({ event: 'e', marks: ['城墙'] }).reason === 'bad-mark', 'D30: 自由文本「城墙」⇒ bad-mark');
rr.M.hold({ event: 'e', marks: ['place'] });
a(rr.M.pass({ event: 'e' }, -1).reason === 'year-unknown', 'D31: 负年份 ⇒ year-unknown（' + rr.M.pass({ event: 'e' }, -1).reason + '）');
a(rr.M.pass({ event: 'e' }, 'later').reason === 'year-unknown', 'D32: 年份不可信 ⇒ year-unknown');
a(rr.M.pass({ event: 'zzz' }, 100).reason === 'not-tracked', 'D33: 未登记事件 ⇒ not-tracked');

// ── D34 去重与上限 ────────────────────────────────────────────
const dup = e.M.hold({ event: 'dup', marks: ['place', 'place', 'craft'] });
a(dup.marks.length === 2, 'D34: 重复记号去重（3 → 2）');
const capM = mk({});
capM.M.setSettings({ maxMarks: 3 });
const capped = capM.M.hold({ event: 'cap', marks: ['place', 'craft', 'ruin', 'ballad', 'taboo'] });
a(capped.marks.length === 3, 'D35: 记号数被压在上限 3（' + capped.marks.length + '）');
const capE = mk({});
capE.M.setSettings({ maxEvents: 4 });
['a', 'b', 'c', 'd'].forEach(function (x) { capE.M.hold({ event: x, marks: ['place'] }); });
const overE = capE.M.hold({ event: 'e6', marks: ['place'] });
a(overE.reason === 'too-many-events', 'D36: 事件数超上限 ⇒ too-many-events（' + overE.cap + '/' + overE.got + '）');

// ── D37 不到一代不变化 ────────────────────────────────────────
const young = mk({});
young.M.hold({ event: 'y', marks: ['place', 'craft'], witnesses: 0, dread: 0 });
const y1 = young.M.pass({ event: 'y' }, 10);
a(y1.generations === 0 && y1.after === 2, 'D37: 10 年不到一代（25 年）⇒ 记号不变（' + y1.after + '）');
a(y1.note.indexOf('还不到一代') >= 0, 'D38: 说明里点明「还不到一代」');

// ── D39 view ─────────────────────────────────────────────────
const vw = mk({});
vw.M.hold({ event: 'v1', marks: ['stele', 'place'], witnesses: 0, dread: 0 });
vw.M.hold({ event: 'v2', marks: ['place', 'craft'], witnesses: 0, dread: 0 });
vw.M.pass({ event: 'v2' }, 100);
const v = vw.M.view();
a(v.events === 2 && v.textual === 1 && v.oral === 1, 'D39: view 报 2 事 / 1 有文字 / 1 纯口传（' + v.events + '/' + v.textual + '/' + v.oral + '）');
a(v.atFloor >= 1, 'D40: atFloor 计入已到底的事件（' + v.atFloor + '）');
a(v.markWords.length === 9, 'D41: view 暴露 9 类载体记号');
a(v.markWords.filter(function (x) { return x.textual; }).length === 2, 'D42: 其中 2 类是文字载体（碑 / 书）');
a(v.storeKey === 'massMemory', 'D43: view 暴露 storeKey');

// ── E 边界 ────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ maxEvents: 9999, maxMarks: 99, genYears: 1, dreadKeep: 9, witnessGlory: 1 });
a(st.ok === true && st.settings.maxEvents === 256 && st.settings.maxMarks === 12
  && st.settings.genYears === 5 && st.settings.dreadKeep === 0.95 && st.settings.witnessGlory === 10,
  'E1: settings 越界夹回（256 / 12 / 5 / 0.95 / 10）');
const bad = mk({ data: { massMemory: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 massMemory 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.hold({ event: 'a', marks: ['place'] });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.hold({ event: 'a', marks: ['place'] });
a(clr.M.clear().ok === true && clr.M.view().events === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 让文字载体不免疫 —— D17/D18 应当当场变红
const n1src = broken('if (textual) { log.push({ gen: g, dropped: null, left: cur.length, why: \'textual\' }); continue; }',
  'if (false) { log.push({ gen: g, dropped: null, left: cur.length, why: \'textual\' }); continue; }', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  nb.M.hold({ event: 's', marks: ['stele', 'place', 'craft'], witnesses: 10, dread: 0 });
  const r0 = nb.M.pass({ event: 's' }, 200);
  a(r0.after < 3, 'N1: 破坏后连有碑的那件事也烂到只剩 ' + r0.after + ' 处 —— D17 当场变红，破坏有效');
  const nc = mk({});
  nc.M.hold({ event: 's', marks: ['stele', 'place', 'craft'], witnesses: 10, dread: 0 });
  a(nc.M.pass({ event: 's' }, 200).after === 3, 'N1-反证: 真引擎上有碑的不掉 —— 破坏与真值的差异是真的');
}

// N2 让上千人目击无效 —— D19/D20 应当当场变红
const n2src = broken('const glory = witnesses >= Math.max(10, Number(cfg.witnessGlory) || DEF.witnessGlory);',
  'const glory = false;', 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  nb.M.hold({ event: 'c', marks: ['place', 'craft', 'ruin', 'ballad'], witnesses: 3000, dread: 0 });
  a(nb.M.pass({ event: 'c' }, 500).after < 4,
    'N2: 破坏后三千人目击的事也烂到只剩 ' + nb.M.pass({ event: 'c' }, 500).after + ' 处 —— D19 当场变红，破坏有效');
  const nc = mk({});
  nc.M.hold({ event: 'c', marks: ['place', 'craft', 'ruin', 'ballad'], witnesses: 3000, dread: 0 });
  a(nc.M.pass({ event: 'c' }, 500).after === 4, 'N2-反证: 真引擎上一处不掉 —— 破坏与真值的差异是真的');
}

// N3 让不留空失效（允许忘到 0）—— D12/D13 应当当场变红
const n3src = broken("if (cur.length <= 1) { log.push({ gen: g, dropped: null, left: cur.length, why: 'floor' }); continue; }",
  "if (cur.length <= 0) { log.push({ gen: g, dropped: null, left: cur.length, why: 'floor' }); continue; }", 'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  nb.M.hold({ event: 'f', marks: ['place', 'craft', 'ruin'], witnesses: 0, dread: 0 });
  const r0 = nb.M.pass({ event: 'f' }, 1000);
  a(r0.after === 0, 'N3: 破坏后真的忘得干干净净（after=0）—— D12 当场变红，破坏有效');
  const nc = mk({});
  nc.M.hold({ event: 'f', marks: ['place', 'craft', 'ruin'], witnesses: 0, dread: 0 });
  a(nc.M.pass({ event: 'f' }, 1000).after === 1, 'N3-反证: 真引擎上永远留 1 处 —— 破坏与真值的差异是真的');
}

// N4 让「怕」不生效 —— D22/D23 应当当场变红
const n4src = broken("if (keep && g % 2 === 0) { log.push({ gen: g, dropped: null, left: cur.length, why: 'dread-holds' }); continue; }",
  "if (false) { log.push({ gen: g, dropped: null, left: cur.length, why: 'dread-holds' }); continue; }", 'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  nb.M.hold({ event: 'x', marks: ['place', 'craft', 'ruin', 'ballad'], witnesses: 10, dread: 0.9 });
  const r0 = nb.M.pass({ event: 'x' }, 100);
  a(r0.after === 1, 'N4: 破坏后怕的事也一路烂到 ' + r0.after + ' 处 —— D22 当场变红，破坏有效');
  const nc = mk({});
  nc.M.hold({ event: 'x', marks: ['place', 'craft', 'ruin', 'ballad'], witnesses: 10, dread: 0.9 });
  a(nc.M.pass({ event: 'x' }, 100).after > 1, 'N4-反证: 真引擎上怕的事剩得多 —— 破坏与真值的差异是真的');
}

// N5 让「先丢最低权重」变成「先丢最高权重」—— D10 应当当场变红
const n5src = broken('if (wi < wp) pick = i;', 'if (wi > wp) pick = i;', 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  const r0 = nb.M.runGenerations(['place', 'taboo', 'ballad', 'craft', 'ruin'], 1, { witnessGlory: 1000, dreadKeep: 0.7 }, 50, 0.5);
  a(r0.log[0].dropped !== 'ruin',
    'N5: 破坏后第一代丢掉的是「' + r0.log[0].dropped + '」而不是最轻的「废墟」—— D10 当场变红，破坏有效');
  const nc = mk({});
  const r1 = nc.M.runGenerations(['place', 'taboo', 'ballad', 'craft', 'ruin'], 1, { witnessGlory: 1000, dreadKeep: 0.7 }, 50, 0.5);
  a(r1.log[0].dropped === 'ruin', 'N5-反证: 真引擎先丢废墟 —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX12: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
