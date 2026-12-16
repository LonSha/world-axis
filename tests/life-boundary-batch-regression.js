'use strict';
// R363：给本锁一行真读数（族套件要拿它判「这条锁真的说话了」）。
//   断言一条没改：包一层只做计数，assert 的语义与抛错原样来自 node:assert。
const __assert = require('assert');
let __n = 0;
const __wrap = function (fn) { return function () { __n += 1; return fn.apply(__assert, arguments); }; };
const assert = __wrap(__assert);
['strictEqual', 'deepStrictEqual', 'notStrictEqual', 'deepEqual', 'notDeepStrictEqual', 'ok', 'equal', 'throws', 'doesNotThrow', 'match', 'includes'].forEach(function (k) {
  if (typeof __assert[k] === 'function') assert[k] = __wrap(__assert[k]);
});
require('./mock.js');
const W=require('./ui-gate-sync.js').fresh().WA;
W.store.init(); W.life.setSettings({enabled:true});
W.actionDesk.setSettings({enabled:true});
const O=W.offstageLife, R=W.routinePacing;
assert(O.markOffstage('甲',{genre:'modern',role:'worker',weariness:10,spareCoins:20}).ok);
let before=O.getOffstageCard('甲');
assert(O.progressOffstage({who:'甲',rounds:10,forceMisadventure:true,customMisadventure:'凭空事故'}).ok);
let c=O.getOffstageCard('甲');
assert.strictEqual(c.weariness,before.weariness); assert.strictEqual(c.spareCoins,20);
assert.strictEqual(c.misadventures.length,0); assert.strictEqual(c.doing,'');
c.place='偷改'; assert.notStrictEqual(O.getOffstageCard('甲').place,'偷改');
assert(!O.reunionSnap('甲').snap.reunionTone.includes('恍如隔世'));
assert(O.progressOffstage({who:'甲',confirmed:true,evidence:'正文明确描述',customMisadventure:'雨中滑倒',weariness:25}).ok);
assert.strictEqual(O.getOffstageCard('甲').weariness,25);
// v2.137.0 收口：`offstageLife.buildBlock` 已按「无消费不导出」撤出 ——
//   普通正文不再消费退场生活的私人事实（最后地点/活动/物品/候选生活）。
//   这里钉住「它确实不在了」，避免日后又被当作注入面复活。
assert.strictEqual(typeof O.buildBlock, 'undefined');
assert(R.setActorProfile('乙',{willingness:25}).ok);
const actors=R.listActors(); actors[0].willingness=100;
assert.strictEqual(R.listActors()[0].willingness,25);
const transact=W.store.transact;
const state=JSON.stringify(W.store.get());
W.store.transact=()=>({ok:false,reason:'test-denial'});
for(const call of [()=>R.setWillingness('乙',100),()=>R.advanceSlot(),()=>R.setDeviation('乙','候选'),()=>R.setWorldPreset('cn_high_school'),()=>R.setActorProfile('丙',{}),()=>O.progressOffstage({who:'甲'}),()=>O.markOffstage('丁',{})]) assert.strictEqual(call().ok,false);
W.store.transact=transact;
assert.strictEqual(JSON.stringify(W.store.get()),state);
const rollback=W.store.transact(()=>{R.setWillingness('乙',10,{absolute:true}); O.progressOffstage({who:'甲',rounds:2}); return false;});
assert.strictEqual(JSON.stringify(W.store.get()),state);
assert.strictEqual(W.life.addSchedule('学生',{activity:'早读',start:0,end:7,timeDomain:'clock'}).ok,true);
assert.strictEqual(W.life.addSchedule('学生',{activity:'冲突',start:6,end:8,timeDomain:'clock'}).ok,false);
assert.strictEqual(W.life.addSchedule('学生',{activity:'坏域',start:25,end:26,timeDomain:'clock'}).ok,false);
assert.strictEqual(W.life.addSchedule('学生',{activity:'绝对预约',start:1,end:5,timeDomain:'absolute'}).ok,true);
W.humanRealism.setExemption('神明',{preset:'divine',overrides:{nourishment:false}});
W.humanRealism.setNeeds('神明',{needs:{nourishment:20,energy:20}});
assert.strictEqual(W.humanRealism.getActor('神明').needs.nourishment,20);
assert.strictEqual(W.humanRealism.getActor('神明').needs.energy,85);
W.store.transact(function(d){d.offstageLife.characters['旧档']={name:'旧档',place:'旧址',doing:'旧活动',roundsAway:1,misadventures:['旧随机传闻'],reunionGossip:'旧随机传闻'};});
// 后台仍保留旧档记录（事实不丢），但正文面拿不到它 —— 这里先钉住「后台有」。
assert.strictEqual(W.store.get().offstageLife.characters['旧档'].reunionGossip, '旧随机传闻');
assert.strictEqual(O.reunionSnap('旧档').snap.currentPlace,'');
W.injectCollector.setSettings({enabled:true,maxItems:12});
R.setWorldPreset('general_freelance',{slot:'lunch_break'});
const injectedLife = W.injectCollector.buildBlock({people:['乙']});
// 真正消费方口径：后台退场生活（旧随机传闻）不得进入普通正文块。
assert(!String(injectedLife).includes('旧随机传闻'));
assert(W.injectCollector.diagnose().routine.candidates>0);
R.setActorProfile('神明',{preset:'general_freelance'});
W.store.transact(d=>{d.clock.iso='';});
R.advanceSlot({slot:'late_sleep'});
assert.notStrictEqual(R.evaluate('神明').pattern,'recovery_candidate');
R.advanceSlot({slot:'lunch_break'});
assert.strictEqual(R.evaluate('神明').pattern,'meal_candidate');
W.humanRealism.setExemption('神明',{overrides:{nourishment:true}});
assert.notStrictEqual(R.evaluate('神明').pattern,'meal_candidate');
const pure=JSON.stringify(W.store.get());
assert.strictEqual(W.humanRealism.isExempt('未登记','energy'),false);
assert.strictEqual(JSON.stringify(W.store.get()),pure);
console.log('life boundary batch regression: PASS');
console.log('LIFE-BOUNDARY-BATCH: pass (' + __n + ')');