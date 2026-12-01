'use strict';
// 失约之前捎话：信的送达裁决决定等人的一方知道什么；旁人看不到；痕迹只留在约定地点。
const assert = require('node:assert/strict');
require('./mock');
const W = require('./ui-gate-sync').fresh().WA;
W.store.init();
const A = W.appointment, P = W.letterPost, T = W.tracePost;
const at = n => W.store.transact(d => { d.evolution.round = n; return true; });
const row = id => A.view({ who: '纸商' }).appointments.find(x => x.id === id);
const knows = who => A.buildBlock(who);
const reset = () => W.store.transact(d => { d.actors = {}; d.chronicle = []; d.evolution.round = 0; return true; });

function scene(place, sendWord) {
  reset();
  const m = A.make({ who: '纸商', withWhom: '船工', place, from: 3, to: 4, requestKey: 'k:' + place });
  assert.ok(m.ok);
  at(1);
  const w = sendWord ? A.excuse({ id: m.id, from: '纸商', text: '家里有事，' + place + '去不成', delay: sendWord.delay }) : null;
  if (w) assert.ok(w.ok && w.letterId, JSON.stringify(w));
  return { id: m.id, letter: w && w.letterId, arrive: w && w.arriveRound };
}
function settleMissed(id) {
  at(6);
  const s = A.settle({ id, showUp: false });
  assert.equal(s.result, '失约');
}

// 1. 约期内送到：船工事先知道缘由
{
  const s = scene('东市', { delay: 1 });
  assert.equal(row(s.id).result, '未到', '捎话不结算约定');
  assert.ok(P.deliver({ id: s.letter, atRound: 2 }).ok);
  settleMissed(s.id);
  const b = knows('船工');
  assert.ok(b.includes('约期内就收到对方口信') && b.includes('东市去不成'), b);
  assert.ok(knows('纸商').includes('本人托人捎过话'));
  assert.equal(knows('过客').includes('落空的约'), false);
}
// 2. 约期后才送到：船工先空等
{
  const s = scene('南埠', { delay: 1 });
  settleMissed(s.id);
  assert.ok(P.deliver({ id: s.letter, atRound: 5 }).ok);
  const b = knows('船工');
  assert.ok(b.includes('先空等了一场') && b.includes('第 5 轮'), b);
}
// 3. 送达裁决登记在未来轮次：现在还不算知道
{
  const s = scene('西渡', { delay: 1 });
  settleMissed(s.id);
  assert.ok(P.deliver({ id: s.letter, atRound: 9 }).ok);
  assert.ok(knows('船工').includes('不知缘由'));
  at(9);
  assert.ok(knows('船工').includes('才收到对方口信'));
}
// 4. 遗失、被截：船工不知缘由；只有截信人知道
for (const verdict of ['lost', 'intercepted']) {
  const s = scene('北埠' + verdict, { delay: 1 });
  assert.ok(P.deliver({ id: s.letter, atRound: 2, verdict, by: '驿丞' }).ok);
  settleMissed(s.id);
  assert.ok(knows('船工').includes('不知缘由'));
  const spy = knows('驿丞');
  assert.equal(spy.includes('本人截下纸商给船工的口信'), verdict === 'intercepted');
  assert.equal(spy.includes('船工没收到'), verdict === 'intercepted');
  assert.equal(knows('过客').includes('落空的约'), false);
}
// 5. 没捎话：无故失约
{
  const s = scene('茶馆', null);
  settleMissed(s.id);
  assert.ok(knows('船工').includes('没有捎过话'));
}
// 6. 拒收与幂等
{
  const s = scene('码头', null);
  assert.equal(A.excuse({ id: s.id, from: '过客', text: '我替他说' }).reason, 'not-a-party');
  assert.equal(A.excuse({ id: s.id, from: '纸商', text: '' }).reason, 'missing-text');
  assert.equal(A.excuse({ id: 'ap_none', from: '纸商', text: 'x' }).reason, 'entry-missing');
  const a = A.excuse({ id: s.id, from: '纸商', text: '来不了' });
  const b = A.excuse({ id: s.id, from: '纸商', text: '真的来不了' });
  assert.ok(a.ok && b.ok && b.repeated && a.letterId === b.letterId);
  assert.equal(W.store.get().chronicle.filter(x => x.kind === 'letter').length, 1);
  settleMissed(s.id);
  assert.equal(A.excuse({ id: s.id, from: '纸商', text: '补一句' }).reason, 'already-settled');
}
// 7. 邮路满时捎话失败，不留关联记录，腾出位置后可重试
{
  const s = scene('桥头', null);
  P.setSettings({ maxOpen: 1 });
  const other = P.send({ from: '客', to: '商', content: '占位' });
  assert.equal(A.excuse({ id: s.id, from: '纸商', text: '来不了' }).reason, 'too-many-open');
  assert.ok(!W.store.get().chronicle.some(x => x.about === s.id));
  at(other.arriveRound);
  assert.ok(P.deliver({ id: other.id, verdict: 'lost' }).ok);
  assert.ok(A.excuse({ id: s.id, from: '纸商', text: '来不了' }).ok);
  P.setSettings({ maxOpen: 6 });
}
// 8. 痕迹：挂在约定地点，不带编号与缘由；别处察觉不到
{
  const s = scene('灯市', { delay: 1 });
  settleMissed(s.id);
  const here = T.find({ place: '灯市' }).items.map(x => x.what).join('\n');
  const away = T.find({ place: '远山' }).items.map(x => x.what).join('\n');
  assert.ok(here.includes('没等到约好的人'), here);
  assert.ok(!here.includes(s.id) && !here.includes('去不成') && !here.includes('纸商'));
  assert.ok(!away.includes('没等到约好的人'), away);
}
// 9. 注入：只给说话人本人；重逢后不再提
{
  const s = scene('鱼市', { delay: 1 });
  assert.ok(P.deliver({ id: s.letter, atRound: 2 }).ok);
  settleMissed(s.id);
  assert.ok(A.buildBlock('船工').includes('[落空的约（只限本人知道）]'));
  assert.ok(!A.buildBlock('过客').includes('落空的约'));
  assert.ok(!A.buildBlock().includes('落空的约'));
  W.store.transact(d => { d.actors['纸商'].appointments[0].reunion = { round: 7, place: '鱼市', line: '见面了' }; return true; });
  assert.ok(!A.buildBlock('船工').includes('落空的约'));
}
console.log('PASS missed meeting: on-time, late, future verdict, lost, intercepted, silent, refusals, capacity, trace, inject');