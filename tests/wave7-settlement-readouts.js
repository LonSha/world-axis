'use strict';
const assert = require('node:assert/strict');
const { WA: W } = require('./ui-gate-sync.js').fresh();
W.store.init();
let passed = 0;
function test(label, fn) { fn(); passed++; console.log('  ✓ ' + label); }
const world = () => JSON.stringify(W.store.get());
const setRound = (round, sent) => assert.equal(W.store.transact(d => {
  d.evolution.round = round; d.lastInjection = { round: sent };
}, 'wave7:test-round').ok, true);
W.worldBriefing.reset();
test('briefing establishes its first baseline at the actual round, not the injection coordinate', () => {
  setRound(12, 3);
  const before = world();
  const first = W.worldBriefing.snap();
  assert.deepEqual([first.round, first.firstRound, first.written], [12, true, 0]);
  assert.equal(world(), before);
  setRound(13, 3);
  const next = W.worldBriefing.snap();
  assert.deepEqual([next.round, next.firstRound], [13, false]);
});
W.appointment.setSettings({ enabled: true });
W.timeLedger.setSettings({ enabled: true });
test('time ledger reads only open, non-expired player windows, in ascending deadline order', () => {
  for (const [who, withWhom, place, from, to] of [
    ['甲', '你', '东井', 13, 15], ['你', '乙', '北棚', 12, 13], ['你', '甲', '远廊', 15, 20],
    ['甲', '乙', '私巷', 13, 13], ['你', '乙', '旧站', 11, 12], ['你', '乙', '已赴约', 13, 13]
  ]) assert.equal(W.appointment.make({ who, withWhom, place, from, to }).ok, true);
  assert.equal(W.store.transact(d => {
    Object.values(d.actors).flatMap(a => a.appointments || []).find(x => x.place === '已赴约').result = '赴约';
  }, 'wave7:closed-sample').ok, true);
  const before = world();
  const result = W.timeLedger.deadline();
  assert.deepEqual(Array.from(result.near, row => [row.title, row.inRounds]), [['北棚', 0], ['东井', 2]]);
  assert.equal(result.all, 3);
  assert.match(W.timeLedger.buildBlock(), /到期：北棚（本轮）/);
  assert.match(W.timeLedger.buildBlock(), /快到期限：东井（还 2 轮）/);
  assert.doesNotMatch(W.timeLedger.buildBlock(), /远廊|私巷|旧站|已赴约/);
  assert.equal(world(), before);
  W.appointment.setSettings({ enabled: false });
  assert.equal(W.timeLedger.deadline().near.length, 0);
});
W.worldChanges.setSettings({ enabled: true });
test('hidden current mutations produce no public change; visible mutations produce an aggregate only', () => {
  assert.equal(W.store.transact(d => {
    d.currents = [{ id: 'quiet', stage: 'a', summary: '机密', visibility: 'known', hidden: true },
      { id: 'ordinary', stage: 'a', summary: '可见私值不逐项读出', visibility: 'public' }];
  }, 'wave7:current-sample').ok, true);
  const base = W.worldChanges.capture();
  assert.equal(base.marks.currents.count, 1);
  assert.equal(W.store.transact(d => { d.currents[0].stage = 'b'; }, 'wave7:hidden').ok, true);
  assert.equal(W.worldChanges.settle(base).changed, 0);
  assert.equal(W.store.transact(d => { d.currents[1].stage = 'b'; }, 'wave7:visible').ok, true);
  assert.equal(W.worldChanges.settle(base).changed, 1);
  const before = world();
  assert.match(W.worldChanges.buildBlock(), /公开暗流：登记内容有更新（现有 1 项）/);
  assert.doesNotMatch(W.worldChanges.buildBlock(), /机密|可见私值/);
  assert.equal(world(), before);
});
W.opportunity.setSettings({ enabled: true });
W.act.setSettings({ enabled: true });
const now = W.clock.now('wave7');
const one = W.life.addGoal('乙', { text: '修门' });
assert.equal(one.ok, true);
assert.equal(W.life.addGoal('乙', { text: '关库', obstacle: '修门' }).ok, true);
const row = W.opportunity.collect(now).find(x => x.source === 'conflict');
assert.ok(row);
const id = row.id, O = W.opportunity;
assert.equal(O.sweep(now).ok, true);
test('scoped decline/defer refuse absent or outside actor without changing the store', () => {
  const before = world();
  for (const choice of ['decline', 'defer']) for (const actor of ['', '甲']) {
    assert.equal(O.respond(id, choice, { actor, now, by: 60000 }).reason, 'not-entitled');
    assert.equal(world(), before);
  }
});
assert.equal(O.respond(id, 'defer', { actor: '乙', now, by: 120000 }).ok, true);
const call = goalId => O.respond(id, 'take', { actor: '乙', now: now + 1, goalId, kind: W.act.KINDS[0] });
test('action refusal preserves the exact deferred record, action count and store', () => {
  const before = world(), added = W.act.stat().added;
  const failed = call('unknown');
  assert.deepEqual([failed.reason, failed.actReason, failed.rolledBack], ['action-refused', 'unknown-goal', true]);
  assert.equal(world(), before);
  assert.equal(W.act.stat().added, added);
  assert.equal(O.sweep(now + 2).ok, true);
  assert.deepEqual([O.view(id, { now }).stage, O.view(id, { now }).endAt], ['deferred', now + 120000]);
});
test('outer abort removes both halves of a tentative take; normal take leaves exactly one planned action', () => {
  const before = world();
  assert.equal(W.store.transact(() => {
    const tentative = call(one.id);
    assert.equal(tentative.ok, true);
    assert.equal(tentative.deferred, true);
    return false;
  }, 'wave7:outer-abort').aborted, true);
  assert.equal(world(), before);
  const reply = call(one.id);
  assert.equal(reply.ok, true);
  assert.equal(O.view(id, { now }).stage, 'taken');
  assert.deepEqual(Array.from(W.store.get().acts.rows.filter(a => a.person === '乙'), a => [a.id, a.status]), [[reply.actId, 'planned']]);
  const stored = world();
  assert.equal(call(one.id).reason, 'already-answered');
  assert.equal(world(), stored);
});
console.log('wave7 settlement readouts: ' + passed + ' / 失败 0');