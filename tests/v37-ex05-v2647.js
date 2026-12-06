#!/usr/bin/env node
// WorldAxis tests/v37-ex05-v2647.js (v2.647.0) — EXV37-05 制度修复成本 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「制度会烂、也能修」最容易死在四种假绿上：
//     ① **不修也不烂**：`decayIfUnrepaired` 写了但计时器从没跨过阈值（4 回合口径写错）；
//     ② **付一半也能修**：代价不足时降一档 ⇒ 「代价」形同虚设（净增了不该有的好处）；
//     ③ **修完计时器不清零**：修好下一回合立刻又烂回去（玩家读起来像「修了没用」）；
//     ④ **到顶还在涨**：damage 无上限，读数会飘到 7、8。
//   本锁对四面各咬一条，并咬**另一侧**（不修必烂、修过必不烂）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：七处接线逐处点名 + 三个代价系数与两条上限写死在一处。
//   B 代价：`钱 = 品级×损坏×10`、`人望 = 损坏×2`、`天数 = 损坏×3`（逐字复算）。
//   C 烂：3 回合不烂、第 4 回合烂一档、到 5 档封顶。
//   D 修：代价不足整笔拒收（损坏不变）、付够降一档且计时器归零。
//   E 拒收：bad-tier / bad-damage / already-enrolled / missing / bad-pay / bad-rounds / already-sound / disabled。
//   N 负控制：把「代价不足拒收」拆掉 ⇒ D1 必须现形。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex05-v2647: EXV37-05 制度修复成本 ===');

const REL = 'engines/institution-repair.js';
a(exists(REL), 'A1: engines/institution-repair.js 在位');
a(read('index.js').indexOf("'engines/institution-repair.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/institution-repair.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/institution-repair.js': 'institutionRepair'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'institutionRepair.stat'") >= 0, 'A5: ROUTES 已接');
a(read('core/store.js').indexOf('institutionRepair: {') >= 0, 'A6: 骨架已在 defaultWorldState 物化');
a(read('core/store.js').indexOf("'institutionRepair.items'") >= 0, 'A7: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'institutionRepair.items'") >= 0, 'A8: evict.SITES 已登记');
const src = read(REL);
a(src.indexOf('WA.institutionRepair = {') >= 0, 'A9: 自述命名空间 institutionRepair 在位');
a(/module:\s*'institutionRepair'/.test(src), 'A10: 设置面登记的 module 是真实命名空间');
a(src.indexOf('const COST_MONEY = 10, COST_FAVOR = 2, COST_DAYS = 3;') >= 0, 'A11: 三个代价系数写死在一处（10 / 2 / 3）');
a(src.indexOf('const MAX_DAMAGE = 5;') >= 0 && src.indexOf('const DECAY_EVERY = 4;') >= 0, 'A12: 上限 5 档 / 每 4 回合掉一档 写死在一处');

require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.institutionRepair) require('../engines/institution-repair.js');
const IR = WA.institutionRepair;
a(!!IR && typeof IR.repair === 'function', 'A13: 装载后 WA.institutionRepair.repair 可用');

function fresh() { WA.store.transact(function (d) { d.institutionRepair = { items: {} }; }, 'v37ex05:reset'); }

// ── B 代价公式 ────────────────────────────────────────────────────────
fresh();
IR.enroll({ inst: '府衙', tier: 3, damage: 2 });
const b1 = IR.cost({ inst: '府衙' });
a(b1.ok === true && b1.cost.money === 60 && b1.cost.favor === 4 && b1.cost.days === 6,
  'B1: 品级 3 × 损坏 2 ⇒ 钱 60 / 人望 4 / 天 6（逐字复算）');
const b2 = IR.cost({ tier: 1, damage: 5 });
a(b2.ok === true && b2.cost.money === 50 && b2.cost.favor === 10 && b2.cost.days === 15,
  'B2: 没登记的按入参算（品级 1 × 损坏 5 ⇒ 50 / 10 / 15），且不造行');
a(IR.read({ inst: '不存在的衙门' }).reason === 'missing', 'B3: 算代价不造行（读不存在的仍是 missing）');

// ── C 不修必烂 ────────────────────────────────────────────────────────
fresh();
IR.enroll({ inst: '河工', tier: 2, damage: 0 });
const c1 = IR.decayIfUnrepaired({ rounds: 3 });
a(c1.ok === true && c1.count === 0, 'C1: 3 回合不修 ⇒ 还不烂（阈值 4 没到）');
const c2 = IR.decayIfUnrepaired({ rounds: 1 });
a(c2.ok === true && c2.count === 1 && IR.read({ inst: '河工' }).damage === 1, 'C2: 第 4 回合 ⇒ 烂一档');
const c3 = IR.decayIfUnrepaired({ rounds: 4 });
a(c3.ok === true && IR.read({ inst: '河工' }).damage === 2, 'C3: 再 4 回合 ⇒ 烂到第 2 档（计时器会累计）');
fresh();
IR.enroll({ inst: '城墙', tier: 1, damage: 5 });
const c4 = IR.decayIfUnrepaired({ rounds: 12 });
a(c4.ok === true && IR.read({ inst: '城墙' }).damage === 5, 'C4: 已到 5 档 ⇒ 再推 12 回合也不涨（有上限）');

// ── D 修 ──────────────────────────────────────────────────────────────
fresh();
IR.enroll({ inst: '驿站', tier: 2, damage: 2 });
const d1 = IR.repair({ inst: '驿站', pay: { money: 30, favor: 4, days: 6 } });
a(d1.ok === false && d1.reason === 'cost-short' && IR.read({ inst: '驿站' }).damage === 2,
  'D1: 钱只付一半 ⇒ 整笔拒收，损坏**不变**（不许净增）');
a(d1.short && d1.short.money === 10, 'D2: 拒收写明还差多少（钱差 10）');
const d3 = IR.repair({ inst: '驿站', pay: { money: 40, favor: 4, days: 6 } });
a(d3.ok === true && d3.damage === 1, 'D3: 付够 ⇒ 降一档（2 → 1）');
IR.decayIfUnrepaired({ rounds: 3 });
const d4 = IR.repair({ inst: '驿站', pay: { money: 20, favor: 2, days: 3 } });
a(d4.ok === true && d4.round === 0, 'D4: 修过 ⇒ 掉档计时器归零（不会下一回合立刻又烂）');
const d5 = IR.decayIfUnrepaired({ rounds: 3 });
a(d5.ok === true && d5.count === 0, 'D5: 归零后 3 回合内不烂（修过必不烂这一侧也咬）');

// ── E 拒收 ────────────────────────────────────────────────────────────
fresh();
a(IR.enroll({ inst: '空', tier: 9 }).reason === 'bad-tier', 'E1: 品级越界 ⇒ bad-tier');
a(IR.enroll({ inst: '空', tier: 1, damage: 9 }).reason === 'bad-damage', 'E2: 损坏越界 ⇒ bad-damage');
a(IR.enroll({ tier: 1 }).reason === 'missing-fields', 'E3: 不说是哪个制度 ⇒ missing-fields');
IR.enroll({ inst: '税关', tier: 1 });
a(IR.enroll({ inst: '税关', tier: 1 }).reason === 'already-enrolled', 'E4: 同一制度二次登记 ⇒ already-enrolled');
a(IR.repair({ inst: '税关', pay: { money: 1, favor: 1, days: 1 } }).reason === 'already-sound', 'E5: 本来就好好的 ⇒ already-sound（不许修出负损坏）');
IR.enroll({ inst: '破庙', tier: 2, damage: 2 });
a(IR.repair({ inst: '破庙', pay: { money: -1, favor: 1, days: 1 } }).reason === 'bad-pay', 'E6: 负数代价 ⇒ bad-pay');
a(IR.decayIfUnrepaired({ rounds: -1 }).reason === 'bad-rounds', 'E7: 负回合 ⇒ bad-rounds');
a(IR.repair({ inst: '没有的衙门', pay: { money: 999, favor: 99, days: 99 } }).reason === 'missing', 'E8: 未登记就修 ⇒ missing（不许静默建行）');
IR.setSettings({ enabled: false });
a(IR.decayIfUnrepaired({ rounds: 4 }).reason === 'disabled', 'E9: 总开关关闭 ⇒ disabled');
IR.setSettings({ enabled: true });

// ── N 负控制（拆掉代价不足拒收 ⇒ D1 必须现形）──────────────────────────
const abs = path.join(BASE, REL);
if (process.env.WA_V37_NEG === '1') {
  a(true, 'N-skip: 负控制子进程跳过 N 段（防递归）');
} else {
  const sha0 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
  const backup = fs.readFileSync(abs);
  try {
    const anchor = "if (Object.keys(short).length) { out = { ok: false, reason: 'cost-short', need: need, short: short }; noteFault('cost-short'); return false; }";
    const broken = String(backup).replace(anchor, "/* NEG：代价不足也放行 */");
    a(broken !== String(backup), 'N0: 负控制锚点唯一命中（代价不足拒收那一行）');
    fs.writeFileSync(abs, broken);
    const child = require('child_process').spawnSync(process.execPath, [__filename], {
      cwd: BASE, encoding: 'utf8', timeout: 180000, env: Object.assign({}, process.env, { WA_V37_NEG: '1' }) });
    const out = String(child.stdout || '') + String(child.stderr || '');
    a(child.status !== 0 && /✗ D1/.test(out), 'N1: 付一半也放行 ⇒ D1 现形（代价判据不是恒真）');
  } finally {
    fs.writeFileSync(abs, backup);
    const sha1 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    a(sha0 === sha1, 'N2: 负控制后源码 sha256 复原（' + sha0.slice(0, 12) + '）');
  }
}

console.log('---\n通过: ' + pass + ' / 失败: ' + fail);
process.exit(fail ? 1 : 0);