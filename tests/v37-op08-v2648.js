#!/usr/bin/env node
// WorldAxis tests/v37-op08-v2648.js (v2.648.0) — OPV37-08 求医疗伤 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   伤情会从「伤」走到「感染」「残」（EXV37-10），而玩家在行动面上一个口子都没有 ——
//   只能看着「剩 N 回合」往下掉。本项补三个东西，每个都可能假绿：
//     ① **按钮是死的**：页面上写了「求医」，点了什么也不发生；
//     ② **拒收没理由**：治不了只说「不行」，不说为什么（没医 / 太重 / 没钱）；
//     ③ **收了钱没治 / 治了没收钱**：钱与伤必须一起动，不许只动一样。
//
// ── 判据分组 ───────────────────────────────────────────────────────
//   A 装载面：页面只读伤情（不写），事件层先扣款再治。
//   B 渲染：没伤不摆块 / 有伤念部位档位回合与诊金 / 已愈不摆按钮 / 关着与缺席分开。
//   D 引擎行为：feeOf 与严重度同集、charge 扣对/不够钱拒、treat 前进且留疤。
//   E 三条拒收理由：没医 / 太重 / 没钱 / 无价 —— 四条文案都在。
//   F 回执：好了念「→ 愈」、疤念「疤留着」、钱扣了没治成念「讨回来」。
//   N 负控制：顺序倒置 / 表外给 0 / 赊账 / 治时洗掉疤 ⇒ 对应判据必须变红。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const ACTP = path.join(BASE, 'ui/pages/player-action-page.js');
const JRNP = path.join(BASE, 'ui/journal.js');
const INJP = path.join(BASE, 'engines/injury-state.js');
const ECOP = path.join(BASE, 'engines/economy.js');
const ACT = fs.readFileSync(ACTP, 'utf8');
const JRN = fs.readFileSync(JRNP, 'utf8');
const INJ = fs.readFileSync(INJP, 'utf8');
const ECO = fs.readFileSync(ECOP, 'utf8');
console.log('=== v37-op08-v2648: OPV37-08 求医疗伤 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(ACT.indexOf('function healBlock(s, esc, sec, who)') >= 0, 'A1: 行动页有 healBlock');
a(ACT.indexOf('html += healBlock(s, esc, sec, who)') >= 0, 'A2: 正常分支真的调用它（不是死函数）');
a(ACT.indexOf('const heal = healBlock(s, esc, sec, who)') >= 0 && ACT.indexOf('+ off + pur + bar + heal') >= 0,
  'A3: 行动桌 0 项时也挂（流血的人不该因为没事可办就看不到求医）');
a(ACT.indexOf('WA.injuryState.treat') < 0 && ACT.indexOf('WA.injuryState.hurt') < 0,
  'A4: 页面零写（不替玩家治、不替他受伤）');
a(ACT.indexOf("data-wj=\"do-heal\"") >= 0 && ACT.indexOf('data-part=') >= 0,
  'A5: 按钮带 do-heal 与部位（事件层才知道治哪一处）');
a(JRN.indexOf("if (a === 'do-heal') {") >= 0, 'A6: 事件层有 do-heal 分支');
a(pPayFirst(JRN) === true, 'A7: **先扣款再治**（扣款失败就不治，不许「治了没收钱」）');
a(INJ.indexOf('function feeOf(sev)') >= 0 && INJ.indexOf('FEE_BY_SEV: Object.assign({}, FEE_BY_SEV)') >= 0,
  'A8: 伤情引擎给出诊金（feeOf + FEE_BY_SEV）');
a(ECO.indexOf('purse: function (who)') >= 0 && ECO.indexOf('charge: function (who, amount, note)') >= 0,
  'A9: 经济引擎给出钱囊与收款口（复用 purseOf，与 buy 同源）');
a(ACT.indexOf('WA.economy.purse(who)') >= 0, 'A10: 页面念钱囊走只读口 economy.purse（不是自己算一个余额）');

// ── 夹具 ────────────────────────────────────────────────────────
const CTX = {
  esc: function (x) { return String(x); },
  sec: function (t, i) { return '<section>[' + t + ']' + i + '</section>'; },
  empty: function (t) { return '<p class=empty>' + t + '</p>'; }
};
function makeStore(people) {
  const th = { mem: { people: people || {} } };
  th.get = function () { return th.mem; };
  th.transact = function (fn) {
    const draft = JSON.parse(JSON.stringify(th.mem));
    const keep = fn(draft);
    if (keep !== false) {
      Object.keys(th.mem).forEach(function (k) { delete th.mem[k]; });
      Object.assign(th.mem, draft);
    }
    return keep !== false;
  };
  return th;
}
function waBase(over) {
  const WA = {
    mainWin: { SillyTavern: { getContext: function () { return { name1: '玩家' }; } } },
    world: { where: function () { return { place: '集市' }; } },
    actionDesk: {
      board: function () { return { ok: true, rows: [], counts: { total: 0 }, sources: [] }; },
      sources: function () { return []; }
    },
    store: makeStore({ '玩家': { name: '玩家', resources: { '银元': 100 } } }),
    clock: { now: function () { return 700; } },
    inputGuard: { text: function (v, m) { return String(v == null ? '' : v).slice(0, m || 60); } }
  };
  const o = over || {};
  Object.keys(o).forEach(function (k) { WA[k] = o[k]; });
  return WA;
}
function renderPage(over, src) {
  const WA = waBase(over);
  vm.runInNewContext(src || ACT, { window: { WorldAxis: WA } }, { filename: 'player-action-page.js' });
  return { html: WA.playerActionPage.page({}, CTX), WA: WA };
}
const READ_ONE = function () {
  return { ok: true, rows: [
    { part: 'mainHand', partLabel: '主手', state: 'wounded', stateLabel: '伤', sev: 'laceration', left: 2, cap: 3, scar: false },
    { part: 'torso', partLabel: '躯干', state: 'healed', stateLabel: '愈', sev: 'fracture', left: null, cap: 0, scar: true }
  ] };
};
const INJ_FAKE = { read: READ_ONE, feeOf: function (sev) { return sev === 'laceration' ? 12 : (sev === 'fracture' ? 25 : null); } };
const ECO_FAKE = { money: function () { return '银元'; }, purse: function () { return { ok: true, amount: 100, unit: '银元' }; } };


// ── 判据函数（真源与负控制**共用同一份**）──────────────────────────
//   负控制若另写一份判据，就会「破坏一处、检查另一处」，等于没有负控制。
function injWA(people, extra) {
  const WA = {
    store: makeStore(people || { '玩家': { name: '玩家', resources: { '银元': 100 } } }),
    clock: { now: function () { return 700; } },
    inputGuard: { text: function (v, m) { return String(v == null ? '' : v).slice(0, m || 60); } }
  };
  const e = extra || {};
  Object.keys(e).forEach(function (k) { WA.store.mem[k] = e[k]; });
  return WA;
}
function runEngine(src, WA, name) {
  vm.runInNewContext(src, { window: { WorldAxis: WA } }, { filename: name });
  return WA;
}
function injRun(src, people, extra) { return runEngine(src, injWA(people, extra), 'injury-state.js'); }
function ecoRun(src, people) { return runEngine(src, injWA(people), 'economy.js'); }
function rich() { return { '玩家': { name: '玩家', resources: { '银元': 100 } } }; }
function poor() { return { '玩家': { name: '玩家', resources: { '银元': 5 } } }; }
function pageOf(over, actSrc) { return renderPage(over, actSrc).html; }

// A7 用的顺序判据（N1 破坏后必须让它变红 ⇒ 同一表达式，不许改口径）
function pPayFirst(src) {
  const iPay = src.indexOf('const pay = WA.economy.charge(');
  const iTreat = src.indexOf('const r = WA.injuryState.treat(');
  return iPay > 0 && iTreat > 0 && iPay < iTreat;
}
// D1：诊金与严重度**同集**（每一档都有价，不多不少）
function pFeeSameSet(src) {
  const WA = injRun(src);
  const sev = WA.injuryState.SEVERITIES;
  return sev.length === 5 && sev.every(function (s) { return typeof WA.injuryState.feeOf(s) === 'number'; });
}
// D2：表外 ⇒ null（不猜一个价；给 0 也是猜）
function pFeeOutOfTable(src) {
  const WA = injRun(src);
  return WA.injuryState.feeOf('unknown') === null
    && WA.injuryState.feeOf('Minor') === null
    && WA.injuryState.feeOf('') === null;
}
// D3：轻 → 重 价不下降（不是「差不多」，是不许倒挂）
function pFeeMonotone(src) {
  const WA = injRun(src);
  const f = WA.injuryState.SEVERITIES.map(function (s) { return WA.injuryState.feeOf(s); });
  for (let i = 1; i < f.length; i++) if (!(f[i] >= f[i - 1])) return false;
  return f[0] > 0;
}
// D4：扣对（票面数与仓里数一起对，只对一边等于没对）
function pChargeExact(src) {
  const WA = ecoRun(src, rich());
  const r = WA.economy.charge('玩家', 12, '诊金：主手');
  const left = WA.store.get().people['玩家'].resources['银元'];
  return r.ok === true && r.paid === 12 && r.left === 88 && left === 88 && r.unit === '银元';
}
// D5：不够钱 ⇒ 拒收且**一分不动**（拒收不是赊账）
function pNoCredit(src) {
  const WA = ecoRun(src, poor());
  const r = WA.economy.charge('玩家', 12, '诊金');
  const left = WA.store.get().people['玩家'].resources['银元'];
  return r.ok === false && r.reason === 'cannot-afford' && r.want === 12 && r.have === 5 && left === 5;
}
// D6：没这个人 ⇒ unknown-person（不是「他没钱」），且不影响别人
function pChargeUnknown(src) {
  const WA = ecoRun(src, rich());
  const r = WA.economy.charge('路人', 12, '诊金');
  const left = WA.store.get().people['玩家'].resources['银元'];
  return r.ok === false && r.reason === 'unknown-person' && left === 100;
}
// D7：坏数 ⇒ bad-amount，且不动账
function pChargeBadAmount(src) {
  const WA = ecoRun(src, rich());
  const a1 = WA.economy.charge('玩家', -1, 'x');
  const b1 = WA.economy.charge('玩家', 'abc', 'x');
  const left = WA.store.get().people['玩家'].resources['银元'];
  return a1.reason === 'bad-amount' && b1.reason === 'bad-amount' && left === 100;
}
// D8：purse 与 charge 同源（扣前读 100、扣后读 88）
function pPurseAgrees(src) {
  const WA = ecoRun(src, rich());
  const before = WA.economy.purse('玩家');
  WA.economy.charge('玩家', 12, '诊金');
  const after = WA.economy.purse('玩家');
  return before.ok === true && before.amount === 100 && after.amount === 88 && after.unit === before.unit;
}
// D9：purse 的两种缺席各有自己的话
function pPurseRefusals(src) {
  const WA = ecoRun(src, rich());
  return WA.economy.purse('路人').reason === 'unknown-person' && WA.economy.purse('').reason === 'missing-who';
}
// D10：真治 ⇒ 状态机前进（hurt → healed）
function pTreatForward(src) {
  const WA = injRun(src, { '玩家': { name: '玩家', resources: {} } });
  const h = WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  if (!h.ok) return false;
  const r = WA.injuryState.treat({ who: '玩家', part: 'mainHand', by: 'clinic' });
  const row = WA.injuryState.read({ who: '玩家' }).rows.filter(function (x) { return x.part === 'mainHand'; })[0];
  return r.ok === true && r.from === 'hurt' && r.state === 'healed' && !!row && row.state === 'healed';
}
// D11：治好 ≠ 没废过（疤留着，且 read 也念得出来）
function pTreatKeepsScar(src) {
  const WA = injRun(src, { '玩家': { name: '玩家', resources: {} } }, {
    injuryState: { items: { '玩家·torso': { who: '玩家', part: 'torso', sev: 'fracture', state: 'crippled', rounds: 0, at: 1, scar: true, history: [] } } }
  });
  const r = WA.injuryState.treat({ who: '玩家', part: 'torso', by: 'clinic' });
  const row = WA.injuryState.read({ who: '玩家' }).rows.filter(function (x) { return x.part === 'torso'; })[0];
  return r.ok === true && r.scar === true && !!row && row.scar === true && row.state === 'healed';
}
// D12：已愈 ⇒ already-healed（不重复计一次治疗）
function pTreatOnce(src) {
  const WA = injRun(src, { '玩家': { name: '玩家', resources: {} } });
  WA.injuryState.hurt({ who: '玩家', part: 'legs', sev: 'minor' });
  WA.injuryState.treat({ who: '玩家', part: 'legs', by: 'clinic' });
  const again = WA.injuryState.treat({ who: '玩家', part: 'legs', by: 'clinic' });
  return again.ok === false && again.reason === 'already-healed';
}
// B 渲染判据（同一份给 N5 用）
function pHealedHidden(actSrc) {
  const h = pageOf({ injuryState: INJ_FAKE, economy: ECO_FAKE }, actSrc);
  const btns = h.split('data-wj="do-heal"').length - 1;
  return h.indexOf('求医（1 处伤）') >= 0 && h.indexOf('主手') >= 0 && h.indexOf('躯干') < 0 && btns === 1;
}
// 诊金与单位都从引擎念（同一份给 N6 用）
function pFeeFromEngine(actSrc) {
  const inj = { read: function () {
    return { ok: true, rows: [
      { part: 'torso', partLabel: '躯干', state: 'hurt', stateLabel: '伤', sev: 'fracture', left: 3, cap: 3, scar: false }
    ] };
  }, feeOf: function (sev) { return sev === 'fracture' ? 25 : null; } };
  const h = pageOf({ injuryState: inj, economy: { money: function () { return '铜板'; } } }, actSrc);
  return h.indexOf('诊金 25 铜板') >= 0;
}
// 两条拒收守卫（同一份给 N7 / N8 用）
function pFeeGuard(src) { return src.indexOf('if (fee === null) {') >= 0 && src.indexOf('不替你估一个价') >= 0; }
function pHeavyGuard(src) { return src.indexOf("String(row.sev) === 'severed'") >= 0 && src.indexOf('这里下不了手') >= 0; }

// ══════════════ B 渲染面（假引擎）═════════════
console.log('B 渲染面（假引擎）');
{
  const h = pageOf({ injuryState: { read: function () { return { ok: true, rows: [] }; }, feeOf: INJ_FAKE.feeOf }, economy: ECO_FAKE });
  a(h.indexOf('求医') < 0, 'B1: 身上没伤 ⇒ 一个字都不摆（不是「求医（0 处伤）」）');
}
{
  const h = pageOf({ injuryState: INJ_FAKE, economy: ECO_FAKE });
  a(h.indexOf('求医（1 处伤）') >= 0 && h.indexOf('<b>主手</b>') >= 0
    && h.indexOf('（剩 2/3 回合）') >= 0 && h.indexOf('诊金 12 银元') >= 0,
    'B2: 有伤就念四个数：处数（1）· 部位（主手）· 剩几回合（2/3）· 诊金（12 银元）');
}
a(pHealedHidden(ACT) === true, 'B3: 已「愈」的躯干不列，只列还在伤的主手（疤不该长出按钮）');
{
  const h = pageOf({ injuryState: INJ_FAKE, economy: ECO_FAKE });
  a((h.split('data-wj="do-heal"').length - 1) === 1 && h.indexOf('data-part="mainHand"') >= 0,
    'B4: 按钮带部位（data-part=mainHand）—— 事件层才知道治哪一处');
}
{
  const noOk = { read: function () { return { rows: READ_ONE().rows }; }, feeOf: INJ_FAKE.feeOf };
  const h = pageOf({ injuryState: noOk, economy: ECO_FAKE });
  a(h.indexOf('求医') < 0, 'B5: 假读数缺 ok（形状不对）⇒ 不摆块（宁可空白，不拿错形状当有伤）');
}
{
  const dis = { read: function () { return { ok: true, reason: 'disabled', rows: [] }; }, feeOf: INJ_FAKE.feeOf };
  const h = pageOf({ injuryState: dis, economy: ECO_FAKE });
  a(h.indexOf('伤情记录关着') >= 0 && h.indexOf('求医（') < 0,
    'B6: 关着就说关着（不是「你没伤」），且不摆空列表');
}
{
  const h = pageOf({ injuryState: undefined, economy: ECO_FAKE });
  a(typeof h === 'string' && h.indexOf('求医') < 0, 'B7: 伤情引擎缺席 ⇒ 不摆块也不炸（引擎不在 ≠ 你没伤）');
}
{
  const noFee = { read: READ_ONE, feeOf: function () { return null; } };
  const h = pageOf({ injuryState: noFee, economy: ECO_FAKE });
  a(h.indexOf('诊金读数不可用') >= 0 && h.indexOf('诊金 0') < 0,
    'B8: 表外档次 ⇒ 念「读数不可用」，不替你估一个 0');
}
a(pFeeFromEngine(ACT) === true, 'B9: 诊金 25 与单位（铜板）都从引擎念 —— 页面不写死「银元」');
{
  const two = { read: function () {
    return { ok: true, rows: [
      { part: 'mainHand', partLabel: '主手', state: 'hurt', stateLabel: '伤', sev: 'laceration', left: 2, cap: 3, scar: false },
      { part: 'legs', partLabel: '腿', state: 'infected', stateLabel: '感染', sev: 'fracture', left: 1, cap: 2, scar: false }
    ] };
  }, feeOf: INJ_FAKE.feeOf };
  const h = pageOf({ injuryState: two, economy: ECO_FAKE });
  a(h.indexOf('求医（2 处伤）') >= 0 && (h.split('data-wj="do-heal"').length - 1) === 2,
    'B10: 两处伤 ⇒ 标题数 2、按钮两个（一处一个口子）');
}
{
  const h = pageOf({ injuryState: INJ_FAKE });
  a(h.indexOf('诊金 12') >= 0, 'B11: 经济引擎缺席时只念数、不念单位（不写死货币名）');
}
{
  const desk = { board: function () { return { ok: true, rows: [{ id: 'x1', state: 'ready', label: '挑水' }], counts: { total: 1 }, sources: [] }; }, sources: function () { return []; } };
  const h = pageOf({ actionDesk: desk, injuryState: INJ_FAKE, economy: ECO_FAKE });
  a(h.indexOf('现在能做（1）') >= 0 && h.indexOf('求医（1 处伤）') >= 0 && h.indexOf('data-wj="do-heal"') >= 0,
    'B12: 行动桌**有行**时求医块也挂（不是只在空表分支）');
}
{
  const p = renderPage({ injuryState: INJ_FAKE, economy: ECO_FAKE });
  const before = JSON.stringify(p.WA.store.get());
  p.WA.playerActionPage.page({}, CTX);
  a(JSON.stringify(p.WA.store.get()) === before, 'B13: 页面零写（画两遍 store 一字未动）');
}
{
  const h = pageOf({ injuryState: INJ_FAKE, economy: ECO_FAKE });
  a(h.indexOf('你身上有 100 银元') >= 0, 'B14: 念钱囊（100 银元）—— 求医前先知道自己付不付得起');
}
{
  const noPurse = { money: function () { return '银元'; }, purse: function () { return { ok: false, reason: 'unknown-person' }; } };
  const h = pageOf({ injuryState: INJ_FAKE, economy: noPurse });
  a(h.indexOf('你身上有') < 0, 'B15: 钱囊读不出来 ⇒ 这一行不写（写个 0 等于替他断定「你没钱」）');
}

// ══════════════ D 引擎行为（真引擎）═════════════
console.log('D 引擎行为（真引擎 · injury-state / economy）');
a(pFeeSameSet(INJ) === true, 'D1: 诊金表与 SEVERITIES 同集（5 档逐一有价）');
a(pFeeOutOfTable(INJ) === true, 'D2: 表外（unknown / Minor / 空）⇒ null，不猜价');
a(pFeeMonotone(INJ) === true, 'D3: 轻→重价不下降（不许倒挂）');
a(pChargeExact(ECO) === true, 'D4: charge 扣对：100 − 12 = 88，回执与仓里两处都对');
a(pNoCredit(ECO) === true, 'D5: 不够钱 ⇒ cannot-afford（want 12 / have 5），余额仍是 5（拒收不是赊账）');
a(pChargeUnknown(ECO) === true, 'D6: 没这个人 ⇒ unknown-person，且不动别人的钱');
a(pChargeBadAmount(ECO) === true, 'D7: 坏数（-1 / 非数）⇒ bad-amount，且不动账');
a(pPurseAgrees(ECO) === true, 'D8: purse 与 charge 同源（扣前 100、扣后 88）');
a(pPurseRefusals(ECO) === true, 'D9: purse 两种缺席各有自己的话（unknown-person / missing-who）');
a(pTreatForward(INJ) === true, 'D10: 真治 ⇒ 状态机前进（hurt → healed，from 如实回报）');
a(pTreatKeepsScar(INJ) === true, 'D11: 治好「残」⇒ 疤留着（治好 ≠ 没废过）');
a(pTreatOnce(INJ) === true, 'D12: 已愈再治 ⇒ already-healed（不重复计一次治疗）');

// ══════════════ E 拒收理由（四条 + 两条缺口，各有真源）═════════════
console.log('E 拒收理由');
{
  const iNoDoc = JRN.indexOf("if (!WA.surgicalTriage || typeof WA.surgicalTriage.view !== 'function') {");
  const iHeavy = JRN.indexOf("String(row.sev) === 'severed'");
  const iFee = JRN.indexOf('const fee = (typeof WA.injuryState.feeOf === \'function\') ? WA.injuryState.feeOf(row.sev) : null;');
  const iCharge = JRN.indexOf('const pay = WA.economy.charge(');
  a(iNoDoc > 0 && iHeavy > iNoDoc && iFee > iHeavy && iCharge > iFee,
    'E1: 四道闸有次序：没医 → 太重 → 无价 → 扣款（断肢那一档不先收钱）');
}
a(JRN.indexOf('没有能下手的人') >= 0 && JRN.indexOf('分诊功能暂不可用') >= 0 && JRN.indexOf('不是「你这伤不用治」') >= 0,
  'E2: 没医 ⇒ 点名「没有能下手的人」，并说清不是「伤不重」');
a(JRN.indexOf('这地方的手术台关着') >= 0 && JRN.indexOf('关着不等于你的伤不重') >= 0,
  'E3: 分诊关着 ⇒ 说关着（不读成「没医」也不读成「不用治」）');
a(pHeavyGuard(JRN) === true, 'E4: 断肢 ⇒ 「太重，这里下不了手 —— 不是钱的事」');
a(pFeeGuard(JRN) === true, 'E5: 无价 ⇒ 「不在价目表上，不替你估一个价」');
a(JRN.indexOf("pay.reason === 'cannot-afford'") >= 0 && JRN.indexOf('钱不够：诊金 ') >= 0
  && JRN.indexOf('你身上有 ') >= 0,
  'E6: 没钱 ⇒ 念 want / have / unit 三个数（只说「不够」等于没说）');
a(JRN.indexOf('暂时无法收取诊金') >= 0 && JRN.indexOf('不会假装收过') >= 0,
  'E7: 收款口缺席 ⇒ 明说「不假装收过」，也不动手');
a(JRN.indexOf('这一处伤不在了') >= 0 && JRN.indexOf('疤还在，但没东西可治') >= 0,
  'E8: 点击时重查：伤不在了 / 已愈，各有自己的话（不认页面渲染期的旧状态）');

// ══════════════ F 回执 ══════════════
console.log('F 回执');
a(JRN.indexOf("' → 愈'") >= 0, 'F1: 治成 ⇒ 念「from → 愈」（状态机前进看得见）');
a(JRN.indexOf('；疤留着。') >= 0, 'F2: 有疤 ⇒ 回执里念「疤留着」');
a(JRN.indexOf(" 诊金 ' + String(pay.paid) + ' ' + String(pay.unit || '') + '（剩 ' + String(pay.left)") >= 0,
  'F3: 回执带诊金与余额（诊金 N 单位（剩 M））—— 收了多少钱、还剩多少，一句话说完');
{
  const iTreat = JRN.indexOf('const r = WA.injuryState.treat(');
  const iSorry = JRN.indexOf('这一笔得记着讨回来');
  a(iSorry > iTreat && JRN.indexOf('钱扣了（') >= 0,
    'F4: 钱扣了但没治成 ⇒ 单独一条回执，念「讨回来」（不许静默吞掉）');
}
a(JRN.indexOf("String(r.from || row.state)") >= 0, 'F5: 回执的「从哪一态」取自引擎回执，不取自页面');

// ══════════════ G 端到端（真引擎 + 真页面）═════════════
console.log('G 端到端（真伤情引擎 + 真经济引擎 + 真页面）');
function scene(people, over) {
  const WA = waBase(over);
  if (people) WA.store = makeStore(people);
  runEngine(INJ, WA, 'injury-state.js');
  runEngine(ECO, WA, 'economy.js');
  runEngine(ACT, WA, 'player-action-page.js');
  return { WA: WA, html: function () { return WA.playerActionPage.page({}, CTX); } };
}
{
  const S = scene();
  const h = S.WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const html = S.html();
  a(h.ok === true && html.indexOf('求医（1 处伤）') >= 0 && html.indexOf('<b>主手</b>') >= 0,
    'G1: 真受伤 ⇒ 页面上真出现「求医」块（1 处伤 · 主手）');
}
{
  const S = scene();
  S.WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const fee = S.WA.injuryState.feeOf('laceration');
  const unit = S.WA.economy.money();
  const html = S.html();
  a(fee === 12 && html.indexOf('诊金 ' + fee + ' ' + unit) >= 0,
    'G2: 页面念的诊金 === 真 feeOf（12）+ 真 money（银元）');
}
{
  const S = scene();
  S.WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const fee = S.WA.injuryState.feeOf('laceration');
  const pay = S.WA.economy.charge('玩家', fee, '诊金：主手');
  const left = S.WA.economy.purse('玩家').amount;
  const storeLeft = S.WA.store.get().people['玩家'].resources['银元'];
  a(pay.ok === true && pay.paid === 12 && left === 88 && storeLeft === 88,
    'G3: 真 charge 扣对，purse 与 store 三处读数一致（100 → 88）');
}
{
  const S = scene();
  S.WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const before = S.html().indexOf('求医（1 处伤）') >= 0;
  const t = S.WA.injuryState.treat({ who: '玩家', part: 'mainHand', by: 'clinic' });
  const after = S.html();
  a(before && t.ok === true && t.from === 'hurt' && after.indexOf('求医（') < 0,
    'G4: 真治之后「求医」块消失（治好了就不该再长按钮）');
}
{
  const S = scene();
  S.WA.injuryState.hurt({ who: '玩家', part: 'torso', sev: 'fracture' });
  S.WA.injuryState.tick({ rounds: 3 });
  S.WA.injuryState.tick({ rounds: 2 });
  const row = S.WA.injuryState.read({ who: '玩家' }).rows.filter(function (x) { return x.part === 'torso'; })[0];
  const t = S.WA.injuryState.treat({ who: '玩家', part: 'torso', by: 'clinic' });
  a(!!row && row.state === 'crippled' && row.scar === true && t.ok === true && t.from === 'crippled' && t.scar === true,
    'G5: 真链 伤 →（3 回合）感染 →（2 回合）残 → 治：疤留着（「残」也能治，但治好 ≠ 没废过）');
}
{
  const S = scene(poor());
  S.WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const fee = S.WA.injuryState.feeOf('laceration');
  const pay = S.WA.economy.charge('玩家', fee, '诊金');
  const html = S.html();
  a(pay.reason === 'cannot-afford' && pay.want === 12 && pay.have === 5
    && S.WA.economy.purse('玩家').amount === 5 && html.indexOf('主手') >= 0,
    'G6: 钱不够 ⇒ 拒收（want 12 / have 5）、钱一分没动、伤还在页面上');
}
{
  const S = scene();
  S.WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  S.WA.injuryState.tick({ rounds: 1 });
  const row = S.WA.injuryState.read({ who: '玩家' }).rows.filter(function (x) { return x.part === 'mainHand'; })[0];
  const html = S.html();
  a(!!row && row.left === 2 && html.indexOf('（剩 ' + row.left + '/' + row.cap + ' 回合）') >= 0,
    'G7: 页面念的剩余回合 === 真 read 的 left/cap（2/3）');
}
{
  // 「关着」走**真实的设置总线形态**（引擎 settings() 的第一条分支）：
  //   不用 setSettings 是因为那是「设置口」，测试里的调用会把它的登记读成过期消费者。
  const bus = {
    read: function (reg) { return (reg && reg.module === 'injuryState') ? { enabled: false } : {}; },
    normalize: function (reg, def) { return def; },
    saveOrThrow: function (reg, v) { return { ok: true, value: v }; }
  };
  const S = scene(null, { settingsBus: bus });
  S.WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const raw = S.WA.injuryState.read({ who: '玩家' });
  const html = S.html();
  a(raw.reason === 'disabled' && html.indexOf('伤情记录关着') >= 0 && html.indexOf('求医（') < 0,
    'G8: 真关掉伤情记录（走 settingsBus）⇒ 页面说「关着」而不是「你没伤」，也不摆按钮');
}
{
  const S = scene();
  S.WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const before = JSON.stringify(S.WA.store.get());
  S.html(); S.html();
  a(JSON.stringify(S.WA.store.get()) === before, 'G9: 真引擎在场时连画两遍，store 一字未动');
}
{
  const S = scene();
  S.WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const before = S.html();
  S.WA.economy.charge('玩家', S.WA.injuryState.feeOf('laceration'), '诊金');
  const after = S.html();
  a(before.indexOf('你身上有 100 银元') >= 0 && after.indexOf('你身上有 88 银元') >= 0,
    'G10: 页面念的钱囊 === 真 purse（收诊金前 100、后 88）');
}

// ══════════════ N 负控制（每处破坏都必须让**同一个**判据变红）═════════════
console.log('N 负控制');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  let j = cut(JRN, "      const pay = WA.economy.charge(who, fee, '诊金：' + String(row.partLabel || part));\n", '', 'order-del');
  j = cut(j, "      const r = WA.injuryState.treat({ who: who, part: part, by: 'clinic' });",
    "      const r = WA.injuryState.treat({ who: who, part: part, by: 'clinic' });\n      const pay = WA.economy.charge(who, fee, '诊金：' + String(row.partLabel || part));", 'order-add');
  a(pPayFirst(j) === false, 'N1: 把收款挪到治疗后 ⇒「先扣款再治」变红（A7 咬得住）');
}
{
  const inj2 = cut(INJ, "    const v = FEE_BY_SEV[k];\n    return (typeof v === 'number') ? v : null;",
    "    const v = FEE_BY_SEV[k];\n    return (typeof v === 'number') ? v : 0;", 'fee-zero');
  a(pFeeOutOfTable(inj2) === false, 'N2: 表外给 0（也是猜一个价）⇒「表外必须 null」变红');
}
{
  const eco3 = cut(ECO, "        if (have < n) { out = { ok: false, reason: 'cannot-afford', want: n, have: have }; return false; }",
    "        if (have < n) { pur[unit] = 0; out = { ok: true, who: name, paid: have, left: 0, unit: unit, note: '赊' }; return true; }", 'credit');
  a(pNoCredit(eco3) === false, 'N3: 赊账（不够也扣到 0 并说成功）⇒「拒收不是赊账」变红');
}
{
  const inj4 = cut(INJ, "      row.state = 'healed';\n      row.rounds = 0;",
    "      row.state = 'healed';\n      row.rounds = 0;\n      row.scar = false;", 'scar-wipe');
  a(pTreatKeepsScar(inj4) === false, 'N4: 治时洗掉疤 ⇒「治好 ≠ 没废过」变红');
}
{
  const act5 = cut(ACT, "    const hurt = r.rows.filter(function (x) { return x && x.state !== 'healed'; });",
    "    const hurt = r.rows.filter(function (x) { return !!x; });", 'healed-listed');
  a(pHealedHidden(act5) === false, 'N5: 把已愈的也列出来 ⇒「已愈不摆按钮」变红');
}
{
  const act6 = cut(ACT, "      const fee = (WA.injuryState && typeof WA.injuryState.feeOf === 'function') ? WA.injuryState.feeOf(x.sev) : null;",
    "      const fee = 12;", 'fee-hardcode');
  a(pFeeFromEngine(act6) === false, 'N6: 页面写死 12 ⇒「诊金从引擎念」变红');
}
{
  const j7 = cut(JRN, '      if (fee === null) {', '      if (false) {', 'fee-guard');
  a(pFeeGuard(j7) === false, 'N7: 拿掉「无价」这道闸 ⇒ E5 变红');
}
{
  const j8 = cut(JRN, "      if (String(row.sev) === 'severed') {", "      if (String(row.sev) === 'never') {", 'heavy-guard');
  a(pHeavyGuard(j8) === false, 'N8: 把「断肢」放行 ⇒ E4 变红（太重那一档会开始收钱）');
}


// ══════════════ H 事件层真跑（把 do-heal 分支切出来真执行）═════════════
//   为什么非跑不可：A6/A7/E/F 全是**读源码**。分支里少一个 return、判反一个 !，
//   源码判据照样全绿，而玩家点了什么也不会发生。这里把 `if (a === 'do-heal') {...}`
//   整段切出来，用真伤情引擎 + 真经济引擎 + 假分诊台跑一遍九种现场。
console.log('H 事件层真跑（do-heal 分支切出来执行）');
function healSlice(jsrc) {
  const s = jsrc.indexOf("if (a === 'do-heal') {");
  const e = jsrc.indexOf("if (a === 'do-bargain') {");
  if (s < 0 || e < s) return null;
  return jsrc.slice(s, e);
}
function healRun(jsrc, WA, part) {
  const log = { toast: [], renders: 0, err: '' };
  const t = { dataset: { part: part === undefined ? 'mainHand' : part }, disabled: false };
  WA.mainWin = WA.mainWin || { SillyTavern: { getContext: function () { return { name1: '玩家' }; } } };
  const body = healSlice(jsrc);
  if (!body) { log.err = 'no-branch'; return { log: log, t: t }; }
  const fn = new Function('a', 'e', 't', 'toast', 'render', 'WA', 'window',
    '(function(){' + body + '})();');
  try {
    fn('do-heal', { preventDefault: function () {} }, t,
      function (x) { log.toast.push(String(x)); }, function () { log.renders++; }, WA, {});
  } catch (err) { log.err = String((err && err.message) || err); }
  return { log: log, t: t };
}
function said(r) { return r.log.toast.join(' | '); }
function hScene(people) {
  const WA = injWA(people || rich());
  runEngine(INJ, WA, 'injury-state.js');
  runEngine(ECO, WA, 'economy.js');
  WA.surgicalTriage = { view: function () { return { ok: true, enabled: true }; } };
  return WA;
}
// H1：没医 ⇒ 一句「没有能下手的人」，钱与伤都不动
function pNoDoc(jsrc) {
  const WA = hScene();
  delete WA.surgicalTriage;
  WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const r = healRun(jsrc, WA, 'mainHand');
  const row = WA.injuryState.read({ who: '玩家' }).rows[0];
  return said(r).indexOf('没有能下手的人') >= 0 && row.state === 'hurt'
    && WA.economy.purse('玩家').amount === 100;
}
// H2：分诊关着 ⇒ 说关着，钱与伤都不动
function pTriageOff(jsrc) {
  const WA = hScene();
  WA.surgicalTriage = { view: function () { return { ok: true, enabled: false }; } };
  WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const r = healRun(jsrc, WA, 'mainHand');
  const row = WA.injuryState.read({ who: '玩家' }).rows[0];
  return said(r).indexOf('手术台关着') >= 0 && row.state === 'hurt'
    && WA.economy.purse('玩家').amount === 100;
}
// H3：断肢 ⇒ 太重（**不收钱**：先判重再判钱）
function pTooHeavy(jsrc) {
  const WA = hScene();
  WA.injuryState.hurt({ who: '玩家', part: 'legs', sev: 'severed' });
  const r = healRun(jsrc, WA, 'legs');
  const row = WA.injuryState.read({ who: '玩家' }).rows[0];
  return said(r).indexOf('下不了手') >= 0 && row.state === 'hurt'
    && WA.economy.purse('玩家').amount === 100;
}
// H4：没钱 ⇒ **两面都要对**：钱没动、伤也没治（这是「先扣款再治」的真凭据）
function pNoPayNoTreat(jsrc) {
  const WA = hScene(poor());
  WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const r = healRun(jsrc, WA, 'mainHand');
  const row = WA.injuryState.read({ who: '玩家' }).rows[0];
  return row.state === 'hurt' && WA.economy.purse('玩家').amount === 5
    && said(r).indexOf('钱不够') >= 0;
}
// H5：正常路径 ⇒ 钱扣对、伤前进、回执念全（诊金与余额都在）
function pPayAndTreat(jsrc) {
  const WA = hScene();
  WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const r = healRun(jsrc, WA, 'mainHand');
  const row = WA.injuryState.read({ who: '玩家' }).rows[0];
  const s = said(r);
  return row.state === 'healed' && WA.economy.purse('玩家').amount === 88
    && s.indexOf('治好了「主手」') >= 0 && s.indexOf('hurt → 愈') >= 0 && s.indexOf('（剩 88）') >= 0;
}
// H6：钱扣了但没治成 ⇒ 必须念「讨回来」（钱真的少了，事没办成）
function pPaidButFailed(jsrc) {
  const WA = injWA(rich());
  runEngine(ECO, WA, 'economy.js');
  WA.surgicalTriage = { view: function () { return { ok: true, enabled: true }; } };
  WA.injuryState = {
    read: function () { return { ok: true, rows: [
      { part: 'mainHand', partLabel: '主手', state: 'hurt', stateLabel: '伤', sev: 'laceration', left: 2, cap: 3, scar: false }
    ] }; },
    feeOf: function () { return 12; },
    treat: function () { return { ok: false, reason: 'missing' }; }
  };
  const r = healRun(jsrc, WA, 'mainHand');
  return WA.economy.purse('玩家').amount === 88 && said(r).indexOf('讨回来') >= 0;
}
// H7：已愈 ⇒ 说「已经愈了」，不收钱
function pAlreadyHealed(jsrc) {
  const WA = hScene();
  WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  WA.injuryState.treat({ who: '玩家', part: 'mainHand', by: 'clinic' });
  const r = healRun(jsrc, WA, 'mainHand');
  return said(r).indexOf('已经「愈」了') >= 0 && WA.economy.purse('玩家').amount === 100;
}
// H8：这一处伤不在了 ⇒ 说「不在了」，不收钱
function pGone(jsrc) {
  const WA = hScene();
  const r = healRun(jsrc, WA, 'mainHand');
  return said(r).indexOf('这一处伤不在了') >= 0 && WA.economy.purse('玩家').amount === 100;
}
// H9：按钮没带部位 ⇒ 说「没带部位」，不收钱
function pNoPart(jsrc) {
  const WA = hScene();
  WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  const r = healRun(jsrc, WA, '');
  return said(r).indexOf('没带部位') >= 0 && WA.economy.purse('玩家').amount === 100;
}
a(healSlice(JRN) !== null && healSlice(JRN).length > 500, 'H0: 能把 do-heal 整段切出来（否则下面全是空跑）');
a(pNoDoc(JRN) === true, 'H1: 真跑 · 没医 ⇒ 「没有能下手的人」，钱与伤都不动');
a(pTriageOff(JRN) === true, 'H2: 真跑 · 分诊关着 ⇒ 「手术台关着」，钱与伤都不动');
a(pTooHeavy(JRN) === true, 'H3: 真跑 · 断肢 ⇒ 「下不了手」，**一分钱没收**（先判重再判钱）');
a(pNoPayNoTreat(JRN) === true, 'H4: 真跑 · 没钱 ⇒ 钱没动（5）**且**伤没治（hurt）—— 先扣款再治的真凭据');
a(pPayAndTreat(JRN) === true, 'H5: 真跑 · 正常 ⇒ 100 → 88、伤 → 愈、回执念「hurt → 愈」「（剩 88）」');
a(pPaidButFailed(JRN) === true, 'H6: 真跑 · 钱扣了没治成 ⇒ 钱真的少了（88）且念「讨回来」');
a(pAlreadyHealed(JRN) === true, 'H7: 真跑 · 已愈 ⇒ 说「已经愈了」，不收钱');
a(pGone(JRN) === true, 'H8: 真跑 · 伤不在了 ⇒ 说「不在了」，不收钱');
a(pNoPart(JRN) === true, 'H9: 真跑 · 按钮没带部位 ⇒ 说「没带部位」，不收钱');

{
  let j = cut(JRN, "      const pay = WA.economy.charge(who, fee, '诊金：' + String(row.partLabel || part));\n", '', 'ord2-del');
  j = cut(j, "      const r = WA.injuryState.treat({ who: who, part: part, by: 'clinic' });",
    "      const r = WA.injuryState.treat({ who: who, part: part, by: 'clinic' });\n      const pay = WA.economy.charge(who, fee, '诊金：' + String(row.partLabel || part));", 'ord2-add');
  a(pNoPayNoTreat(j) === false, 'N9: 先治后收钱 ⇒ 真跑「没钱」那一场：伤被治了钱没付 ⇒ H4 变红');
}
{
  const j10 = cut(JRN, '      if (!pay || pay.ok !== true) {', '      if (false) {', 'pay-guard');
  a(pNoPayNoTreat(j10) === false, 'N10: 不检查收款结果 ⇒ 没钱也照治 ⇒ H4 变红');
}

// Missing price/payment must preserve both balances and injuries, not merely show prose.
function pUnavailablePayment(jsrc, noFee) {
  const WA = hScene();
  WA.injuryState.hurt({ who: '玩家', part: 'mainHand', sev: 'laceration' });
  if (noFee) WA.injuryState.feeOf = function () { return null; };
  else delete WA.economy.charge;
  const r = healRun(jsrc, WA, 'mainHand');
  const row = WA.injuryState.read({ who: '玩家' }).rows[0];
  return !r.log.err && r.t.disabled === false && row.state === 'hurt'
    && WA.economy.purse('玩家').amount === 100
    && said(r).indexOf(noFee ? '不替你估一个价' : '不会假装收过') >= 0;
}
a(pUnavailablePayment(JRN, true), 'H10: 无价时不猜价，钱与伤都不动，按钮恢复');
a(pUnavailablePayment(JRN, false), 'H11: 无收款功能时不假装收过，钱与伤都不动，按钮恢复');
{
  const missingGuard = cut(JRN, '      if (fee === null) {', '      if (false) {', 'no-price-runtime');
  a(!pUnavailablePayment(missingGuard, true), 'N11: 放行无价时同一行为判据必须失败');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);