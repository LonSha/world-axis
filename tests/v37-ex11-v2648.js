#!/usr/bin/env node
// WorldAxis tests/v37-ex11-v2648.js (v2.648.0) — EXV37-11 认知污染传染与纠偏 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「谣言会传」最容易死在五种假绿上：
//     ① **传染是贴纸**：seed 之后永远只有宿主一人染（没有扩散这一步）；
//     ② **一次全城**：一次 spread 直接闭包扩散到全城（有扩散，但没有地理）；
//     ③ **同场不传染**：同处一室也要掷骰，掷不中就「没听见」（同场没有确定性）；
//     ④ **概率为零**：关系边权重 0 时概率算出来是 0，扩散名义存在、实际不发生；
//     ⑤ **纠偏不要证据**：随便谁喊一声「这是谣言」就能把念头抹掉（那只是另一种谣言）。
//   本锁对五面各咬一条，并咬**另一侧**（该传的必须传、该留档的必须留档）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：七处接线逐处点名 + 常量写死在一处 + 概率公式可复算。
//   B 正向扩散：seed → 同场必染 → 关系按权重 → 同设施按概率下限。
//   C 一跳一格：星形图一次 spread 只染直接邻居；rounds 只是重复次数。
//   D 纠偏：四种证据形态 + 缺一不可；纠偏后留档（claim 不删）。
//   E 拒收面：missing-claim / missing-host / already-seeded / missing-id / not-found /
//     bad-rounds / disabled。
//   F 容器上界：41 条念头 ⇒ 只留 40（挤最旧的，不静默无界增长）。
//   N 负控制：拆「深度前进」/ 把概率下限压成 0 / 拆证据闸 / 同场改成掷骰 ⇒ 对应判据必须变红。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex11-v2648: EXV37-11 认知污染传染与纠偏 ===');
const REL = 'engines/meme-contagion.js';
const src = exists(REL) ? read(REL) : '';
a(exists(REL), 'A1: engines/meme-contagion.js 在位');
a(read('index.js').indexOf("'engines/meme-contagion.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/meme-contagion.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/meme-contagion.js': 'memeContagion'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'memeContagion.stat'") >= 0, 'A5: ROUTES 有 stat（只读口）');
a(read('engines/action-desk-routes.js').indexOf("'memeContagion.seed'") >= 0, 'A6: ROUTES 有写口 seed');
a(read('engines/action-desk-routes.js').indexOf("'memeContagion.spread'") >= 0, 'A7: ROUTES 有写口 spread');
a(read('engines/action-desk-routes.js').indexOf("'memeContagion.correct'") >= 0, 'A8: ROUTES 有写口 correct');
a(read('core/store.js').indexOf('memeContagion: { "memes": {} }') >= 0, 'A9: 骨架已在 defaultWorldState 物化（容器名 memes，不是脚手架的 items）');
a(read('core/store.js').indexOf("'memeContagion.memes'") >= 0, 'A10: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'memeContagion.memes'") >= 0, 'A11: evict.SITES 已登记');
a(src.indexOf('WA.memeContagion = {') >= 0, 'A12: 自述命名空间 memeContagion 在位');
a(/module:\s*'memeContagion'/.test(src), 'A13: 设置面登记的 module 是真实命名空间');
a(src.indexOf('const CAP_MEMES = 40;') >= 0 && src.indexOf('const CAP_CARRIERS = 80;') >= 0,
  'A14: 两个容器上界写在一处（念头 40 / 携带者 80，与 __BOUNDED_CAPS 同数）');
a(src.indexOf('const HOP_FLOOR = 0.05;') >= 0 && src.indexOf('const HOP_STEP = 0.095;') >= 0,
  'A15: 概率两要素写在一处（下限 0.05 / 每权重 0.095 —— 权重 0 就落在下限上）');
a(/const PROOF_KINDS = \['witness', 'document', 'testimony', 'observation'\]/.test(src),
  'A16: 证据形态是四个具名词（不留任意字符串）');

require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.clock) require('../core/clock.js');
if (!WA.rand) require('../core/rand.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.relationGraph) require('../engines/relation-graph.js');
if (!WA.memeContagion) require('../engines/meme-contagion.js');
const MC = WA.memeContagion;
const RG = WA.relationGraph;
a(!!MC && typeof MC.seed === 'function' && typeof MC.spread === 'function' && typeof MC.correct === 'function',
  'A18: 装载后 seed / spread / correct 三个写口都在');
function near(x, y) { return Math.abs(x - y) < 1e-9; }
a(near(MC.hopChanceOf(0), 0.05) && near(MC.hopChanceOf(4), 0.43) && MC.hopChanceOf(10) === 1,
  'A19: 装载后概率公式可复算（0→0.05 / 4→0.43 / 10→1）');

function fresh() {
  WA.store.transact(function (d) {
    d.memeContagion = { memes: {} };
    d.stagePresence = { lastSeenActors: {}, activeCast: [], offstageCast: [], currentRound: 0 };
    d.serviceNetwork = { facilities: [], usage: [], queue: [] };
  }, 'v37ex11:reset');
  if (RG && typeof RG.clear === 'function') RG.clear();
  MC.setSettings({ enabled: true });
}
function scene(names) {
  WA.store.transact(function (d) {
    d.stagePresence = d.stagePresence || {};
    d.stagePresence.activeCast = names.slice();
  }, 'v37ex11:scene');
}
function usageRows(rows) {
  WA.store.transact(function (d) {
    d.serviceNetwork = d.serviceNetwork || { facilities: [], usage: [], queue: [] };
    d.serviceNetwork.usage = rows.slice();
  }, 'v37ex11:usage');
}
function edge(x, y, w) {
  return RG.upsert({ participants: [x, y], emotional_weight: w, relationship_label: '邻里' });
}
function carrierNames(id) {
  return (MC.read({ id: id }).carriers || []).map(function (c) { return c.who; });
}

{
  fresh();
  const before = JSON.stringify(WA.store.get().actors || {});
  scene(['甲', '乙']);
  const s20 = MC.seed({ claim: '不碰别人的账', from: '甲' });
  MC.spread({ id: s20.id });
  MC.correct({ id: s20.id, by: '乙', proof: { kind: 'witness', ref: '门口更夫' } });
  const after = JSON.stringify(WA.store.get().actors || {});
  a(before === after, 'A20: 全程不写 cognitivePoisoning 的 actors / beliefs（那是伪造情报的账，本模块只记传染）');
}

// ── B 正向扩散 ────────────────────────────────────────────────────────
console.log('B 正向扩散');
{
  fresh();
  scene(['甲', '乙', '丙']);
  const s = MC.seed({ claim: '西市井里藏着金子', from: '甲' });
  a(s.ok === true && s.depth === 0 && s.count === 1, 'B1 seed 后 depth = 0、只有宿主 1 个载体');
  const r1 = MC.read({ id: s.id });
  a(r1.ok === true && r1.count === 1 && r1.carriers[0].who === '甲' && r1.carriers[0].via === 'seed',
    'B2 读口：唯一载体是宿主本人、来源标 seed');
  const sp = MC.spread({ id: s.id });
  a(sp.ok === true && sp.count === 2 && sp.depth === 1, 'B3 同场另外 2 人必染：一次 spread 新增 2（depth 1）');
  a(sp.infected.every(function (x) { return x.via === 'same-scene' && x.chance === 1; }),
    'B4 同场传染是**确定性**的（via = same-scene / chance = 1，不掷骰）');
  a(MC.read({ id: s.id }).count === 3, 'B5 读口同口径：3 个载体');
}
{
  fresh();     // 不同场，只有关系边
  edge('甲', '乙', 10); edge('乙', '丁', 10);
  const s = MC.seed({ claim: '河堤要塌了', from: '甲' });
  const sp1 = MC.spread({ id: s.id });
  a(sp1.ok === true && sp1.count === 1 && sp1.infected[0].who === '乙', 'B6 第一跳只染直接邻居乙（weight 10 ⇒ 概率 1）');
  a(carrierNames(s.id).indexOf('丁') < 0, 'B7 丁（二跳）在第一跳后**未染** —— 一跳只走一格');
  const sp2 = MC.spread({ id: s.id });
  a(sp2.ok === true && sp2.count === 1 && sp2.infected[0].who === '丁' && sp2.depth === 2,
    'B8 第二跳才轮到丁（depth 2）');
}
{
  a(near(MC.hopChanceOf(0), 0.05), 'B9 权重 0 的邻居概率 = 0.05（下限，**不是 0**）');
  a(near(MC.hopChanceOf(4), 0.43), 'B10 权重 4 ⇒ 0.43（0.05 + 4×0.095，可复算）');
  a(MC.hopChanceOf(10) === 1, 'B11 权重 10 ⇒ 1（封顶）');
  a(MC.hopChanceOf(999) === 1 && near(MC.hopChanceOf(-5), 0.05), 'B12 越界权重被夹回 [0.05, 1]');
}
{
  fresh();     // 无同场、无关系边，只有同一设施的使用记录
  usageRows([
    { facilityId: 'f1', who: '甲', requested: 1, served: 1 },
    { facilityId: 'f1', who: '戊', requested: 1, served: 1 }
  ]);
  let hit = 0;
  for (let i = 0; i < 200 && !hit; i++) {
    const s = MC.seed({ claim: '水里有毒 ' + i, from: '甲' });
    if (MC.spread({ id: s.id }).count > 0) hit++;
  }
  a(hit === 1, 'B13 同设施者按概率下限被染（200 次里至少 1 次；实 ' + hit + '）');
}

// ── C 一跳一格 / 不许一次全城 ─────────────────────────────────────────
console.log('C 一跳一格');
{
  fresh();
  const tier1 = [], tier2 = [];
  for (let i = 0; i < 6; i++) { tier1.push('一' + i); edge('甲', '一' + i, 10); }
  tier1.forEach(function (p, pi) {
    for (let j = 0; j < 6; j++) { const n = '二' + pi + '_' + j; tier2.push(n); edge(p, n, 10); }
  });
  const s = MC.seed({ claim: '城里闹鬼', from: '甲' });
  const sp = MC.spread({ id: s.id });
  a(sp.ok === true && sp.count === 6 && sp.total === 7,
    'C1 一次 spread 只染 6 个直接邻居（全城 43 人里 7 人；实 ' + sp.count + '/' + sp.total + '）');
  const names1 = carrierNames(s.id);
  a(tier2.every(function (n) { return names1.indexOf(n) < 0; }), 'C2 二级 36 人一个没染 —— 不是闭包扩散');
  const sp2 = MC.spread({ id: s.id, rounds: 2 });
  a(sp2.ok === true && sp2.depth === 2 && sp2.count === 36,
    'C3 rounds:2 只是「重复两次」，每次仍只走一格（第二层 36 人，depth 2；实 depth ' + sp2.depth + ' / ' + sp2.count + '）');
  a(MC.spread({ id: s.id, rounds: 9 }).reason === 'bad-rounds', 'C4 rounds 9 越界 ⇒ bad-rounds（一次推到底没有入口）');
}

// ── D 纠偏与留档 ──────────────────────────────────────────────────────
console.log('D 纠偏与留档');
{
  fresh();
  scene(['甲', '乙', '丙']);
  const s = MC.seed({ claim: '县衙明天封市', from: '甲' });
  MC.spread({ id: s.id });
  a(MC.read({ id: s.id }).count === 3, 'D1 前置：3 人携带');
  const c1 = MC.correct({ id: s.id, by: '乙' });
  a(c1.ok === false && c1.reason === 'missing-proof', 'D2 没带证据 ⇒ missing-proof（连纠正人都不许）');
  const c2 = MC.correct({ id: s.id, by: '乙', proof: {} });
  a(c2.ok === false && c2.reason === 'bad-proof-kind', 'D3 proof 是空对象 ⇒ bad-proof-kind');
  const c3 = MC.correct({ id: s.id, by: '乙', proof: { kind: 'rumor', ref: '街谈' } });
  a(c3.ok === false && c3.reason === 'bad-proof-kind', 'D4 自造的「证据形态」⇒ bad-proof-kind');
  const c4 = MC.correct({ id: s.id, by: '乙', proof: { kind: 'witness' } });
  a(c4.ok === false && c4.reason === 'empty-proof-ref', 'D5 有形态没凭据（ref 空）⇒ empty-proof-ref');
  const c5 = MC.correct({ id: s.id, by: '乙', proof: { kind: 'witness', ref: '西市桥头的更夫' } });
  a(c5.ok === true && c5.cured === 3, 'D6 四要素齐全 ⇒ 纠偏成功，3 个携带者作废');
  const r = MC.read({ id: s.id });
  a(r.ok === true && r.count === 0 && r.corrected === true && r.correctedBy === '乙',
    'D7 读口：载体清零、corrected = true、记账人是乙');
  a(r.claim === '县衙明天封市' && r.proof && r.proof.kind === 'witness',
    'D8 念头本身**留档**（claim 与证据都在 —— 「曾经传过」不许被「已经澄清」抹掉）');
  a(MC.spread({ id: s.id }).reason === 'already-corrected', 'D9 纠偏之后再 spread ⇒ already-corrected（不会死灰复燃）');
  a(MC.correct({ id: s.id, by: '乙', proof: { kind: 'document', ref: 'a' } }).reason === 'already-corrected',
    'D10 二次纠偏 ⇒ already-corrected');
}

// ── E 拒收面 ──────────────────────────────────────────────────────────
console.log('E 拒收面');
{
  fresh();
  a(MC.seed({ from: '甲' }).reason === 'missing-claim', 'E1 没有念头内容 ⇒ missing-claim');
  a(MC.seed({ claim: '有空' }).reason === 'missing-host', 'E2 没有宿主 ⇒ missing-host');
  const s = MC.seed({ claim: '同一句话', from: '甲' });
  a(MC.seed({ claim: '同一句话', from: '甲' }).reason === 'already-seeded', 'E3 同一宿主同一句再种一次 ⇒ already-seeded');
  a(MC.spread({}).reason === 'missing-id', 'E4 spread 不带 id ⇒ missing-id');
  a(MC.spread({ id: 'meme_nope' }).reason === 'not-found', 'E5 不存在的念头 ⇒ not-found');
  a(MC.correct({ id: s.id, proof: { kind: 'witness', ref: 'x' } }).reason === 'missing-corrector',
    'E6 纠偏不带人 ⇒ missing-corrector');
  MC.setSettings({ enabled: false });
  a(MC.seed({ claim: '关掉以后', from: '甲' }).reason === 'disabled', 'E7 关掉引擎 ⇒ seed 拒收 disabled');
  a(MC.spread({ id: s.id }).reason === 'disabled', 'E8 关掉引擎 ⇒ spread 拒收 disabled');
  MC.setSettings({ enabled: true });
}

// ── F 容器上界 ────────────────────────────────────────────────────────
console.log('F 容器上界');
{
  fresh();
  for (let i = 0; i < 41; i++) MC.seed({ claim: '第 ' + i + ' 条传闻', from: '甲' });
  const l = MC.list();
  a(l.count === 40, 'F1 41 条念头只留 40 条（实 ' + l.count + '）');
  a(MC.CAP_CARRIERS === 80 && MC.CAP_MEMES === 40, 'F2 两个上界从引擎读出（页面不必自己记数）');
}

// ── N 负控制（真源码破坏，两向）────────────────────────────────────────
console.log('N 负控制');
{
  function broken(from, to, base) {
    const c = base || src;
    const n = c.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 44));
    return c.split(from).join(to);
  }
  const orig = read(REL);
  function run(codeText, fn) {
    const p = path.join(BASE, '.tmp-meme-contagion.js');
    fs.writeFileSync(p, codeText);
    try { return fn(p); } finally { try { fs.unlinkSync(p); } catch (e) { /* 已清 */ } }
  }
  function loadFrom(p) {
    delete require.cache[require.resolve(p)];
    const save = WA.memeContagion;
    delete WA.memeContagion;
    require(p);
    const got = WA.memeContagion;
    WA.memeContagion = save;
    return got;
  }
  // N1：把「深度前进」这行拆掉 ⇒ 第二跳到不了丁（B8 会红）
  const b1 = broken('        rec.depth = nextDepth;', '        rec.depth = 0;');
  const MC1 = run(b1, loadFrom);
  fresh();
  edge('甲', '乙', 10); edge('乙', '丁', 10);
  const s1 = MC1.seed({ claim: '河堤要塌了', from: '甲' });
  MC1.spread({ id: s1.id });
  const sp1b = MC1.spread({ id: s1.id });
  a(sp1b.count === 0 && sp1b.infected.map(function (x) { return x.who; }).indexOf('丁') < 0,
    'N1 拆掉「深度前进」⇒ 第二跳再也走不动（B8 会红：实 count ' + sp1b.count + '）');
  // N2：把概率下限压成 0 ⇒ B9 必须变红
  const b2 = broken('  const HOP_FLOOR = 0.05;', '  const HOP_FLOOR = 0;');
  const MC2 = run(b2, loadFrom);
  a(MC2.hopChanceOf(0) === 0, 'N2 把概率下限压成 0 ⇒ 权重 0 时概率 = 0（B9 会红：实 ' + MC2.hopChanceOf(0) + '）');
  // N3：拆掉证据闸 ⇒ D2 必须变红（无证据也能纠偏）
  const b3 = broken('    const proof = s.proof;',
    '    const proof = s.proof || { kind: \'witness\', ref: \'默认凭据\' };');
  const MC3 = run(b3, loadFrom);
  fresh();
  const s3 = MC3.seed({ claim: '无凭无据的一句话', from: '甲' });
  const c3b = MC3.correct({ id: s3.id, by: '乙' });
  a(c3b.ok === true, 'N3 拆掉证据闸 ⇒ 无证据也能纠偏（D2 会红：实 ' + c3b.reason + '）');
  // N4：把同场改成掷骰（chance 1 → 0.05）⇒ B4 必须变红
  const b4 = broken("          if (via !== 'same-scene' && !rollBelow(chance)) { all[via]++; return; }",
    "          if (!rollBelow(via === 'same-scene' ? 0 : chance)) { all[via]++; return; }");
  const MC4 = run(b4, loadFrom);
  fresh();
  scene(['甲', '乙', '丙']);
  const s4 = MC4.seed({ claim: '同处一室也没听见', from: '甲' });
  const sp4 = MC4.spread({ id: s4.id });
  a(sp4.count === 0, 'N4 同场改成也要掷骰（chance 0）⇒ 同处一室两人一个没染（B3/B4 会红：实 count ' + sp4.count + '）');
  // N0 收尾：真源码逐字还原
  a(read(REL) === orig, 'N5 负控制全程未改真源码（逐字比对，sha256 ' + crypto.createHash('sha256').update(read(REL)).digest('hex').slice(0, 12) + '）');
}
console.log('\nV37-EX11-V2648: ' + (fail ? 'FAIL ' + fail + ' / ' : 'pass（') + pass + (fail ? '' : ' 项）'));
process.exitCode = fail ? 1 : 0;