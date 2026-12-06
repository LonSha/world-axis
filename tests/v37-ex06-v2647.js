#!/usr/bin/env node
// WorldAxis tests/v37-ex06-v2647.js (v2.647.0) — EXV37-06 追查链 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「线索 → 收网」最容易死在四种假绿上：
//     ① **无线索也收网**：阈值判反了，`total=0` 也能 `net`（收网变成一句台词）；
//     ② **收网只在本模块记账**：`warrant` 里查不到那桩罪 ⇒ 官府根本不知道；
//     ③ **线索能无限攒**：等级没有上限，一条线索攒到 99 级；
//     ④ **打点不花钱**：`cover` 不需要代价，「消线索」变成免费橡皮。
//   本锁对四面各咬一条，并咬**另一侧**（达阈值必收网 / 收网后不许再加线索）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：七处接线逐处点名 + 三个口径（阈值 / 等级上限 / 打点单价）写死在一处。
//   B 阈值：无线索不收网；3 级还不够；5 级才收网。
//   C 收网留证：`warrant` 里真的多了那桩罪（不是本模块自言自语）。
//   D 查实：升级 +1 级、封顶 3 级、查不到的线索拒收。
//   E 打点：钱不够整笔拒收（线索数不变）、钱够才掉级、掉到 0 级线索消失。
//   F 拒收：missing-fields / bad-level / already-netted / missing / disabled。
//   N 负控制：把阈值判据改成 `total < 0` ⇒ B1 必须现形。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex06-v2647: EXV37-06 追查链 ===');

const REL = 'engines/pursuit-chain.js';
a(exists(REL), 'A1: engines/pursuit-chain.js 在位');
a(read('index.js').indexOf("'engines/pursuit-chain.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/pursuit-chain.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/pursuit-chain.js': 'pursuitChain'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'pursuitChain.stat'") >= 0, 'A5: ROUTES 已接');
a(read('core/store.js').indexOf('pursuitChain: {') >= 0, 'A6: 骨架已在 defaultWorldState 物化');
a(read('core/store.js').indexOf("'pursuitChain.items'") >= 0, 'A7: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'pursuitChain.items'") >= 0, 'A8: evict.SITES 已登记');
const src = read(REL);
a(src.indexOf('WA.pursuitChain = {') >= 0, 'A9: 自述命名空间 pursuitChain 在位');
a(/module:\s*'pursuitChain'/.test(src), 'A10: 设置面登记的 module 是真实命名空间');
a(src.indexOf('const NET_AT = 5;') >= 0 && src.indexOf('const MAX_LEVEL = 3;') >= 0
  && src.indexOf('const COVER_UNIT = 10;') >= 0, 'A11: 阈值 5 / 等级上限 3 / 打点单价 10 写死在一处');

require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.warrant) require('../engines/warrant.js');
if (!WA.pursuitChain) require('../engines/pursuit-chain.js');
const PC = WA.pursuitChain;
a(!!PC && typeof PC.net === 'function', 'A12: 装载后 WA.pursuitChain.net 可用');

function fresh() {
  WA.store.transact(function (d) { d.pursuitChain = { items: {} }; d.warrant = { rows: [] }; }, 'v37ex06:reset');
}

// ── B 阈值（无线索必不收网）────────────────────────────────────────────
fresh();
const b0 = PC.witness({ chain: '失窃案', who: '张三', place: '城南', clue: '目击者' });
a(b0.ok === true && b0.total === 1 && b0.need === 5, 'B1: 落一条线索 ⇒ 总量 1 / 阈值 5（两个数都报出来）');
const b1 = PC.net({ chain: '失窃案' });
a(b1.ok === false && b1.reason === 'not-ready' && b1.total === 1, 'B2: 只有 1 级线索 ⇒ 不收网（not-ready，带 total）');
PC.witness({ chain: '失窃案', who: '张三', clue: '赃物去向' });
PC.witness({ chain: '失窃案', who: '张三', clue: '同行的人' });
a(PC.read({ chain: '失窃案' }).total === 3, 'B3: 三条 1 级线索 ⇒ 总量 3（不是条数 3 与等级混算）');
a(PC.net({ chain: '失窃案' }).reason === 'not-ready', 'B4: 3 级仍不够 ⇒ 仍不收网（阈值是 5 不是 3）');
PC.witness({ chain: '失窃案', who: '张三', clue: '夜里的灯' });
PC.witness({ chain: '失窃案', who: '张三', clue: '马蹄印' });
a(PC.read({ chain: '失窃案' }).total === 5, 'B5: 五条 1 级线索 ⇒ 总量 5（刚好到阈值）');

// ── C 收网留证 ────────────────────────────────────────────────────────
const c0 = WA.warrant.read('张三');
a(c0.ok === true && (c0.records || []).length === 0, 'C0: 收网前 warrant 里没有这一桩（先证明它是空的）');
const c1 = PC.net({ chain: '失窃案', place: '城南' });
a(c1.ok === true && c1.total === 5, 'C1: 达阈值 ⇒ 收网成功');
const c2 = WA.warrant.read('张三');
a((c2.records || []).length >= 1, 'C2: warrant 里**真的多了那桩罪**（不是本模块自言自语）');
a(c2.records[0].charge && c2.records[0].charge.indexOf('收网') >= 0, 'C3: 罪名带得出处（' + c2.records[0].charge + '）');
a(PC.read({ chain: '失窃案' }).status === 'netted', 'C4: 本模块状态记 netted');
a(PC.net({ chain: '失窃案' }).reason === 'already-netted', 'C5: 同一案二次收网 ⇒ already-netted（幂等）');

// ── D 查实（升级 / 封顶 / 查不到）──────────────────────────────────────
fresh();
PC.witness({ chain: '纵火案', who: '李四', clue: '火起时他不在场', level: 1 });
const d1 = PC.investigate({ chain: '纵火案', clue: '火起时他不在场' });
a(d1.ok === true && d1.level === 2 && d1.total === 2, 'D1: 查实一次 ⇒ 该条线索升到 2 级、总量 2');
PC.investigate({ chain: '纵火案', clue: '火起时他不在场' });
const d2 = PC.investigate({ chain: '纵火案', clue: '火起时他不在场' });
a(d2.ok === false && d2.reason === 'maxed', 'D2: 到 3 级再查 ⇒ maxed（不许无限攒）');
a(PC.read({ chain: '纵火案' }).total === 3, 'D3: 封顶后总量是 3');
a(PC.investigate({ chain: '纵火案', clue: '凭空编的线索' }).reason === 'not-found', 'D4: 查不到的线索 ⇒ not-found');

// ── E 打点（消线索要花钱，且不许「消一半」）─────────────────────────────
fresh();
PC.witness({ chain: '私盐案', who: '王五', clue: '码头过秤', level: 3 });
const e1 = PC.cover({ chain: '私盐案', clue: '码头过秤', pay: { money: 10 } });
a(e1.ok === false && e1.reason === 'cost-short' && e1.need === 30,
  'E1: 3 级线索要 30 钱，只给 10 ⇒ 整笔拒收（need 写明）');
a(PC.read({ chain: '私盐案' }).total === 3, 'E2: 拒收后线索**没掉级**（没被「消一半」）');
const e3 = PC.cover({ chain: '私盐案', clue: '码头过秤', pay: { money: 30 } });
a(e3.ok === true && e3.total === 2, 'E3: 钱够 ⇒ 掉一级（3 → 2），总量跟着掉');
PC.witness({ chain: '私盐案', who: '王五', clue: '账簿' });
const e4 = PC.cover({ chain: '私盐案', clue: '账簿', pay: { money: 10 } });
a(e4.ok === true && e4.left === 1, 'E4: 1 级线索消掉 ⇒ 该线索从账上消失（left 1）');
a(PC.read({ chain: '私盐案' }).clues.length === 1, 'E5: 线索条数真的少了一条');

// ── F 拒收 ────────────────────────────────────────────────────────────
fresh();
a(PC.witness({ chain: '案', clue: '线索' }).reason === 'missing-fields', 'F1: 不说嫌疑人 ⇒ missing-fields');
a(PC.witness({ chain: '案', who: '赵六', clue: '线索', level: 9 }).reason === 'bad-level', 'F2: 等级越界 ⇒ bad-level');
PC.witness({ chain: '案', who: '赵六', clue: '线索' });
a(PC.net({ chain: '没有的案' }).reason === 'missing', 'F3: 收不存在的案 ⇒ missing');
PC.setSettings({ enabled: false });
a(PC.witness({ chain: '案', who: '赵六', clue: '又一条' }).reason === 'disabled', 'F4: 总开关关闭 ⇒ disabled');
PC.setSettings({ enabled: true });
fresh();
PC.witness({ chain: '已收案', who: '钱七', clue: '一', level: 3 });
PC.witness({ chain: '已收案', who: '钱七', clue: '二', level: 3 });
a(PC.net({ chain: '已收案' }).ok === true, 'F5: 3+3=6 级 ⇒ 收网（同一条路径上的正向对照）');
a(PC.witness({ chain: '已收案', who: '钱七', clue: '三' }).reason === 'already-netted', 'F6: 收网后再落线索 ⇒ already-netted');
a(PC.cover({ chain: '已收案', clue: '一', pay: { money: 99 } }).reason === 'already-netted', 'F7: 收网后再打点 ⇒ already-netted（终态不可逆）');

// ── N 负控制（阈值判据改成 total < 0 ⇒ B2 必须现形）────────────────────
const abs = path.join(BASE, REL);
if (process.env.WA_V37_NEG === '1') {
  a(true, 'N-skip: 负控制子进程跳过 N 段（防递归）');
} else {
  const sha0 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
  const backup = fs.readFileSync(abs);
  try {
    const anchor = 'if (total < NET_AT) { out = { ok: false, reason: \'not-ready\', chain: chain, total: total, need: NET_AT }; noteFault(\'not-ready\'); return false; }';
    const broken = String(backup).replace(anchor, '/* NEG：阈值判据被拆掉，无线索也能收网 */');
    a(broken !== String(backup), 'N0: 负控制锚点唯一命中（阈值拒收那一行）');
    fs.writeFileSync(abs, broken);
    const child = require('child_process').spawnSync(process.execPath, [__filename], {
      cwd: BASE, encoding: 'utf8', timeout: 180000, env: Object.assign({}, process.env, { WA_V37_NEG: '1' }) });
    const out = String(child.stdout || '') + String(child.stderr || '');
    a(child.status !== 0 && /✗ B2/.test(out), 'N1: 阈值拆掉 ⇒ B2 现形（无线索就不收网这条不是恒真）');
  } finally {
    fs.writeFileSync(abs, backup);
    const sha1 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    a(sha0 === sha1, 'N2: 负控制后源码 sha256 复原（' + sha0.slice(0, 12) + '）');
  }
}

console.log('---\n通过: ' + pass + ' / 失败: ' + fail);
process.exit(fail ? 1 : 0);