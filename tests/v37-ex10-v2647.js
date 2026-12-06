#!/usr/bin/env node
// WorldAxis tests/v37-ex10-v2647.js (v2.647.0) — EXV37-10 伤病状态机 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「伤会变成病、会留残」最容易死在五种假绿上：
//     ① **状态是贴纸**：hurt 之后永远还是 hurt（时间不推它），读数看着有状态，其实没迁移；
//     ② **可以跳级**：感染中直接再 `hurt` 一次就回到 hurt（伤被「重新受伤」洗白）；
//     ③ **残不存在**：治完之后 scar 一起被清掉（治好抹掉了「废过」）；
//     ④ **一格跳两态**：一个 tick 从 hurt 直接蹦到 crippled（跳过了感染这个阶段）；
//     ⑤ **口径散落**：cap 写在页面里而不是引擎里（页面改了读数就改）。
//   本锁对五面各咬一条，并咬**另一侧**（该留疤时必留、该转感染时必转）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：七处接线逐处点名 + 四组常量（cap / 部位 / 严重度 / 上界）写死在一处。
//   B 正向三跳：hurt → infected → crippled，每一步都由**回合数**推动。
//   C 不可跳级：感染/残不许被「又伤了一次」盖回 hurt（负判据 + 正向对照）。
//   D 治疗与疤：任何非愈态可治到愈；scar 单向常驻。
//   E 拒收面：missing-fields / bad-part / bad-sev / bad-rounds / already-hurt / missing /
//     already-healed / disabled。
//   N 负控制：拆 tick 的「一格」闸 / 拆 scar 的常驻 / 把 capOf 压平 ⇒ 对应判据必须变红。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex10-v2647: EXV37-10 伤病状态机 ===');

const REL = 'engines/injury-state.js';
a(exists(REL), 'A1: engines/injury-state.js 在位');
a(read('index.js').indexOf("'engines/injury-state.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/injury-state.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/injury-state.js': 'injuryState'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'injuryState.stat'") >= 0, 'A5: ROUTES 有 stat（只读口）');
a(read('engines/action-desk-routes.js').indexOf("'injuryState.hurt'") >= 0, 'A6: ROUTES 有写口 hurt');
a(read('engines/action-desk-routes.js').indexOf("'injuryState.tick'") >= 0, 'A7: ROUTES 有写口 tick');
a(read('engines/action-desk-routes.js').indexOf("'injuryState.treat'") >= 0, 'A8: ROUTES 有写口 treat');
a(read('core/store.js').indexOf('injuryState: {') >= 0, 'A9: 骨架已在 defaultWorldState 物化');
a(read('core/store.js').indexOf("'injuryState.items'") >= 0, 'A10: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'injuryState.items'") >= 0, 'A11: evict.SITES 已登记');
const src = read(REL);
a(src.indexOf('WA.injuryState = {') >= 0, 'A12: 自述命名空间 injuryState 在位');
a(/module:\s*'injuryState'/.test(src), 'A13: 设置面登记的 module 是真实命名空间');
a(src.indexOf('const CAP_ROWS = 200;') >= 0, 'A14: 容器上界 200（与 __BOUNDED_CAPS / evict 同数）');
a(src.indexOf("const HURT_CAP = 3;") >= 0 && src.indexOf("const HEAVY_CAP = 1;") >= 0
  && src.indexOf("const INFECTED_CAP = 2;") >= 0 && src.indexOf("const HEAVY_AT = 3;") >= 0,
  'A15: 四个状态机上界写在一处（轻伤 3 / 重伤 1 / 感染 2 / 重伤阈值 3）');
a(/const PARTS = \['head', 'torso', 'mainHand', 'offHand', 'legs'\]/.test(src),
  'A16: 部位表与 somatic-trauma 的 ZONES 同集（不另造一套部位名）');
a(/const SEVERITIES = \['minor', 'laceration', 'fracture', 'arterialBleed', 'severed'\]/.test(src),
  'A17: 严重度表与 somatic-trauma 的 SEVERITIES 同集（顺序即轻重）');
require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.injuryState) require('../engines/injury-state.js');
const IS = WA.injuryState;
a(!!IS && typeof IS.hurt === 'function' && typeof IS.tick === 'function' && typeof IS.treat === 'function',
  'A18: 装载后 hurt / tick / treat 三个写口都在');
function fresh() {
  WA.store.transact(function (d) { d.injuryState = { items: {} }; }, 'v37ex10:reset');
  if (typeof IS.setSettings === 'function') IS.setSettings({ enabled: true });
}
function rowOf(who, part) {
  return (IS.read({ who: who }).rows || []).filter(function (r) { return r.part === part; })[0] || null;
}

// ── B 正向三跳（每一步都由回合数推动，不是靠再 hurt 一次）────────────────
console.log('B 正向三跳');
{
  fresh();
  const h = IS.hurt({ who: '老秦', part: 'mainHand', sev: 'laceration' });
  a(h.ok === true && h.state === 'hurt' && h.cap === 3, 'B1 新伤进 hurt 且 cap = 3（轻伤 3 回合）');
  a(rowOf('老秦', 'mainHand').state === 'hurt', 'B2 读口读回 hurt（写读同源）');
  const t2 = IS.tick({ rounds: 2 });
  a(t2.ok === true && t2.count === 0 && rowOf('老秦', 'mainHand').state === 'hurt',
    'B3 只过 2 回合：仍是 hurt（不满 cap 不迁移）');
  const t1 = IS.tick({ rounds: 1 });
  a(t1.count === 1 && t1.advanced[0].from === 'hurt' && t1.advanced[0].to === 'infected',
    'B4 第 3 回合：hurt → infected（且 advanced 里如实记了 from/to）');
  const r1 = rowOf('老秦', 'mainHand');
  a(r1.state === 'infected' && r1.cap === 2 && r1.left === 2,
    'B5 感染态 cap = 2、left = 2（读口给出还剩几回合）');
  const t2b = IS.tick({ rounds: 1 });
  a(t2b.count === 0 && rowOf('老秦', 'mainHand').state === 'infected', 'B6 感染 1 回合：还没留残');
  const t3 = IS.tick({ rounds: 1 });
  a(t3.count === 1 && t3.advanced[0].to === 'crippled', 'B7 感染满 2 回合：infected → crippled');
  const r2 = rowOf('老秦', 'mainHand');
  a(r2.state === 'crippled' && r2.scar === true, 'B8 残态且 scar = true（残是标记，不只是状态）');
  const t4 = IS.tick({ rounds: 9 });
  a(t4.count === 0 && rowOf('老秦', 'mainHand').state === 'crippled', 'B9 残是终态：再走 9 回合不动（不自我痊愈）');
  a(IS.read({ who: '老秦' }).states.crippled === 1 && IS.read({ who: '老秦' }).scarred === 1,
    'B10 读口的 states / scarred 两个计数都对得上');
}
// 重伤必转：severed 只给 1 回合
{
  fresh();
  const h = IS.hurt({ who: '老秦', part: 'offHand', sev: 'severed' });
  a(h.ok === true && h.cap === 1, 'B11 重伤（severed）cap = 1（重伤不处理必转感染）');
  const t = IS.tick({ rounds: 1 });
  a(t.count === 1 && rowOf('老秦', 'offHand').state === 'infected', 'B12 一回合就转感染（不等 3 回合）');
}
// ── C 不可跳级 ────────────────────────────────────────────────────────
console.log('C 不可跳级');
{
  fresh();
  IS.hurt({ who: '老秦', part: 'head', sev: 'fracture' });
  IS.tick({ rounds: 3 });                       // → infected
  a(rowOf('老秦', 'head').state === 'infected', 'C1 前提：已到感染');
  const again = IS.hurt({ who: '老秦', part: 'head', sev: 'fracture' });
  a(again.ok === false && again.reason === 'no-skip',
    'C2 感染中再受一次伤 ⇒ 拒收 no-skip（不许把感染洗回 hurt）');
  a(rowOf('老秦', 'head').state === 'infected', 'C3 拒收即零变化：状态还是 infected');
  IS.tick({ rounds: 2 });                       // → crippled
  const again2 = IS.hurt({ who: '老秦', part: 'head', sev: 'severed' });
  a(again2.ok === false && again2.reason === 'no-skip' && rowOf('老秦', 'head').state === 'crippled',
    'C4 残之后再受伤同样 no-skip（残也不许被盖回去）');
  // 正向对照：已经「愈」的可以再伤（不是「永远不许再受伤」）
  IS.treat({ who: '老秦', part: 'head', by: '郎中' });
  const again3 = IS.hurt({ who: '老秦', part: 'head', sev: 'minor' });
  a(again3.ok === true && again3.state === 'hurt' && rowOf('老秦', 'head').scar === true,
    'C5 已愈的可以再伤（新伤进 hurt），但 scar 仍为 true');
}
// 一格只走一格
{
  fresh();
  IS.hurt({ who: '老秦', part: 'legs', sev: 'minor' });
  const t = IS.tick({ rounds: 99 });
  a(t.count === 1 && rowOf('老秦', 'legs').state === 'infected',
    'C6 一次 tick 给 99 回合也只走一格（hurt → infected，不直接到残）');
}
// ── D 治疗与疤 ────────────────────────────────────────────────────────
console.log('D 治疗与疤');
{
  fresh();
  IS.hurt({ who: '老秦', part: 'torso', sev: 'fracture' });
  const tr = IS.treat({ who: '老秦', part: 'torso', by: '郎中' });
  a(tr.ok === true && tr.from === 'hurt' && tr.state === 'healed' && tr.scar === false,
    'D1 没残过的伤治好 ⇒ scar 仍是 false（不凭空留疤）');
  const tr2 = IS.treat({ who: '老秦', part: 'torso' });
  a(tr2.ok === false && tr2.reason === 'already-healed', 'D2 已愈再治 ⇒ 拒收 already-healed');
  // 残过的治好：疤常驻
  IS.hurt({ who: '老秦', part: 'mainHand', sev: 'arterialBleed' });
  IS.tick({ rounds: 1 });   // → infected
  IS.tick({ rounds: 2 });   // → crippled
  const tr3 = IS.treat({ who: '老秦', part: 'mainHand', by: '郎中' });
  a(tr3.ok === true && tr3.from === 'crippled' && tr3.state === 'healed' && tr3.scar === true,
    'D3 残过的手治好：state = healed 但回执里 scar 仍是 true');
  a(rowOf('老秦', 'mainHand').scar === true && rowOf('老秦', 'mainHand').state === 'healed',
    'D4 读口同口径：愈了、疤还在（治好 ≠ 没废过）');
  const hist = (WA.store.get().injuryState.items['老秦·mainHand'] || {}).history || [];
  a(hist.map(function (x) { return x.kind; }).join(',') === 'hurt,infect,cripple,treat',
    'D5 病历按真实顺序留痕：hurt → infect → cripple → treat（实 ' + hist.map(function (x) { return x.kind; }).join(',') + '）');
  a(hist[3].from === 'crippled', 'D6 治疗留痕里记着「从哪个态治过来的」');
}
// ── E 拒收面 ──────────────────────────────────────────────────────────
console.log('E 拒收面');
{
  fresh();
  a(IS.hurt({ who: '', part: 'head', sev: 'minor' }).reason === 'missing-fields', 'E1 缺 who ⇒ missing-fields');
  a(IS.hurt({ who: '老秦', part: 'tail', sev: 'minor' }).reason === 'bad-part', 'E2 不认的部位 ⇒ bad-part');
  a(IS.hurt({ who: '老秦', part: 'head', sev: 'scratch' }).reason === 'bad-sev', 'E3 不认的严重度 ⇒ bad-sev');
  a(IS.tick({ rounds: -1 }).reason === 'bad-rounds', 'E4 回合给 -1 ⇒ bad-rounds');
  IS.hurt({ who: '老秦', part: 'head', sev: 'minor' });
  const dup = IS.hurt({ who: '老秦', part: 'head', sev: 'minor' });
  a(dup.ok === false && dup.reason === 'already-hurt', 'E5 同部位同档再来一次 ⇒ already-hurt（不是「叠一层」）');
  const esc = IS.hurt({ who: '老秦', part: 'head', sev: 'fracture' });
  a(esc.ok === true && esc.escalated === true, 'E6 同部位加重 ⇒ 允许且回执 escalated = true');
  a(rowOf('老秦', 'head').rounds === 0, 'E7 加重后回合数归零（伤更重，不沿用轻伤的计时）');
  a(IS.treat({ who: '老秦', part: 'legs' }).reason === 'missing', 'E8 治一处没伤过的部位 ⇒ missing');
  IS.setSettings({ enabled: false });
  a(IS.hurt({ who: '老秦', part: 'head', sev: 'minor' }).reason === 'disabled', 'E9 关掉引擎 ⇒ hurt 拒收 disabled');
  a(IS.read({}).reason === 'disabled' && Array.isArray(IS.read({}).rows),
    'E10 关掉引擎的读口如实说 disabled（不是「没伤」）');
  IS.setSettings({ enabled: true });
}
// ── N 负控制（真源码破坏，两向）────────────────────────────────────────
console.log('N 负控制');
{
  const code = src;
  function broken(from, to, base) {
    const c = base || code;
    const n = c.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 42));
    return c.split(from).join(to);
  }
  const orig = read(REL);
  function run(codeText, fn) {
    const p = path.join(BASE, '.tmp-injury-state.js');
    fs.writeFileSync(p, codeText);
    try { return fn(p); } finally { try { fs.unlinkSync(p); } catch (e) { /* 已清 */ } }
  }
  function loadFrom(p) {
    delete require.cache[require.resolve(p)];
    const save = WA.injuryState;
    delete WA.injuryState;
    require(p);
    const got = WA.injuryState;
    WA.injuryState = save;
    return got;
  }
  // N1：把「一格只走一格」的两道闸一起拆（回合归零 + 立刻 return）⇒ C6 必须变红。
  //   只拆 return 是拆不动的：感染那一支要求 rounds ≥ 2，而归零已经把它压回 0 ——
  //   真正的闸是「归零 + 不再往下判」这一对，所以负控制必须两个都拆（拆一个等于没拆）。
  const b1a = broken("          row.state = 'infected';\n          row.rounds = 0;",
    "          row.state = 'infected';");
  const b1 = broken("          return;\n        }\n        if (row.state === 'infected'",
    "        }\n        if (row.state === 'infected'", b1a);
  const IS1 = run(b1, loadFrom);
  WA.store.transact(function (d) { d.injuryState = { items: {} }; });
  IS1.hurt({ who: '老秦', part: 'legs', sev: 'minor' });
  const t1 = IS1.tick({ rounds: 99 });
  const st1 = (IS1.read({ who: '老秦' }).rows[0] || {}).state;
  a(t1.count === 2 && st1 === 'crippled', 'N1 拆掉「一格」闸 ⇒ 一次 tick 直接走到残（C6 会红：实 ' + st1 + ' / count ' + t1.count + '）');
  // N2：把 scar 常驻改成「治好即清」⇒ D3/D4 必须变红
  const b2 = broken("      row.state = 'healed';\n      row.rounds = 0;",
    "      row.state = 'healed';\n      row.scar = false;\n      row.rounds = 0;");
  const IS2 = run(b2, loadFrom);
  WA.store.transact(function (d) { d.injuryState = { items: {} }; });
  IS2.hurt({ who: '老秦', part: 'mainHand', sev: 'arterialBleed' });
  IS2.tick({ rounds: 1 }); IS2.tick({ rounds: 2 });
  const tr = IS2.treat({ who: '老秦', part: 'mainHand', by: '郎中' });
  a(tr.ok === true && tr.scar === false, 'N2 把 scar 改成「治好即清」⇒ 残过的手治完疤没了（D3 会红）');
  // N3：把 capOf 压平（重伤也 3 回合）⇒ B11/B12 必须变红
  const b3 = broken("    return i >= HEAVY_AT ? HEAVY_CAP : HURT_CAP;", "    return HURT_CAP;");
  const IS3 = run(b3, loadFrom);
  WA.store.transact(function (d) { d.injuryState = { items: {} }; });
  const h3 = IS3.hurt({ who: '老秦', part: 'offHand', sev: 'severed' });
  a(h3.cap === 3, 'N3 把 capOf 压平 ⇒ 重伤也拿到 3 回合（B11 会红：实 cap ' + h3.cap + '）');
  // N0 收尾：真源码逐字还原（负控制不许留下任何改动）
  a(read(REL) === orig, 'N4 负控制全程未改真源码（逐字比对，sha256 ' + crypto.createHash('sha256').update(read(REL)).digest('hex').slice(0, 12) + '）');
}
console.log('\nV37-EX10-V2647: ' + (fail ? 'FAIL ' + fail + ' / ' : 'pass（') + pass + (fail ? '' : ' 项）'));
process.exitCode = fail ? 1 : 0;
