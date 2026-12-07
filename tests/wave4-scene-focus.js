'use strict';
const assert = require('node:assert/strict');
const { WA: W } = require('./ui-gate-sync.js').fresh();
const Q = W.offstageQueue, V = W.weather;
const local = '铜棚', arrival = '栈房', storm = '远岸', dry = '未登记天气巷';
W.store.init();
W.world.setSettings({ enabled: true });
W.sceneSlice.setSettings({ enabled: true });
Q.setSettings({ enabled: true, maxPerRound: 3, idleRounds: 2 });
V.setSettings({ enabled: true, maxItems: 1 });
for (const name of [local, arrival, storm, dry]) assert.ok(W.world.addPlace({ name }).ok);
assert.ok(W.sceneSlice.set(local, 'outdoor').ok);
assert.equal(W.sceneSlice.read().reason, 'missing-fields');
for (const [place, kind] of [[local, 'clear'], [arrival, 'clear'], [storm, 'storm']]) assert.ok(V.setWeather(place, kind).ok);
const seed = (scene, trips = []) => W.store.transact(d => {
  d.evolution.round = 5;
  d.region.currentPlace = scene;
  d.people = { p_甲: { id: 'p_甲', name: '甲', location: local }, p_庚: { id: 'p_庚', name: '庚' } };
  d.actors = {};
  for (const [id, name, location, next, extras] of [
    ['weather-a', '甲', storm, '搬箱', {}], ['weather-b', '乙', local, '理账', {}],
    ['weather-c', '丙', arrival, '验章', {}], ['weather-d', '丁', storm, '买纸', {}],
    ['weather-e', '戊', local, '', {}], ['weather-f', '己', storm, '修瓦', { dead: true }],
    ['weather-g', '庚', '', '取信', {}]
  ]) d.actors[id] = { id, name, location, intent: next, ...extras };
  d.world.journeys = trips;
});
const journey = (person, status, from, to) => ({ id: person + status, person, status, from, to, left: 100, dueAt: 200, sceneOnly: true });
let pass = 0;
function test(label, fn) {
  const before = JSON.stringify(W.store.get());
  fn();
  assert.equal(JSON.stringify(W.store.get()), before, label + ' is read-only');
  pass++;
  console.log('  ✓ ' + label);
}
const names = x => Array.from(x, p => p.name);
const pick = o => names(Q.pick(o).picks);
seed(local);
test('known scene excludes actual occupants before quota; unknown location alone is not presence', () => {
  assert.deepEqual(pick(), ['丙', '丁', '庚']);
  assert.deepEqual(names(Q.view().picks), ['丙', '丁', '庚']);
  assert.doesNotMatch(Q.buildBlock(), /甲|乙|戊|己/);
  assert.match(Q.buildBlock(), /丙.*验章/);
});
test('explicit IDs and names still exclude without double counting', () => {
  const r = Q.pick({ exclude: ['weather-a', '乙', 'weather-d', '庚'] });
  assert.equal(r.excluded, 5);
  assert.deepEqual(names(r.picks), ['丙']);
});
test('weather quota reserves the known scene before more severe remote weather', () => {
  const text = V.buildBlock();
  assert.match(text, /铜棚：clear/);
  assert.doesNotMatch(text, /远岸：storm/);
  assert.match(text, /另有 2 处/);
});
seed(local, [journey('你', 'arrived', local, arrival), journey('乙', 'arrived', local, arrival), journey('丙', 'in-transit', arrival, '未公开终点')]);
test('player and NPC arrival outrank previous location; actor in transit is not at the old place', () => {
  assert.equal(W.world.where('你').place, arrival);
  const p = pick({ limit: 8 });
  assert.deepEqual(p, ['甲', '丙', '丁', '庚']);
  assert.doesNotMatch(Q.buildBlock(), /未公开终点/);
  assert.match(V.buildBlock(), /栈房：clear/);
});
for (const status of ['in-transit', 'halted']) {
  seed(local, [journey('你', status, local, arrival)]);
  test('player ' + status + ' does not reuse previous scene', () => {
    assert.ok(pick().includes('乙'));
    assert.match(V.buildBlock(), /远岸：storm/);
    assert.doesNotMatch(V.buildBlock(), /铜棚：clear|栈房：clear/);
  });
}
seed(dry);
test('unregistered local weather does not become clear', () => {
  assert.equal(V.weatherOf(dry).reason, 'missing');
  assert.match(V.buildBlock(), /远岸：storm/);
  assert.doesNotMatch(V.buildBlock(), /未登记天气巷：/);
});
Q.setSettings({ enabled: false }); V.setSettings({ enabled: false });
test('closed modules produce no projection and no queue write', () => {
  assert.equal(Q.buildBlock(), '');
  assert.equal(V.buildBlock(), '');
  assert.equal(Q.step({ id: 'weather-a', action: '不写' }).reason, 'disabled');
});
console.log('wave4 scene focus: ' + pass + ' / 失败 0');