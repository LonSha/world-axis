#!/usr/bin/env node
// WorldAxis tests/v37-ex07-v2647.js (v2.647.0) — EXV37-07 讨价还价会话 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「讲价」最容易死在五种假绿上：
//     ① **还价是假的**：出价低于成本也直接成交（卖主永远答应）；
//     ② **耐心不存在**：压到底也不谈崩，玩家可以无限砍；
//     ③ **谈崩不留痕**：翻脸了，关系账上什么都没有；
//     ④ **成交价出界**：成交价能低于成本或高于标价（两侧都是真的会赔钱/多收）；
//     ⑤ **一口价冒充会话**：只有 open 没有 offer/counter，等于没做。
//   本锁对四面各咬一条，并咬**另一侧**（该成交时必成交）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：七处接线逐处点名 + 三个口径（耐心 / 默认值 / 容器上界）写死在一处。
//   B 低于成本必还价（不许成交、不许亏本）。
//   C 耐心耗尽必谈崩，且 `playerGrudge` 里真的多了一笔。
//   D 成交价必落在 [cost, ask]（两侧：高过标价被夹、接受还价按还价）。
//   E 拒收：missing-fields / bad-price / already-open / not-open / no-pending / disabled。
//   N 负控制：把 `closeAt` 的夹子拆掉 ⇒ D 必须现形。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex07-v2647: EXV37-07 讨价还价会话 ===');

const REL = 'engines/bargain-session.js';
a(exists(REL), 'A1: engines/bargain-session.js 在位');
a(read('index.js').indexOf("'engines/bargain-session.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/bargain-session.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/bargain-session.js': 'bargainSession'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'bargainSession.stat'") >= 0, 'A5: ROUTES 已接（stat 只读口）');
a(read('engines/action-desk-routes.js').indexOf("'bargainSession.offer'") >= 0, 'A6: 写口 offer 在 ROUTES 里有名字');
a(read('engines/action-desk-routes.js').indexOf("'bargainSession.counter'") >= 0, 'A7: 写口 counter 在 ROUTES 里有名字');
a(read('engines/action-desk-routes.js').indexOf("'bargainSession.settle'") >= 0, 'A8: 写口 settle 在 ROUTES 里有名字');
a(read('core/store.js').indexOf('bargainSession: {') >= 0, 'A9: 骨架已在 defaultWorldState 物化');
a(read('core/store.js').indexOf("'bargainSession.items'") >= 0, 'A10: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'bargainSession.items'") >= 0, 'A11: evict.SITES 已登记');
const src = read(REL);
a(src.indexOf('WA.bargainSession = {') >= 0, 'A12: 自述命名空间 bargainSession 在位');
a(/module:\s*'bargainSession'/.test(src), 'A13: 设置面登记的 module 是真实命名空间');
a(src.indexOf('const CAP = 200;') >= 0, 'A14: 容器上界 200（与 __BOUNDED_CAPS / evict 同数）');
a(/open:\s*open,\s*offer:\s*offer,\s*counter:\s*counter,\s*settle:\s*settle/.test(src),
  'A15: 四条会话动作同时导出（只有 open 的一口价不算会话）');
require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.playerGrudge) require('../engines/player-grudge.js');
if (!WA.bargainSession) require('../engines/bargain-session.js');
const BS = WA.bargainSession;
a(!!BS && typeof BS.offer === 'function', 'A16: 装载后 WA.bargainSession.offer 可用');
function fresh() {
  WA.store.transact(function (d) { d.bargainSession = { items: {} }; d.playerGrudge = []; }, 'v37ex07:reset');
}
// ── B 低于成本必被还价（不是成交）──────────────────────────────────────
fresh();
const b0 = BS.open({ item: '青瓷瓶', seller: '王掌柜', ask: 100, cost: 60, patience: 3 });
a(b0.ok === true && b0.ask === 100 && b0.cost === 60 && b0.patience === 3, 'B1: 开一场会话（标价 100 / 成本 60 / 耐心 3）');
const b1 = BS.offer({ id: b0.id, n: 40 });
a(b1.ok === true && b1.verdict === 'countered', 'B2: 出 40（低于成本 60）⇒ 不成交，还价');
a(b1.counter === 60 && b1.why === 'below-cost', 'B3: 还价恰好是成本 60（why=below-cost，卖主不亏本卖）');
a(BS.read({ id: b0.id }).state === 'open', 'B4: 这一轮之后会话仍是 open（没被静默成交）');
const b2 = BS.offer({ id: b0.id, n: 70 });
a(b2.verdict === 'countered' && b2.counter === 85 && b2.why === 'split',
  'B5: 出 70（在成本与标价之间）⇒ 还价到中位 85（可复算：(70+100)/2）');
a(b2.patience === 1, 'B6: 两轮下来耐心 3→1（每轮掉一格）');
// ── C 耐心耗尽必谈崩 + grudge 留痕 ─────────────────────────────────────
const c0 = WA.playerGrudge.add ? (WA.playerGrudge.list ? WA.playerGrudge.list() : null) : null;
const before = (c0 && Array.isArray(c0.rows)) ? c0.rows.length : (c0 && Array.isArray(c0.items) ? c0.items.length : 0);
const c1 = BS.offer({ id: b0.id, n: 65 });
a(c1.ok === true && c1.verdict === 'broke' && c1.patience === 0, 'C1: 第三轮压价 ⇒ 谈崩（broke，耐心 0）');
a(!!c1.grudge, 'C2: 谈崩回执里带 grudge 字段（有没有记上，当场说）');
const c2 = BS.read({ id: b0.id });
a(c2.state === 'broke', 'C3: 会话状态记 broke（终态）');
a(c2.grudge && c2.grudge.ok === true, 'C4: playerGrudge 里真的记上了（' + JSON.stringify(c2.grudge && c2.grudge.reason) + '）');
const c3 = WA.playerGrudge.list ? WA.playerGrudge.list() : null;
const after = (c3 && Array.isArray(c3.rows)) ? c3.rows.length : (c3 && Array.isArray(c3.items) ? c3.items.length : 0);
a(after > before, 'C5: 关系账条数真的多了（' + before + ' → ' + after + '），不是本模块自言自语');
a(BS.offer({ id: b0.id, n: 99 }).reason === 'not-open', 'C6: 谈崩之后再出价 ⇒ not-open（崩了就是崩了）');
a(BS.settle({ id: b0.id }).reason === 'not-open', 'C7: 谈崩之后想成交 ⇒ not-open');
// ── D 成交价必落在 [cost, ask]（两侧）─────────────────────────────────
fresh();
const d1 = BS.open({ item: '旧弓', seller: '李匠', ask: 50, cost: 30, patience: 4 });
const d2 = BS.offer({ id: d1.id, n: 35 });
a(d2.verdict === 'countered' && d2.counter === 42.5, 'D1: 出 35 ⇒ 还价 42.5（(35+50)/2）');
const d3 = BS.counter({ id: d1.id, n: 50 });
a(d3.ok === true && d3.verdict === 'settled' && d3.price === 50, 'D2: 接受还价后按 50 成交（成交价 = 标价上限）');
a(d3.price <= d3.ask && d3.price >= d3.cost, 'D3: 成交价落在 [成本, 标价] 内');
fresh();
const e1 = BS.open({ item: '马鞍', seller: '赵贩', ask: 80, cost: 40, patience: 4 });
const e2 = BS.offer({ id: e1.id, n: 200 });
a(e2.verdict === 'settled' && e2.price === 80 && e2.clamped === true && e2.raw === 200,
  'D4: 出 200（高过标价）⇒ 按标价 80 成交，且回执写 clamped + raw=200（夹了就是夹了）');
a(e2.price <= e2.ask, 'D5: 卖家不许多收（成交价不超过标价）');
fresh();
const f1 = BS.open({ item: '灯油', seller: '孙婆', ask: 20, cost: 20, patience: 2 });
const f2 = BS.settle({ id: f1.id });
a(f2.ok === false && f2.reason === 'no-pending', 'D6: 一个字没说就想成交 ⇒ no-pending（不许凭空给价）');
const f3 = BS.offer({ id: f1.id, n: 20 });
a(f3.verdict === 'settled' && f3.price === 20, 'D7: 出价等于成本 ⇒ 成交价恰在成本下界');
// ── E 拒收 ────────────────────────────────────────────────────────────
fresh();
a(BS.open({ item: '刀', ask: 10 }).reason === 'missing-fields', 'E1: 不说卖主 ⇒ missing-fields');
a(BS.open({ item: '刀', seller: '甲', ask: 0, cost: 0 }).reason === 'bad-price', 'E2: 标价 0 ⇒ bad-price');
a(BS.open({ item: '刀', seller: '乙', ask: 10, cost: 20 }).reason === 'bad-price', 'E3: 标价低于成本 ⇒ bad-price（why=ask<cost）');
const g1 = BS.open({ item: '刀', seller: '丙', ask: 10, cost: 5 });
a(BS.open({ item: '刀', seller: '丙', ask: 10, cost: 5 }).reason === 'session-already-open', 'E4: 同一物同一卖主再开一场 ⇒ session-already-open');
a(BS.offer({ id: '根本没有的会话', n: 5 }).reason === 'missing', 'E5: 出价到不存在的会话 ⇒ missing');
a(BS.offer({ id: g1.id, n: 0 }).reason === 'bad-offer', 'E6: 出价 0 ⇒ bad-offer');
a(BS.counter({ id: g1.id, n: 3 }).reason === 'no-pending', 'E7: 还没还价就 counter ⇒ no-pending');
BS.setSettings({ enabled: false });
a(BS.open({ item: '枪', seller: '丁', ask: 10, cost: 5 }).reason === 'disabled', 'E8: 总开关关闭 ⇒ disabled');
BS.setSettings({ enabled: true });
// ── N 负控制（拆掉 closeAt 的夹子 ⇒ D 段必须现形）──────────────────────
const abs = path.join(BASE, REL);
if (process.env.WA_V37_NEG === '1') {
  a(true, 'N-skip: 负控制子进程跳过 N 段（防递归）');
} else {
  const sha0 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
  const backup = fs.readFileSync(abs);
  try {
    const anchor = 'const price2 = round2(Math.min(row.ask, Math.max(row.cost, raw)));';
    const broken = String(backup).replace(anchor, 'const price2 = raw;   /* NEG：夹子被拆掉，成交价可以出界 */');
    a(broken !== String(backup), 'N0: 负控制锚点唯一命中（closeAt 的夹子那一行）');
    fs.writeFileSync(abs, broken);
    const child = require('child_process').spawnSync(process.execPath, [__filename], {
      cwd: BASE, encoding: 'utf8', timeout: 180000, env: Object.assign({}, process.env, { WA_V37_NEG: '1' })
    });
    const out = String(child.stdout || '') + String(child.stderr || '');
    a(child.status !== 0 && /✗ D4/.test(out), 'N1: 夹子拆掉 ⇒ D4 现形（成交价出界不是「反正也不会发生」）');
  } finally {
    fs.writeFileSync(abs, backup);
    const sha1 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    a(sha0 === sha1, 'N2: 负控制后源码 sha256 复原（' + sha0.slice(0, 12) + '）');
  }
}
console.log('---\n通过: ' + pass + ' / 失败: ' + fail);
if (fail) process.exit(1);