'use strict';
// V33 OP5 —— 状态所有权补审：事务外读口返回快照、写只走事务。
//   每台两条判据：① 读口不开事务（transact 计数 0、存档序列化不变）；
//   ② 改读结果不污染存档（在返回值上改深层字段后，存档不变）。
//   基准同 V30 #15 human-realism（tests/human-realism-transaction-regression.js）。
//   单独跑：node tests/state-ownership-v33.js
process.chdir(require('path').join(__dirname, '..'));
require('./mock.js');
const W = require('./ui-gate-sync.js').fresh().WA;
W.store.init();

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; } else { fail++; console.log('  FAIL ' + name + (extra ? '  <' + extra + '>' : '')); }
}
const snap = () => JSON.stringify(W.store.get());
function strip(s) {
  const o = JSON.parse(s);
  if (o.meta) { delete o.meta.updatedAt; delete o.meta.writer; delete o.meta.writeSeq; delete o.meta.stateRev; }
  return JSON.stringify(o);
}
let txCount = 0;
const origTx = W.store.transact;
function counting(fn) {
  txCount = 0;
  W.store.transact = function () { txCount++; return origTx.apply(this, arguments); };
  try { return fn(); } finally { W.store.transact = origTx; }
}
// 一台读口的两条判据
function audit(label, read, mutate) {
  const s0 = snap();
  const r = counting(read);
  ok(label + '：读口不开事务', txCount === 0, 'tx=' + txCount);
  ok(label + '：读口不改存档（含 meta）', snap() === s0);
  if (mutate) {
    try { mutate(r); } catch (e) { ok(label + '：改返回值不抛', false, String(e && e.message)); }
    ok(label + '：改读结果不污染存档', snap() === s0);
  }
  return r;
}

// ── 种数据（全走公开写口）
W.store.transact(function (d) { d.rhythm = { phase: 'rise', seq: 3, cycles: 1, devices: [{ name: '倒叙', at: 2 }] }; });
const PT = W.phaseTransition, SL = W.socialLegacy, TL = W.techLineage, ST = W.spatialTopology;
PT.transition('东区', 'public-collaboration', { by: '议会' });
PT.declarePlaceLayout('东市', 'transit_hub', {});
TL.declareTradition('tr_glass', { name: '吹玻璃', method: 'apprenticeship', requiredMinStage: 2 });
TL.registerMaster('tr_glass', '老周', 3);
TL.declareStandard('std_a', { name: 'A 规', placeId: '东市', stationType: 'kiln', compatibilities: { std_b: { relation: 'requires_adapter' } } });
const leg = SL.acceptLegacy ? null : null;
ST.registerNode('hall', { name: '大堂', level: 'venue', affordances: ['shelter'] });
ST.registerNode('room1', { name: '一号房', level: 'subspace', parentId: 'hall' });
ST.connect('hall', 'room1', { status: 'open' });
ST.locateCharacter('甲', 'hall');

// 种出「旧档缺子容器」的形状：读口不得借机补齐（补齐属写，归写口）
W.store.transact(function (d) {
  delete d.phaseTransition.investments;
  d.socialLegacy = d.socialLegacy || { legacies: [], witnesses: [] };
  delete d.socialLegacy.claims; delete d.socialLegacy.handovers;
  delete d.techLineage.retrofits;
  delete d.spatialTopology.transitLocks;
});

// ── 1. rhythmLoop.view
audit('rhythmLoop.view', () => W.rhythmLoop.view(), r => { r.phase = 'X'; r.devices.push({ name: '注入', at: 9 }); });

// ── 2. evolution.activeSnapshot / worldReader.snapshot（reputation / economy）
audit('evolution.activeSnapshot', () => W.evolution.activeSnapshot(), r => {
  if (r.reputation) r.reputation.common = '注入'; if (r.economy) r.economy.climate = '注入';
});
audit('worldReader.snapshot', () => W.worldReader.snapshot(), r => {
  const e = r.evolution || {}; if (e.reputation) e.reputation.authority = '注入'; if (e.economy) e.economy.climate = '注入';
});

// ── 3. phaseTransition 读口
audit('phaseTransition.history', () => PT.history('东区'), r => { r.transitions[0].to = '注入'; r.transitions.push({}); });
audit('phaseTransition.evaluatePlacePath', () => PT.evaluatePlacePath('东市'));
audit('phaseTransition.planTransitionRoute', () => PT.planTransitionRoute('东市', 'shared_service_center'));
ok('phaseTransition：旧档缺 investments 时读口不补', !('investments' in W.store.get().phaseTransition));

// ── 4. socialLegacy 读口
audit('socialLegacy.legaciesOf', () => SL.legaciesOf('张三'), r => { r.legacies.push({ id: '注入' }); });
audit('socialLegacy.viewLegacy', () => SL.viewLegacy('nope'));
audit('socialLegacy.groupMemoryStance', () => SL.groupMemoryStance('g1', '甲'));
ok('socialLegacy：旧档缺 claims/handovers 时读口不补', !('claims' in W.store.get().socialLegacy) && !('handovers' in W.store.get().socialLegacy));

// ── 5. techLineage 读口
audit('techLineage.getTradition', () => TL.getTradition('tr_glass'), r => { r.status = '注入'; r.practitioners['老周'] = { stage: 0 }; Object.keys(r.practitioners).forEach(k => { r.practitioners[k].stage = -1; }); });
audit('techLineage.getStandard', () => TL.getStandard('std_a'), r => { r.compatibilities.std_b.relation = 'direct'; });
audit('techLineage.listStandards', () => TL.listStandards({}), r => { r.standards[0].name = '注入'; });
audit('techLineage.canProduce', () => TL.canProduce('tr_glass', '老周'));
ok('techLineage：旧档缺 retrofits 时读口不补', !('retrofits' in W.store.get().techLineage));
// 写口照常：读不补，写口补（ensureLineageStore 只在写路径）
ok('techLineage 写口照常可用', TL.registerMaster('tr_glass', '小李', 2).ok === true && !!TL.getTradition('tr_glass').practitioners);

// ── 6. spatialTopology 读口
audit('spatialTopology.getState', () => ST.getState(), r => { r.nodes.hall.name = '注入'; delete r.nodes.room1; r.portals.length = 0; r.transitLocks.x = 1; });
ok('spatialTopology：旧档缺 transitLocks 时读口不补', !('transitLocks' in W.store.get().spatialTopology));
audit('spatialTopology.getHierarchy', () => ST.getHierarchy('room1'), r => { r[0].name = '注入'; });
audit('spatialTopology.getAffordancesFor', () => ST.getAffordancesFor('甲'), r => { if (Array.isArray(r)) r.push('注入'); });
audit('spatialTopology.canTraverse', () => ST.canTraverse('hall', 'room1', {}));
audit('spatialTopology.buildBlock', () => ST.buildBlock());
// 写口照常：撤节点走 removeNodes（事务），spatial-bridge 的撤投影委托它
const rm = counting(() => ST.removeNodes(['room1']));
ok('spatialTopology.removeNodes 走事务且真删', txCount >= 1 && rm.ok && rm.removedNodes === 1 && !W.store.get().spatialTopology.nodes.room1, JSON.stringify(rm));
ok('removeNodes 顺带清掉两端都没了的通道之外的边保持', Array.isArray(W.store.get().spatialTopology.portals));

// ── 7. contractAudit：对账是诊断，不得改存档（含 horizon ledger 与 meta）
const s7 = snap();
const sum = counting(() => W.contractAudit.summaryText());
ok('contractAudit.summaryText 不改存档（含 meta）', snap() === s7);
ok('contractAudit.summaryText 照常给判语', typeof sum === 'string' && sum.length > 0);
const lane0 = JSON.stringify(W.store.get().evolution.horizon);
const rep = W.contractAudit.audit();
ok('contractAudit.audit 不推进 horizon ledger', JSON.stringify(W.store.get().evolution.horizon) === lane0);
ok('contractAudit.audit 沙箱内判据仍成立（全部字段实测消费）', rep.consumed.length === W.contractAudit.FIELDS.length, rep.consumed.length + '/' + W.contractAudit.FIELDS.length);
ok('contractAudit.audit 无阻断项', rep.verdict && rep.verdict.errorCount === 0, JSON.stringify(rep.verdict));
ok('contractAudit.audit 后存档完全一致', snap() === s7);
// 沙箱开不起来（授权拒写）时走旧路径：结果照出、存档逐字段还原
const keep = W.store.transact;
let denied = 0;
W.store.transact = function (fn, o) { denied++; return { ok: false, denied: true }; };
const s7b = snap();
let rep2 = null;
try { rep2 = W.contractAudit.consumedFields({ baseState: JSON.parse(s7b) }); } finally { W.store.transact = keep; }
ok('拒写时 consumedFields 仍返回逐字段结果', rep2 && Object.keys(rep2).length === W.contractAudit.FIELDS.length);
ok('拒写时存档（剔除写入元数据）不变', strip(snap()) === strip(s7b));

console.log('[state-ownership-v33] pass=' + pass + ' fail=' + fail);
if (fail) process.exitCode = 1;
