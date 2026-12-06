#!/usr/bin/env node
// WorldAxis tests/v37-ex08-v2647.js (v2.647.0) — EXV37-08 破产清算 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「清算」最容易死在四种假绿上：
//     ① **谁都能被清算**：净资产还是正的也照样被拿走东西；
//     ② **分钱没有规矩**：人情先拿、债主在后（或者干脆按出现顺序）；
//     ③ **清算完还欠着**：`left` 出现负数，等于凭空多还了一笔；
//     ④ **债主不上门**：破产只写在账上，场面上一句话都没有。
//   本锁对四面各咬一条，并咬**另一侧**（资可抵债时不许清算）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：七处接线逐处点名 + 优先级表 / 容器上界写死在一处。
//   B 净资产：负 ⇒ mustLiquidate；正 ⇒ 不许清算（双侧）。
//   C 分配：债 → 税 → 人情；分到钱光为止；`left` 永不为负；欠不完 ⇒ bankrupt。
//   D 上门：`visit` 至少产出一条场面事实，且带债主名与数额。
//   E 拒收：not-negative / missing-fields / bad-amount / bad-kind / missing。
//   N 负控制：把优先级表改成「人情先拿」⇒ C 必须现形。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex08-v2647: EXV37-08 破产清算 ===');

const REL = 'engines/insolvency.js';
a(exists(REL), 'A1: engines/insolvency.js 在位');
a(read('index.js').indexOf("'engines/insolvency.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/insolvency.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/insolvency.js': 'insolvency'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'insolvency.stat'") >= 0, 'A5: ROUTES 已接（stat 只读口）');
a(read('engines/action-desk-routes.js').indexOf("'insolvency.liquidate'") >= 0, 'A6: 写口 liquidate 在 ROUTES 里有名字');
a(read('engines/action-desk-routes.js').indexOf("'insolvency.visit'") >= 0, 'A7: 写口 visit 在 ROUTES 里有名字');
a(read('core/store.js').indexOf('insolvency: {') >= 0, 'A8: 骨架已在 defaultWorldState 物化');
a(read('core/store.js').indexOf("'insolvency.items'") >= 0, 'A9: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'insolvency.items'") >= 0, 'A10: evict.SITES 已登记');
const src = read(REL);
a(src.indexOf('WA.insolvency = {') >= 0, 'A11: 自述命名空间 insolvency 在位');
a(/module:\s*'insolvency'/.test(src), 'A12: 设置面登记的 module 是真实命名空间');
a(src.indexOf("const KIND_ORDER = { debt: 0, tax: 1, favor: 2 };") >= 0,
  'A13: 优先级表写死在一处（债 0 / 税 1 / 人情 2）');
a(src.indexOf('const CAP = 200;') >= 0, 'A14: 容器上界 200（与 __BOUNDED_CAPS / evict 同数）');
require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.insolvency) require('../engines/insolvency.js');
const IN = WA.insolvency;
a(!!IN && typeof IN.liquidate === 'function', 'A15: 装载后 WA.insolvency.liquidate 可用');
function fresh() {
  WA.store.transact(function (d) { d.insolvency = { items: {} }; }, 'v37ex08:reset');
}
const DEBTS = [
  { to: '钱庄', amount: 80, kind: 'debt' },
  { to: '里正', amount: 50, kind: 'tax' },
  { to: '邻居', amount: 30, kind: 'favor' }
];
// ── B 净资产（双侧）───────────────────────────────────────────────────
fresh();
const b0 = IN.assess({ who: '林砚', assets: { money: 100 }, debts: DEBTS });
a(b0.ok === true && b0.assets.total === 100 && b0.debts.total === 160, 'B1: 资产 100 / 负债 160（两个数都报出来）');
a(b0.net === -60 && b0.mustLiquidate === true, 'B2: 净资产 −60 ⇒ mustLiquidate（负数不许漂着）');
const b1 = IN.assess({ who: '林砚', assets: { money: 200 }, debts: DEBTS });
a(b1.net === 40 && b1.mustLiquidate === false, 'B3: 资产 200 ⇒ 净资产 +40，不许清算（另一侧）');
const b2 = IN.assess({ who: '林砚', assets: { money: 100, goods: [{ name: '粮', value: 40 }] }, debts: DEBTS });
a(b2.net === -20, 'B4: 货物估值也进资产（100 + 40 − 160 = −20）');
// ── C 分配（债 → 税 → 人情，钱光为止，left 永不为负）──────────────────
fresh();
const c0 = IN.liquidate({ who: '林砚', assets: { money: 100 }, debts: DEBTS });
a(c0.ok === true, 'C1: 净资产为负 ⇒ 清算成立');
a(c0.paid.length === 2 && c0.paid[0].to === '钱庄' && c0.paid[1].to === '里正',
  'C2: 拿到钱的顺序是 债 → 税（' + c0.paid.map(function (p) { return p.to; }).join(' → ') + '）；人情一分没拿到'
  + ' —— 说明 债务=80 先被付清，税只拿到余钱，人情排到最后');
a(c0.paid[0].paid === 80 && c0.paid[1].paid === 20,
  'C3: 钱庄拿满 80，里正只拿到剩下的 20（不是按比例分，是按顺序分）');
a(c0.unpaid.length === 2 && c0.unpaid[0].to === '里正' && c0.unpaid[0].rest === 30,
  'C4: 欠不完的进 unpaid，且写清还差多少（里正差 30）');
a(c0.left === 0, 'C5: 分完剩 0（100 − 80 − 20）');
a(c0.left >= 0, 'C6: left 不为负（清算不许凭空多还）');
a(c0.status === 'bankrupt', 'C7: 还有欠账 ⇒ 标 bankrupt（人还在、账没了）');
const c1 = IN.read({ who: '林砚' });
a(c1.ok === true && c1.status === 'bankrupt' && c1.net0 === -60, 'C8: 本账记下 net0=−60 与状态（可复算）');
// 另一侧：资可抵债时清算必被拒
const c2 = IN.liquidate({ who: '苏九', assets: { money: 200 }, debts: DEBTS });
a(c2.ok === false && c2.reason === 'not-negative' && c2.net === 40, 'C9: 资可抵债 ⇒ not-negative（清算不是随手可用的武器）');
// 刚好抵债
const c3 = IN.liquidate({ who: '陈五', assets: { money: 160 }, debts: DEBTS });
a(c3.ok === false && c3.reason === 'not-negative', 'C10: 净资产恰为 0 ⇒ 也不清算（>=0 一律拒）');
// 钱够但少一分
const c4 = IN.liquidate({ who: '周二', assets: { money: 159 }, debts: DEBTS });
a(c4.ok === true && c4.left === 0 && c4.status === 'bankrupt' && c4.unpaid.length === 1 && c4.unpaid[0].rest === 1,
  'C11: 只差 1 钱 ⇒ 照样清算，最后一笔差 1，left 仍是 0');
// ── D 上门（至少一条场面事实）──────────────────────────────────────────
const d0 = IN.visit({ who: '林砚' });
a(d0.ok === true && Array.isArray(d0.facts) && d0.facts.length === 2,
  'D1: 债主上门 ⇒ 产出 ' + (d0.facts ? d0.facts.length : 0) + ' 条场面事实（两条没清完的）');
a(/里正上门要 30/.test(d0.facts[0].text) && /还差 30/.test(d0.facts[0].text),
  'D2: 事实写清「谁来了、要多少、还差多少」（' + d0.facts[0].text + '）');
a(IN.read({ who: '林砚' }).visits === 1, 'D3: 上门的次数记在本账上（可复算）');
const d1 = IN.visit({ who: '钱庄' });
a(d1.ok === true && d1.facts.length === 0 && d1.status === 'unassessed',
  'D4: 没清算过的人上门 ⇒ 不假装分过钱（status=unassessed、facts 空）');
const d2 = IN.visit({ who: '赵六', debts: [{ to: '当铺', amount: 12, kind: 'debt' }] });
a(d2.ok === true && d2.facts.length === 1 && /当铺上门要 12/.test(d2.facts[0].text),
  'D5: 有清单没清算 ⇒ 也能上门，且说清「一分没给」');
// ── E 拒收 ────────────────────────────────────────────────────────────
fresh();
a(IN.assess({ assets: { money: 1 } }).reason === 'missing-fields', 'E1: 不说人 ⇒ missing-fields');
a(IN.assess({ who: '甲', assets: { money: 1 }, debts: [{ to: '乙', amount: 0, kind: 'debt' }] }).reason === 'bad-amount',
  'E2: 欠 0 钱 ⇒ bad-amount');
a(IN.assess({ who: '甲', assets: { money: 1 }, debts: [{ to: '乙', amount: 5, kind: '人情' }] }).reason === 'bad-kind',
  'E3: 债的种类不在表里 ⇒ bad-kind（带 allowed）');
a(IN.read({ who: '没这个人' }).reason === 'missing', 'E4: 读没有记录的人 ⇒ missing');
// 欠账清单没给 ⇒ 如实标 unstated（不假装算过）
const e5 = IN.assess({ who: '无账人' });
a(e5.ok === true && e5.debts.unstated === true && e5.debts.total === 0,
  'E5: 没给欠账清单 ⇒ debts.unstated=true（不假装算过）');
IN.setSettings({ enabled: false });
a(IN.assess({ who: '甲' }).reason === 'disabled', 'E6: 总开关关闭 ⇒ disabled');
IN.setSettings({ enabled: true });
// ── N 负控制（优先级表改反：人情先拿 ⇒ C2/C3 必须现形）────────────────
const abs = path.join(BASE, REL);
if (process.env.WA_V37_NEG === '1') {
  a(true, 'N-skip: 负控制子进程跳过 N 段（防递归）');
} else {
  const sha0 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
  const backup = fs.readFileSync(abs);
  try {
    const anchor = 'const KIND_ORDER = { debt: 0, tax: 1, favor: 2 };';
    const broken = String(backup).replace(anchor, 'const KIND_ORDER = { debt: 2, tax: 1, favor: 0 };   /* NEG：人情先拿 */');
    a(broken !== String(backup), 'N0: 负控制锚点唯一命中（优先级表那一行）');
    fs.writeFileSync(abs, broken);
    const child = require('child_process').spawnSync(process.execPath, [__filename], {
      cwd: BASE, encoding: 'utf8', timeout: 180000, env: Object.assign({}, process.env, { WA_V37_NEG: '1' })
    });
    const out = String(child.stdout || '') + String(child.stderr || '');
    a(child.status !== 0 && /✗ C2/.test(out), 'N1: 优先级改反 ⇒ C2 现形（顺序不是「反正都一样」）');
  } finally {
    fs.writeFileSync(abs, backup);
    const sha1 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    a(sha0 === sha1, 'N2: 负控制后源码 sha256 复原（' + sha0.slice(0, 12) + '）');
  }
}
console.log('---\n通过: ' + pass + ' / 失败: ' + fail);
if (fail) process.exit(1);