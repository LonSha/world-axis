#!/usr/bin/env node
// WorldAxis tests/v37-ex04-v2647.js (v2.647.0) — EXV37-04 分裂后席位再分配 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「分裂之后席位怎么分」最容易死在四种假绿上：
//     ① **不守恒**：两派之和 ≠ 原席位数（多出来的是凭空造的，少掉的是静默丢的）；
//     ② **零权重派倒欠**：权重 0 的一派算出负席位，看起来「有数」其实是坏数据；
//     ③ **合派回不去**：`rejoin` 写成了「把两派加起来当新总数」，原表再也对不上；
//     ④ **同一个人被分到两边**：权重算两次，守恒假性成立而人数是错的。
//   本锁对四面各咬一条，并咬**另一侧**（同权时余数给原派，而不是随机给）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：七处接线逐处点名 + 三源系数写死在一处。
//   B 守恒：四组不同权重/席位下，两派之和恒等于原席位（与库存）。
//   C 零权重：权重 0 的一派得 0 席（不是负、也不凭空补 1）。
//   D 合派：席位回原数、状态记 rejoined、二次合派拒收。
//   E 拒收：missing-fields / bad-seats / bad-stock / bad-branches / already-split / missing / disabled。
//   N 负控制：把「余数补回」删掉 ⇒ B 段守恒必须现形。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex04-v2647: EXV37-04 分裂后席位再分配 ===');

const REL = 'engines/schism-seats.js';
a(exists(REL), 'A1: engines/schism-seats.js 在位');
a(read('index.js').indexOf("'engines/schism-seats.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/schism-seats.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/schism-seats.js': 'schismSeats'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'schismSeats.stat'") >= 0, 'A5: ROUTES 已接');
a(read('core/store.js').indexOf('schismSeats: {') >= 0, 'A6: 骨架已在 defaultWorldState 物化');
a(read('core/store.js').indexOf("'schismSeats.items'") >= 0, 'A7: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'schismSeats.items'") >= 0, 'A8: evict.SITES 已登记');
const src = read(REL);
a(src.indexOf('WA.schismSeats = {') >= 0, 'A9: 自述命名空间 schismSeats 在位');
a(/module:\s*'schismSeats'/.test(src), 'A10: 设置面登记的 module 是真实命名空间');
a(src.indexOf('const W_PRESTIGE = 2, W_KIN = 1, W_REGION = 1;') >= 0, 'A11: 三源系数写死在一处（2 / 1 / 1）');
a(src.indexOf('const rem = total - a - b;') >= 0, 'A12: 余数被显式算出来（守恒不靠四舍五入碰运气）');

require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.schismSeats) require('../engines/schism-seats.js');
const SS = WA.schismSeats;
a(!!SS && typeof SS.split === 'function', 'A13: 装载后 WA.schismSeats.split 可用');

function fresh() { WA.store.transact(function (d) { d.schismSeats = { items: {} }; }, 'v37ex04:reset'); }
function mk(who, prestige, kin, region) { return { who: who, prestige: prestige, kin: kin, region: region }; }

// ── B 守恒（席位与库存两侧都咬）───────────────────────────────────────
fresh();
const b1 = SS.split({ faction: '青帮', why: '老账翻出来', seats: 10, stock: 100,
  keep: { who: '旧派', members: [mk('甲', 5, 2, 1), mk('乙', 3, 0, 0)] },
  split: { who: '新派', members: [mk('丙', 1, 1, 1)] } });
a(b1.ok === true && b1.weight.keep === 19 && b1.weight.split === 4, 'B1: 权重按 2/1/1 算（旧派 5×2+2+1 与 3×2 ⇒ 19 · 新派 1×2+1+1 ⇒ 4）');
a(b1.seats.keep + b1.seats.split === b1.seats.total, 'B2: 10 席分完之和 = 10（守恒）');
a(b1.seats.keep === 9 && b1.seats.split === 1, 'B3: 19:4 ⇒ floor 8+1 余 1 给权重高的旧派 ⇒ 9 / 1');
a(b1.stock.keep + b1.stock.split === 100, 'B4: 库存 100 分完之和 = 100（守恒）');
const b5 = SS.split({ faction: '漕帮', why: '分家', seats: 7, stock: 3,
  keep: { who: '长房', members: [mk('丁', 1, 0, 0)] },
  split: { who: '二房', members: [mk('戊', 1, 0, 0)] } });
a(b5.ok === true && (b5.seats.keep + b5.seats.split) === 7 && b5.seats.keep === 4,
  'B5: 同权重（2:2）⇒ 余数给原派（4 / 3），不是随机给');
a((b5.stock.keep + b5.stock.split) === 3, 'B6: 小库存（3）也守恒');
const b7 = SS.split({ faction: '盐帮', why: '分家', seats: 1,
  keep: { who: '长房', members: [mk('己', 0, 0, 3)] },
  split: { who: '二房', members: [mk('庚', 0, 2, 0)] } });
a(b7.ok === true && (b7.seats.keep + b7.seats.split) === 1, 'B8: 只 1 席时也守恒（不会两派各得 1）');

// ── C 零权重派 ────────────────────────────────────────────────────────
fresh();
const c1 = SS.split({ faction: '零派', why: '新人没人撑', seats: 10,
  keep: { who: '旧派', members: [mk('甲', 2, 0, 0)] },
  split: { who: '新派', members: [mk('乙', 0, 0, 0)] } });
a(c1.ok === true && c1.seats.split === 0 && c1.seats.keep === 10, 'C1: 零权重派得 0 席（不是负、也不补 1）');
a(c1.weight.split === 0, 'C2: 零权重如实报 0（不是 null）');
const c3 = SS.split({ faction: '全零派', why: '谁都没威望', seats: 6,
  keep: { who: '旧派', members: [mk('丙', -3, 0, 0)] },
  split: { who: '新派', members: [mk('丁', 0, 0, 0)] } });
a(c3.ok === true && c3.seats.keep + c3.seats.split === 6 && c3.seats.keep === 6,
  'C3: 负威望按 0 算，双零权重时全给原派（仍然守恒）');

// ── D 合派 ────────────────────────────────────────────────────────────
fresh();
SS.split({ faction: '镖局', why: '分家', seats: 9, stock: 40,
  keep: { who: '总号', members: [mk('甲', 3, 0, 0)] },
  split: { who: '分号', members: [mk('乙', 1, 0, 0)] } });
const d1 = SS.rejoin({ faction: '镖局' });
a(d1.ok === true && d1.seats.total === 9 && d1.stock.total === 40, 'D1: 合派后席位/库存回到原数（9 / 40）');
a(d1.state === 'rejoined', 'D2: 状态记 rejoined');
a(SS.read({ id: '镖局' }).row.history.length === 2, 'D3: 分裂与合派各留一条痕（history 两条）');
a(SS.rejoin({ faction: '镖局' }).reason === 'already-rejoined', 'D4: 二次合派被拒收（不许把数再加一遍）');

// ── E 拒收 ────────────────────────────────────────────────────────────
fresh();
a(SS.split({ why: 'x', seats: 3 }).reason === 'missing-fields', 'E1: 不说哪一派 ⇒ missing-fields');
a(SS.split({ faction: 'A', seats: 3 }).reason === 'missing-fields', 'E2: 不说为什么裂 ⇒ missing-fields');
a(SS.split({ faction: 'A', why: 'x', seats: -1 }).reason === 'bad-seats', 'E3: 负席位 ⇒ bad-seats');
a(SS.split({ faction: 'A', why: 'x', seats: 3, stock: -5 }).reason === 'bad-stock', 'E4: 负库存 ⇒ bad-stock');
a(SS.split({ faction: 'A', why: 'x', seats: 3,
  keep: { who: '旧', members: [mk('甲', 1, 0, 0)] },
  split: { who: '新', members: [mk('甲', 1, 0, 0)] } }).reason === 'bad-branches',
  'E5: 同一个人分到两派 ⇒ bad-branches（守恒会假性成立，人数是错的）');
SS.split({ faction: 'B', why: 'x', seats: 3,
  keep: { who: '旧', members: [mk('乙', 1, 0, 0)] },
  split: { who: '新', members: [mk('丙', 1, 0, 0)] } });
a(SS.split({ faction: 'B', why: 'x', seats: 3,
  keep: { who: '旧', members: [mk('乙', 1, 0, 0)] },
  split: { who: '新', members: [mk('丙', 1, 0, 0)] } }).reason === 'already-split',
  'E6: 同一派二次分裂 ⇒ already-split（席位不许二次切分）');
a(SS.read({ id: '不存在的派' }).reason === 'missing', 'E7: 读不存在的派 ⇒ missing');
SS.setSettings({ enabled: false });
a(SS.split({ faction: 'C', why: 'x', seats: 1,
  keep: { who: '旧', members: [mk('丁', 1, 0, 0)] },
  split: { who: '新', members: [mk('戊', 1, 0, 0)] } }).reason === 'disabled', 'E8: 总开关关闭 ⇒ disabled');
SS.setSettings({ enabled: true });

// ── N 负控制（删掉余数补回 ⇒ 守恒必须现形）────────────────────────────
const abs = path.join(BASE, REL);
if (process.env.WA_V37_NEG === '1') {
  a(true, 'N-skip: 负控制子进程跳过 N 段（防递归）');
} else {
  const sha0 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
  const backup = fs.readFileSync(abs);
  try {
    const anchor = 'if (rem > 0) { if (ws > wk) b += rem; else a += rem; }';
    const broken = String(backup).replace(anchor, '/* NEG：余数丢了 —— 守恒靠四舍五入碰运气 */');
    a(broken !== String(backup), 'N0: 负控制锚点唯一命中（余数补回那一行）');
    fs.writeFileSync(abs, broken);
    const child = require('child_process').spawnSync(process.execPath, [__filename], {
      cwd: BASE, encoding: 'utf8', timeout: 180000, env: Object.assign({}, process.env, { WA_V37_NEG: '1' }) });
    const out = String(child.stdout || '') + String(child.stderr || '');
    a(child.status !== 0 && /✗ B2/.test(out), 'N1: 余数丢了 ⇒ B2 现形（守恒判据不是恒真）');
  } finally {
    fs.writeFileSync(abs, backup);
    const sha1 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    a(sha0 === sha1, 'N2: 负控制后源码 sha256 复原（' + sha0.slice(0, 12) + '）');
  }
}

console.log('---\n通过: ' + pass + ' / 失败: ' + fail);
process.exit(fail ? 1 : 0);