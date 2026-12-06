#!/usr/bin/env node
// WorldAxis tests/v37-ex09-v2647.js (v2.647.0) — EXV37-09 运输风险与损耗 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「运输损耗」最容易死在五种假绿上：
//     ① **损耗恒为 0**：算了个费率却永远不少货（等于没算）；
//     ② **零风险也掉货**：官道上也会莫名少两件（把「有风险」当成「总是有风险」）；
//     ③ **查扣只扣一样**：货没了钱还在，或钱扣了货还在（两种都是假的疼）；
//     ④ **罚不起也照走**：钱不够罚款，先扣货、罚款赊着（原子性破了）；
//     ⑤ **地形表外也认**：遇到不认识的地形按 0 算（静默当平地）。
//   本锁对五面各咬一条，并咬**另一侧**（零风险必零损耗）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：七处接线逐处点名 + 地形表 / 查扣阈值 / 罚率写死在一处。
//   B 双侧：官道（基率 0）⇒ 损耗恰为 0；山路 / 雪岭 ⇒ 损耗必 > 0 且至少 1 件。
//   C 查扣：货清零与罚钱同时发生（两个布尔同时为真），且金额可复算。
//   D 原子：罚不起 ⇒ 整笔拒收（cost-short），且本账不新增一趟。
//   E 追查加成：有人在查你（线索总量够）⇒ 费率上升，查扣跟着发生或损耗变大。
//   F 拒收：unknown-terrain / missing-fields / bad-qty / missing / disabled。
//   N 负控制：把「费率 > 0 至少损耗 1 件」改成 0 ⇒ B 必须现形。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex09-v2647: EXV37-09 运输风险与损耗 ===');

const REL = 'engines/haul-risk.js';
a(exists(REL), 'A1: engines/haul-risk.js 在位');
a(read('index.js').indexOf("'engines/haul-risk.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/haul-risk.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/haul-risk.js': 'haulRisk'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'haulRisk.stat'") >= 0, 'A5: ROUTES 已接（stat 只读口）');
a(read('engines/action-desk-routes.js').indexOf("'haulRisk.travel'") >= 0, 'A6: 写口 travel 在 ROUTES 里有名字');
a(read('engines/action-desk-routes.js').indexOf("'haulRisk.plan'") >= 0, 'A7: 只读口 plan 在 ROUTES 里有名字');
a(read('core/store.js').indexOf('haulRisk: {') >= 0, 'A8: 骨架已在 defaultWorldState 物化');
a(read('core/store.js').indexOf("'haulRisk.items'") >= 0, 'A9: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'haulRisk.items'") >= 0, 'A10: evict.SITES 已登记');
const src = read(REL);
a(src.indexOf('WA.haulRisk = {') >= 0, 'A11: 自述命名空间 haulRisk 在位');
a(/module:\s*'haulRisk'/.test(src), 'A12: 设置面登记的 module 是真实命名空间');
a(src.indexOf("const SEIZE_AT = 0.5;") >= 0 && src.indexOf("const SEIZE_FINE = 3;") >= 0,
  'A13: 查扣阈值 0.5 / 每件罚 3 写死在一处');
a(/'官道': 0/.test(src) && /'雪岭': 0\.25/.test(src), 'A14: 地形表里既有基率 0（官道）也有高风险（雪岭）');
a(src.indexOf('const CAP = 200;') >= 0, 'A15: 容器上界 200（与 __BOUNDED_CAPS / evict 同数）');
require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.haulRisk) require('../engines/haul-risk.js');
const HR = WA.haulRisk;
a(!!HR && typeof HR.travel === 'function', 'A16: 装载后 WA.haulRisk.travel 可用');
function fresh() {
  WA.store.transact(function (d) { d.haulRisk = { items: {} }; d.pursuitChain = { items: {} }; }, 'v37ex09:reset');
}
// ── B 双侧（零风险必 0 / 有风险必 > 0）────────────────────────────────
fresh();
const b0 = HR.plan({ route: '清河渡', terrain: '官道', qty: 20 });
a(b0.ok === true && b0.rate === 0 && b0.expectedLoss === 0 && b0.qtyOut === 20,
  'B1: 官道（基率 0）⇒ 费率 0、损耗恰为 0、到货 20（另一侧：不许无端掉货）');
const b1 = HR.plan({ route: '黑风口', terrain: '山路', qty: 20 });
a(b1.ok === true && b1.rate > 0 && b1.expectedLoss > 0, 'B2: 山路（基率 0.12）⇒ 损耗 > 0（' + b1.expectedLoss + ' 件）');
const b2 = HR.plan({ route: '断魂岭', terrain: '雪岭', qty: 1 });
a(b2.expectedLoss === 1,
  'B3: 1 件货走雪岭 ⇒ 损耗仍是 1（不许「算出来四舍五入成 0」—— 高风险路必掉货）');
const b3 = HR.plan({ route: '黑风口', terrain: '山路', qty: 100 });
a(b3.expectedLoss === 12, 'B4: 100 件走山路 ⇒ 12 件（100 × 0.12，可复算）');
const b4 = HR.travel({ route: '清河渡', terrain: '官道', goods: '粮', qty: 20, money: 50 });
a(b4.ok === true && b4.qtyOut === 20 && b4.lost === 0 && b4.moneyOut === 50 && b4.seized === false,
  'B5: 真的走一趟官道 ⇒ 货不少、钱不动、没被查扣');
// ── C 查扣（货与钱同时变）─────────────────────────────────────────────
const c0 = HR.travel({ route: '断魂岭', terrain: '雪岭', risk: 0.3, goods: '私盐', qty: 10, money: 100 });
a(c0.ok === true && c0.seized === true, 'C1: 雪岭（0.25）叠风险 0.3 ⇒ 费率 0.55 ≥ 0.5 ⇒ 查扣');
a(c0.qtyOut === 0 && c0.lost === 10, 'C2: 查扣 ⇒ 货清零（10 → 0）');
a(c0.fine === 30 && c0.moneyOut === 70, 'C3: 查扣 ⇒ 罚 10×3=30，钱 100 → 70');
a(c0.goodsChanged === true && c0.moneyChanged === true, 'C4: 「货变了」与「钱变了」两个布尔同时为真（不许只扣一样）');
const c1 = HR.read({ id: c0.id });
a(c1.ok === true && c1.seized === true && c1.fine === 30 && c1.moneyIn === 100 && c1.moneyOut === 70,
  'C5: 本账把这一趟记全了（进/出/罚/货量，可复算）');
// ── D 原子（罚不起就整笔不成立）──────────────────────────────────────
const d0 = HR.read();
const n0 = d0.count;
const d1 = HR.travel({ route: '断魂岭', terrain: '雪岭', risk: 0.3, goods: '私盐', qty: 10, money: 10 });
a(d1.ok === false && d1.reason === 'cost-short' && d1.need === 30 && d1.got === 10,
  'D1: 只带 10 钱而罚款要 30 ⇒ cost-short（need/got 都报出来）');
a(HR.read().count === n0, 'D2: 拒收后本账趟数不变（没有「先扣货、罚款赊着」）');
const d2 = HR.travel({ route: '断魂岭', terrain: '雪岭', risk: 0.3, goods: '私盐', qty: 10, money: 30 });
a(d2.ok === true && d2.moneyOut === 0 && d2.qtyOut === 0,
  'D3: 恰好的 30 钱 ⇒ 能走，钱清零、货清零（边界上仍成立）');
// ── E 追查加成（有人在查你 ⇒ 路上更险）────────────────────────────────
fresh();
if (!WA.pursuitChain) require('../engines/pursuit-chain.js');
WA.pursuitChain.witness({ chain: '私盐案', who: '林砚', place: '黑风口', clue: '一', level: 3 });
WA.pursuitChain.witness({ chain: '私盐案', who: '林砚', place: '黑风口', clue: '二', level: 2 });
const e0 = HR.plan({ route: '黑风口', terrain: '山路', qty: 10 });
a(e0.pursuit && e0.pursuit.chains.length === 1 && e0.rate === 0.22,
  'E1: 黑风口有一条在查的链（总 5）⇒ 费率 0.12 + 0.1 = 0.22');
const e1 = HR.plan({ route: '清河渡', terrain: '山路', qty: 10 });
a(e1.rate === 0.12, 'E2: 地点对不上的链不加成（不是「全城都更险」）');
const e2 = HR.plan({ route: '黑风口', terrain: '官道', qty: 10 });
a(e2.rate === 0.1 && e2.expectedLoss === 1, 'E3: 官道 + 被查 ⇒ 费率 0.1、仍必掉 1 件（加成真的进了计算）');
// ── F 拒收 ────────────────────────────────────────────────────────────
fresh();
a(HR.plan({ route: '某路', terrain: '黄泉道', qty: 5 }).reason === 'unknown-terrain',
  'F1: 地形表外 ⇒ unknown-terrain（不静默当平地）');
a(HR.plan({ route: '某路', qty: 5 }).reason === 'missing-fields', 'F2: 不说地形 ⇒ missing-fields');
a(HR.plan({ route: '某路', terrain: '官道', qty: 0 }).reason === 'bad-qty', 'F3: 运 0 件 ⇒ bad-qty');
a(HR.read({ id: '没有这一趟' }).reason === 'missing', 'F4: 读没有的趟 ⇒ missing');
HR.setSettings({ enabled: false });
a(HR.plan({ route: '某路', terrain: '官道', qty: 5 }).reason === 'disabled', 'F5: 总开关关闭 ⇒ disabled');
HR.setSettings({ enabled: true });
// ── N 负控制（把「至少 1 件」改成 0 ⇒ B 必须现形）─────────────────────
const abs = path.join(BASE, REL);
if (process.env.WA_V37_NEG === '1') {
  a(true, 'N-skip: 负控制子进程跳过 N 段（防递归）');
} else {
  const sha0 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
  const backup = fs.readFileSync(abs);
  try {
    const anchor = 'const expectedLoss = rate <= 0 ? 0 : Math.max(1, Math.round(qty * rate));';
    const broken = String(backup).replace(anchor, 'const expectedLoss = 0;   /* NEG：损耗恒为 0 */');
    a(broken !== String(backup), 'N0: 负控制锚点唯一命中（期望损耗那一行）');
    fs.writeFileSync(abs, broken);
    const child = require('child_process').spawnSync(process.execPath, [__filename], {
      cwd: BASE, encoding: 'utf8', timeout: 180000, env: Object.assign({}, process.env, { WA_V37_NEG: '1' })
    });
    const out = String(child.stdout || '') + String(child.stderr || '');
    a(child.status !== 0 && /✗ B2/.test(out), 'N1: 损耗恒为 0 ⇒ B2 现形（高风险路必掉货不是恒真）');
  } finally {
    fs.writeFileSync(abs, backup);
    const sha1 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    a(sha0 === sha1, 'N2: 负控制后源码 sha256 复原（' + sha0.slice(0, 12) + '）');
  }
}
console.log('---\n通过: ' + pass + ' / 失败: ' + fail);
if (fail) process.exit(1);