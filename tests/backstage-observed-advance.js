#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const { WA } = require('./ui-gate-sync.js').fresh();
const host = WA.mainWin.SillyTavern.getContext();
const oldChat = host.chatId;
const chatId = 'wa-auto-advance-test';
const state = () => WA.store.get();
const get = () => ({
  sect: WA.theologyCult.getSect('lantern')?.followersCount,
  splits: state().schismLogs.length,
  cash: state().factions.repairs?.treasury,
  clue: state().memory.foreshadows.find(x => x.id === 'bell')?.status,
  terminal: state().memory.foreshadows.find(x => x.id === 'sealed')?.status,
  receipt: state().meta.lastObservedAdvance
});
const preach = { kind: 'preach', id: 'lantern', public: true, audience: 20, quote: '青灯读书会在广场公开布道，20名听众到场。' };
const schism = { kind: 'schism', id: 'repairs', public: true, leader: '周师傅', name: '河巷独立组', force: 85,
  quote: '周师傅公开宣布脱离河巷修缮组并另立河巷独立组，登记离心力85。' };
const develop = { kind: 'develop', id: 'bell', cue: '铜铃', quote: '周师傅看见铜铃内侧新增了一个三角印记。' };
const good = [preach, schism, develop];
const reply = good.map(x => x.quote).join('\n');
const originalCall = WA.apiRouter.call;
const originalChannel = WA.apiRouter.getChannel;
let response, requests = [];
WA.apiRouter.getChannel = (name, ...args) => name === 'inference' ? { baseUrl: 'http://127.0.0.1', model: 'fixture' } : originalChannel(name, ...args);
WA.apiRouter.call = async (name, messages) => {
  if (name !== 'inference') return null;
  requests.push(messages.map(m => m.content).join('\n'));
  return await response;
};
const ctx = () => ({ settleRec: WA.settleGuard.begin().rec, replyDisplayText: null });
function push(text) { host.chat.push({is_user:true,mes:'我先等消息。'}, { is_user:false, mes:text, swipe_id:0 }); }
async function advance(rows, other) {
  response = { observed_advance: rows, ...other };
  return await WA.backstage.requestSimulate('after-reply', ctx());
}
(async function () {
  host.chatId = chatId;
  host.chat = [];
  WA.store.init();
  WA.clock.freeze(Date.parse('2008-09-01T08:00:00+08:00'));
  WA.backstage.setSettings({ autoSimulate: true, simulationMode: 'balanced' });
  WA.staleGuard.setSettings({ enabled: false }); // isolation must not depend on this switch
  WA.theologyCult.saveSettings({ enabled: true });
  WA.foreshadow.setSettings({ enabled: true });
  assert.ok(WA.theologyCult.registerSect('lantern', { name: '青灯读书会', followersCount: 100, orthodoxy: 80 }).ok);
  assert.ok(WA.foreshadow.track('bell', '铜铃的秘密').ok);
  assert.ok(WA.foreshadow.track('sealed', '已经兑现的线索').ok);
  assert.ok(WA.foreshadow.resolve('sealed', 'settled-event').ok);
  WA.store.transact(d => {
    d.people.p_worker = { name: '周师傅' };
    d.evolution.factions.push({ id: 'repairs', name: '河巷修缮组', scope: '河巷', status: '稳固', relation: '中立' });
    d.factions.repairs = { treasury: 1000 };
  });
  const unchanged = { sect:100, splits:0, cash:1000, clue:'waiting', terminal:'triggered', receipt:undefined };
  push('今天没有发生任何新事件。');
  assert.equal((await advance(good, { foreshadows: [{ id:'bell', status:'triggered' }, { id:'sealed', status:'waiting' }] })).ok, true);
  assert.deepEqual(get(), unchanged);
  push('听说' + preach.quote + '\n' + schism.quote.replace('85','40') + '\n' + develop.quote);
  assert.equal((await advance([preach, { ...schism, force: 85 }, { ...develop, id: 'sealed' }])).ok, true);
  assert.deepEqual(get(), unchanged, 'quotation clipping, fabricated force and terminal rewrite do not settle');
  push(reply);
  WA.theologyCult.saveSettings({ enabled: false });
  WA.foreshadow.setSettings({ enabled: false });
  assert.equal((await advance([preach, develop])).ok, true);
  assert.deepEqual(get(), unchanged, 'domain switches apply at consumption');
  WA.theologyCult.saveSettings({ enabled: true });
  WA.foreshadow.setSettings({ enabled: true });
  WA.backstage.setSettings({ autoSimulate: false });
  const calls = requests.length;
  assert.equal((await advance(good)).ok, false);
  assert.equal(requests.length, calls);
  WA.backstage.setSettings({ autoSimulate: true, simulationMode: 'balanced' });
  push(reply);
  const floor = host.chat.length - 1;
  assert.equal((await advance([preach, preach, schism, develop])).ok, true);
  assert.match(requests.at(-1), /"observed_advance"/);
  assert.match(requests.at(-1), /"id":"repairs","name":"河巷修缮组"/);
  const settled = { sect: 104, splits: 1, cash: 1000, clue: 'developing', terminal:'triggered', receipt:{ chatId, floor, swipe:0, writes:3 } };
  assert.deepEqual(get(), settled);
  const branch = state().schismLogs[0].splinterFactionId;
  assert.equal(state().schismLogs[0].rebelLeaderId, 'p_worker');
  assert.equal(state().factions.repairs.relations, undefined);
  assert.equal(Object.keys(state().factions[branch].relations).length, 0, 'separation does not establish war');
  assert.equal(state().evolution.factions.find(x => x.id === branch)?.name, schism.name);
  assert.ok(WA.factionGraph.buildGraph().nodes.some(x => x.name === schism.name));
  const injection = { injections: [] };
  await WA.workflow.list('before').find(x => x.id === 'evolution.inject').run(injection);
  assert.match(injection.injections[0].content, /河巷独立组:中立/);
  assert.equal((await advance(good)).ok, true);
  assert.deepEqual(get(), settled, 'same floor replay repeats neither domain effects nor receipt');
  WA.store.init();
  assert.deepEqual(get(), settled, 'new store epoch reads the saved domain state and receipt');
  assert.equal((await advance(good)).ok, true);
  assert.deepEqual(get(), settled, 'same floor after reload remains idempotent');
  push(reply);
  WA.floorSettle.beginRound('host-before');
  WA.store.transact(d => { d.worldFacts.push({ key:'journal-test', value:'yes' }); });
  const settledRec = ctx().settleRec;
  WA.settleGuard.commit(settledRec);
  WA.floorSettle.endRound(settledRec);
  let releaseBatch;
  const batchDone = new Promise(resolve => { releaseBatch = resolve; });
  response = { observed_advance: [preach] };
  const afterBatch = WA.backstage.requestSimulate('after-reply', { ...ctx(), replyBatchDone: batchDone });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(get(), settled, 'inference result cannot write before the floor batch closes');
  releaseBatch(false);
  assert.equal((await afterBatch).stale, true);
  assert.deepEqual(get(), settled);
  assert.equal((await WA.backstage.requestSimulate('after-reply', { ...ctx(), replyBatchDone: Promise.resolve(true) })).ok, true);
  const reroll = get();
  assert.equal(reroll.sect, 108);
  assert.equal(WA.floorSettle.rollback(settledRec.floor, { why:'swipe', replySig:settledRec.sig }).reason, 'world-conflict');
  assert.deepEqual(get(), reroll, 'committed background facts cannot be left behind by a partial rollback');

  push(reply);
  let finish;
  response = new Promise(resolve => { finish = resolve; });
  const prevCandidate = WA.backstage.requestSimulate('after-reply', ctx());
  Object.assign(host.chat.at(-1), { swipe_id:1, mes:'这一候选没有发生布道。' });
  finish({ observed_advance: good, worldFacts: [{ key:'old-swipe', value:'ignored' }] });
  assert.equal((await prevCandidate).stale, true);
  assert.equal(state().worldFacts.some(x => x.key === 'old-swipe'), false);
  assert.deepEqual(get(), reroll);

  push(reply);
  response = new Promise(resolve => { finish = resolve; });
  const pending = WA.backstage.requestSimulate('after-reply', ctx());
  host.chatId = 'wa-auto-advance-other';
  WA.store.init();
  finish({ observed_advance: good, worldFacts: [{ key:'late', value:'do not write' }] });
  assert.equal((await pending).stale, true);
  assert.equal(state().worldFacts.some(x => x.key === 'late'), false);
  assert.equal(get().receipt, undefined);
  host.chatId = chatId;
  WA.store.init();
  assert.deepEqual(get(), reroll, 'late response cannot mutate either archive');
  console.log('observed advance: contract, no-evidence, switch, domain changes, graph/prompt, reload/replay and stale isolation passed');
})().finally(() => {
  WA.apiRouter.call = originalCall;
  WA.apiRouter.getChannel = originalChannel;
  WA.clock.unfreeze();
  host.chatId = oldChat;
}).catch(e => { console.error(e); process.exitCode = 1; });