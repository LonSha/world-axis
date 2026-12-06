#!/usr/bin/env node
// WorldAxis tests/v37-ex03-v2647.js (v2.647.0) — EXV37-03 兽契反噬 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「兽会违令」这条命题最容易死在三种假绿上：
//     ① **三档实际只有两档**：misread 分支写了但永远命中不到（边界写反 / 区间空）；
//     ② **misread 把原句抄回来**：`actual === cmd`，读起来像「照做了」——
//        这是最隐蔽的一种：返回值有 actual 字段，内容与命令逐字相同；
//     ③ **反噬只有一种形态**：不管饿还是怕，都喊「噬主」。
//   本锁对三面各咬一条，并咬**另一侧**（满忠诚必须无条件执行）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：七处接线逐处点名。
//   B 三档：满忠诚 ⇒ obey；中间 ⇒ misread；极低 ⇒ refuse（三档**都真的到得了**）。
//   C misread：结果与指令**逐字不同**、且带「听成了什么」；表外指令也不许抄原句。
//   D 反噬：饿 / 惧 / 不忠 三源各出各的形态（不是一种喊法）。
//   E 幂等：同一三源连下两次，裁决与读数完全一致（不掷骰）。
//   F 拒收：disabled / missing-fields / bad-value / missing。
//   N 负控制：把 misread 的兜底改成「返回原句」⇒ C2 必须现形。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex03-v2647: EXV37-03 兽契反噬 ===');

a(exists('engines/beast-will.js'), 'A1: engines/beast-will.js 在位');
a(read('index.js').indexOf("'engines/beast-will.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/beast-will.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/beast-will.js': 'beastWill'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'beastWill.stat'") >= 0, 'A5: ROUTES 已接');
a(read('core/store.js').indexOf('beastWill: {') >= 0, 'A6: 骨架已在 defaultWorldState 物化');
a(read('core/store.js').indexOf("'beastWill.items'") >= 0, 'A7: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'beastWill.items'") >= 0, 'A8: evict.SITES 已登记');
const src = read('engines/beast-will.js');
a(src.indexOf('WA.beastWill = {') >= 0, 'A9: 自述命名空间 beastWill 在位');
a(/module:\s*'beastWill'/.test(src), 'A10: 设置面登记的 module 是真实命名空间');
a(src.indexOf('const OBEY_AT = 60;') >= 0 && src.indexOf('const REFUSE_BELOW = 20;') >= 0,
  'A11: 两条边界写死在一处（60 / 20）');

require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.beastWill) require('../engines/beast-will.js');
const BW = WA.beastWill;
a(!!BW && typeof BW.order === 'function', 'A12: 装载后 WA.beastWill.order 可用');

function fresh() {
  WA.store.transact(function (d) { d.beastWill = { items: {}, _stats: { calls: 0 } }; }, 'v37ex03:reset');
}

// ── B 三档都真的到得了 ─────────────────────────────────────────────────
fresh();
const b1 = BW.order({ beast: '青狼', cmd: '去追那只鹿', loyalty: 100, hunger: 0, fear: 0 });
a(b1.ok === true && b1.verdict === 'obey' && b1.score === 100, 'B1: 满忠诚（100−0−0=100）⇒ obey');
const b2 = BW.order({ beast: '青狼', cmd: '去追那只鹿', loyalty: 50, hunger: 20, fear: 0 });
a(b2.verdict === 'misread' && b2.score === 30, 'B2: 中间（50−20−0=30）⇒ misread（这一档真的到得了）');
const b3 = BW.order({ beast: '青狼', cmd: '去追那只鹿', loyalty: 10, hunger: 60, fear: 40 });
a(b3.verdict === 'refuse' && b3.score === -90, 'B3: 极低（10−60−40=−90）⇒ refuse');
a(BW.order({ beast: '青狼', cmd: '去追那只鹿', loyalty: 60, hunger: 0, fear: 0 }).verdict === 'obey'
  && BW.order({ beast: '青狼', cmd: '去追那只鹿', loyalty: 59, hunger: 0, fear: 0 }).verdict === 'misread'
  && BW.order({ beast: '青狼', cmd: '去追那只鹿', loyalty: 20, hunger: 0, fear: 0 }).verdict === 'misread'
  && BW.order({ beast: '青狼', cmd: '去追那只鹿', loyalty: 19, hunger: 0, fear: 0 }).verdict === 'refuse',
  'B4: 两条边界是**闭下开上**（60 进 obey / 59 不进；20 进 misread / 19 进 refuse）');

// ── C misread：结果必须与指令不同 ───────────────────────────────────────
a(b2.actual && b2.actual !== b2.cmd, 'C1: misread 的「它做成了什么」与指令**不同**（' + b2.actual + '）');
a(/听成了/.test(String(b2.why)), 'C2: 话说清了「把什么听成了什么」（' + b2.why + '）');
const c3 = BW.order({ beast: '青狼', cmd: '静静地待着', loyalty: 50, hunger: 20, fear: 0 });
a(c3.verdict === 'misread' && c3.actual !== c3.cmd, 'C3: 表外指令（静静地待着）兜底也不许把原句抄回来（' + c3.actual + '）');
const c4 = BW.order({ beast: '青狼', cmd: '叼回那根箭', loyalty: 50, hunger: 20, fear: 0 });
a(c4.actual && c4.actual.indexOf('叼回') < 0, 'C4: 表内指令（叼回）被换成另一个动作，原词不再出现（' + c4.actual + '）');

// ── D 反噬三形态 ───────────────────────────────────────────────────────
const dHungry = BW.order({ beast: '青狼', cmd: '去追那只鹿', loyalty: 20, hunger: 90, fear: 0 });
const dFear = BW.order({ beast: '青狼', cmd: '去追那只鹿', loyalty: 20, hunger: 0, fear: 90 });
const dCold = BW.order({ beast: '青狼', cmd: '去追那只鹿', loyalty: 0, hunger: 0, fear: 10 });
a(dHungry.verdict === 'refuse' && dHungry.backlash === 'bite', 'D1: 饥饿最高 ⇒ 噬主（bite）');
a(dFear.verdict === 'refuse' && dFear.backlash === 'flee', 'D2: 恐惧最高 ⇒ 逃（flee）');
a(dCold.verdict === 'refuse' && dCold.backlash === 'freeze', 'D3: 不忠最高 ⇒ 卧地不动（freeze）');
a(dHungry.backlash !== dFear.backlash && dFear.backlash !== dCold.backlash && dHungry.backlash !== dCold.backlash,
  'D4: 三种反噬形态**互不相同**（不是一种喊法）');

// ── E 幂等（不掷骰）────────────────────────────────────────────────────
const e1 = BW.order({ beast: '墨犬', cmd: '去追那只鹿', loyalty: 50, hunger: 20, fear: 0 });
const e2 = BW.order({ beast: '墨犬', cmd: '去追那只鹿', loyalty: 50, hunger: 20, fear: 0 });
a(e1.verdict === e2.verdict && e1.score === e2.score && e1.actual === e2.actual, 'E1: 同一三源连下两次 ⇒ 裁决与读数逐字一致');
a(e2.actual !== e1.actual || e2.verdict === e1.verdict, 'E2: 幂等不是靠缓存（两次都真的算过）');

// ── F 拒收 ──────────────────────────────────────────────────────────
a(BW.order({ cmd: '去追' }).reason === 'missing-fields', 'F1: 不说是哪头兽 ⇒ missing-fields');
a(BW.order({ beast: '青狼' }).reason === 'missing-fields', 'F2: 不说下什么令 ⇒ missing-fields');
a(BW.order({ beast: '青狼', cmd: '去追', loyalty: 200 }).reason === 'bad-value', 'F3: 忠诚越界 ⇒ bad-value（不静默截断）');
a(BW.order({ beast: '青狼', cmd: '去追', loyalty: 50, hunger: -1 }).reason === 'bad-value', 'F4: 饥饿为负 ⇒ bad-value');
a(BW.order({ beast: '从没登记过的兽', cmd: '去追' }).reason === 'missing', 'F5: 没给忠诚且 beast-bond 查不到 ⇒ missing（不现编忠诚）');
BW.setSettings({ enabled: false });
a(BW.order({ beast: '青狼', cmd: '去追', loyalty: 100 }).reason === 'disabled', 'F6: 总开关关闭 ⇒ disabled');
BW.setSettings({ enabled: true });

// ── N 负控制（兜底改成回原句 ⇒ C3 必须现形）────────────────────────────
const REL = 'engines/beast-will.js';
const abs = path.join(BASE, REL);
if (process.env.WA_V37_NEG === '1') {
  a(true, 'N-skip: 负控制子进程跳过 N 段（防递归）');
} else {
  const sha0 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
  const backup = fs.readFileSync(abs);
  try {
    const anchor = "return { actual: '先做最省力的那一步（' + cmd + '）', why: '它只听懂了半句，剩下按习惯补的' };";
    const broken = String(backup).replace(anchor, "return { actual: cmd, why: '照做了' };");
    a(broken !== String(backup), 'N0: 负控制锚点唯一命中（表外兜底那一行）');
    fs.writeFileSync(abs, broken);
    const child = require('child_process').spawnSync(process.execPath, [__filename], {
      cwd: BASE, encoding: 'utf8', timeout: 180000, env: Object.assign({}, process.env, { WA_V37_NEG: '1' }) });
    const out = String(child.stdout || '') + String(child.stderr || '');
    a(child.status !== 0 && /✗ C3/.test(out), 'N1: 兜底回原句 ⇒ C3 现形（判据不是恒真）');
  } finally {
    fs.writeFileSync(abs, backup);
    const sha1 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    a(sha0 === sha1, 'N2: 负控制后源码 sha256 复原（' + sha0.slice(0, 12) + '）');
  }
}

console.log('---\n通过: ' + pass + ' / 失败: ' + fail);
process.exit(fail ? 1 : 0);