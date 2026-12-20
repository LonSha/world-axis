'use strict';
// node tests/turn-delivery-p0.js — real non-UI factories, mock host, no external network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const out = x => process.stdout.write(x + String.fromCharCode(10));
console.log = console.info = console.warn = () => {};
require('./mock.js');
const host = global.SillyTavern.getContext();
const WA = global.WorldAxis;
const box = vm.createContext(global);
// Cold first frame: lazy modules must not mask missing dependencies.
const { eager } = require('../tools/production-load.js').production();
for (const f of eager) {
  if (!f.startsWith('ui/')) vm.runInContext(read(f), box, { filename: f });
}
global.fetch = async () => ({ok:false, status:401, text:async () => 'test-body-not-for-ui'});
WA.store.init();
host.eventTypes.MESSAGE_SWIPED = 'msg_swiped';
WA.interceptor.install();
const seed = () => WA.store.transact(d => { d.nextTurnInjection = {required:['P0_LOCK'], conditional:[], suppress:[], nearEvent:{title:'P0_STEP',desc:'outside'}}; });
const pending = () => WA.store.get().nextTurnInjection;
const send = async (retry = false) => {
  if (!retry) host.chat.push({is_user:true, mes:'turn ' + host.chat.length, swipe_id:0});
  global.__extPromptLog = [];
  await global.worldAxisGenerateInterceptor(host.chat, 8192, () => {}, 'normal');
  return global.__extPromptLog.map(r => r.text).join(' ');
};
const delivered = text => {
  for (const tag of ['P0_LOCK','P0_STEP']) assert.equal(text.split(tag).length - 1, 1, tag + ' must reach the host exactly once');
};
let failures = 0;
async function check(name, fn) {
  try { await fn(); out('PASS ' + name); }
  catch (e) { failures++; out('FAIL ' + name + ': ' + e.stack.slice(0,420)); }
}
// An unresolved promise alone does not keep Node alive. This suite exits explicitly below.
process.once('beforeExit', () => { out('FAIL suite stalled before completion'); process.exitCode = 1; });
(async () => {
  await check('chat and snapshot scoped receipts; explicit manual reset', async () => {
    seed();
    const snapshot = JSON.stringify(pending()), chat = WA.store.chatId();
    WA.backstage.clearInjection({chat: chat + '-other', snapshot, sentNear: true});
    WA.backstage.clearInjection({chat, snapshot: '{}', sentRules: true});
    assert.equal(JSON.stringify(pending()), snapshot);
    WA.backstage.clearInjection({chat, snapshot, sentNear: true});
    assert.equal(pending().nearEvent, undefined);
    assert.deepEqual(pending().required, ['P0_LOCK']);
    WA.backstage.clearInjection();
    assert.equal(pending(), null);
  });
  await check('real budget gates positioned items before slot routing', async () => {
    const previous = WA.backstage.getSettings().injectBudget;
    const render = budget => {
      WA.backstage.setSettings({injectBudget: budget});
      global.__extPromptLog = [];
      WA.render.applyInjections({injections: [
        {source: '连续性约束', position: 'after_last_user', depth: 0, content: 'P0_PIN'},
        {source: '章节', position: 'after_last_user', depth: 2, content: 'P0_EXTRA' + '章'.repeat(500)}
      ]});
      return global.__extPromptLog.map(r => r.text).join(' ');
    };
    try {
      const tight = render(20);
      assert.match(tight, /P0_PIN/);
      assert.doesNotMatch(tight, /P0_EXTRA/);
      assert.match(render(0), /P0_PIN[\s\S]*P0_EXTRA/);
    } finally { WA.backstage.setSettings({injectBudget: previous}); }
  });
  await check('model result preserves both fields through save and reload', async () => {
    const tx = WA.store.transact(d => { d.nextTurnInjection = null; WA.backstage.applyResult(d, {next_turn_injection:{required:['P0_LOCK']}, nearEvent:{title:'P0_STEP',desc:'outside'}}, {idx:0,swipe:0}); });
    assert.equal(tx.ok,true);
    WA.store.init();
    assert.equal(pending()?.nearEvent?.title, 'P0_STEP');
    delivered(await send()); assert.equal(pending(),null);
  });
  await check('coexistence, then same-turn dedup', async () => {
    seed(); delivered(await send()); assert.equal(pending(),null);
    assert.doesNotMatch(await send(true), /P0_LOCK|P0_STEP/);
  });
  for (const mode of ['missing','throw','refuse']) await check(mode + ' host: retain and retry without rerunning before', async () => {
    const original = host.setExtensionPrompt; seed();
    host.setExtensionPrompt = mode === 'missing' ? undefined : () => { if (mode === 'throw') throw Error('fixture'); return false; };
    try { await send(); } finally { host.setExtensionPrompt = original; }
    assert.equal(pending()?.required?.[0], 'P0_LOCK'); assert.equal(pending()?.nearEvent?.title, 'P0_STEP');
    const count = () => WA.workflow.stats(200).nodes.find(n => n.id === 'backstage.continuity').count;
    const before = count(); delivered(await send(true)); assert.equal(count(), before); assert.equal(pending(),null);
  });
  for (const blocked of ['连续性约束','近端事件']) await check('only acknowledge delivered fields: ' + blocked, async () => {
    seed();
    const apply = WA.injectBudget.apply;
    WA.injectBudget.apply = function (...args) { return apply.apply(this,args).filter(i => i.source !== blocked); };
    let text;
    try { text = await send(); } finally { WA.injectBudget.apply = apply; }
    const rules = blocked === '连续性约束';
    const held = rules ? 'P0_LOCK' : 'P0_STEP';
    const sent = rules ? 'P0_STEP' : 'P0_LOCK';
    assert.ok(text.includes(sent) && !text.includes(held));
    assert.equal(pending()?.required?.[0], rules ? held : undefined);
    assert.equal(pending()?.nearEvent?.title, rules ? undefined : held);
    const next = await send();
    assert.ok(next.includes(held) && !next.includes(sent)); assert.equal(pending(),null);
  });
  await check('do not erase a newer injection written during host call', async () => {
    seed(); const original = host.setExtensionPrompt;
    host.setExtensionPrompt = (...args) => {
      if (args[0] === 'WorldAxis' && args[1]) WA.store.transact(d => { d.nextTurnInjection = {required:['P0_NEW']}; });
      return original(...args);
    };
    try { delivered(await send()); } finally { host.setExtensionPrompt = original; }
    assert.equal(pending()?.required?.[0], 'P0_NEW');
  });
  for (const success of [true,false]) await check('nested batch persistence: ' + success, async () => {
    const save = WA.store.save; let receipt, calls = 0;
    const failuresBefore = WA.commit.stat().saveFailed;
    WA.store.save = function (...args) { calls++; return success && save.apply(this,args); };
    try {
      await WA.store.batch(async () => {
        await WA.store.batch(() => {
          const {chain} = WA.commit.begin('p0-test-' + success);
          receipt = WA.commit.commit(chain, d => { d.meta.p0Marker = String(success); });
        });
        assert.equal(calls,0); assert.equal(receipt.persisted,null); assert.equal(receipt.tx.persisted,null);
      });
      assert.equal(calls,1); assert.equal(await receipt.whenPersisted,success);
      assert.equal(WA.commit.stat().saveFailed, failuresBefore + Number(!success));
      assert.equal(WA.commit.stat().lastReason, success ? 'committed' : 'committed-unpersisted');
    } finally { WA.store.save = save; }
  });
  await check('401: one failure, no settlement, no response body in event', async () => {
    const events = [];
    for (const name of ['backstage:started','backstage:failed','backstage:settled']) WA.on(name, data => events.push({name,data}));
    WA.apiRouter.setChannel('default',{baseUrl:'https://fixture.invalid/v1',apiKey:'fixture',model:'fixture'});
    host.chat.push({is_user:false,mes:'reply',swipe_id:0,name:'tester'});
    await host.eventSource.emit('gen_ended');
    for (let i=0; i<100 && WA.backstage.isRunning(); i++) await new Promise(r => setTimeout(r,10));
    assert.equal(WA.backstage.simHealth().state,'failed');
    assert.deepEqual(events.map(e=>e.name),['backstage:started','backstage:failed']);
    assert.equal(events[0].data.id,events[1].data.id); assert.equal(events[1].data.status,401);
    assert.doesNotMatch(JSON.stringify(events), /test-body-not-for-ui/);
    await host.eventSource.emit('gen_ended'); assert.equal(events.length,2);
  });
  for (const mode of ['direct-failure','batch-failure','batch-success']) await check('settle only on save: ' + mode, async () => {
    const events = [];
    for (const name of ['backstage:started','backstage:failed','backstage:settled']) WA.on(name, data => events.push({name,data}));
    const save = WA.store.save, infer = WA.backstage._runInference;
    const success = mode === 'batch-success';
    const tick = WA.roundDrivers.tickAll;
    let ticks = 0;
    WA.roundDrivers.tickAll = function (...args) { ticks++; return tick.apply(this,args); };
    WA.backstage._runInference = async () => ({ next_turn_injection:{ required:['P0_SAVED'] } });
    if (!success) WA.store.save = () => false;
    try {
      let r;
      if (mode === 'direct-failure') r = await WA.backstage.forceSimulate();
      else {
        await WA.store.batch(async () => {
          r = await WA.backstage.forceSimulate();
          assert.equal(r.pendingSave,true);
          assert.equal(ticks,0,'round drivers ran before batch confirmation');
          assert.deepEqual(events.map(e=>e.name),['backstage:started']);
          assert.equal(WA.backstage.isRunning(),true);
        });
        r = await r.completion;
      }
      assert.equal(WA.backstage.isRunning(),false);
      assert.equal(r.ok,success);
      assert.equal(ticks,success ? 1 : 0);
      assert.deepEqual(events.map(e=>e.name),['backstage:started',success ? 'backstage:settled' : 'backstage:failed']);
      assert.equal(events[0].data.id,events[1].data.id);
      if (!success) assert.equal(events[1].data.reason,'store-save-failed');
      assert.equal(WA.backstage.simHealth().retryId,null);
    } finally { WA.store.save = save; WA.backstage._runInference = infer; WA.roundDrivers.tickAll = tick; }
  });
  await check('offline, manual retry, reload and deliver the locked-door consequence once', async () => {
    const original = global.fetch;
    const events = [];
    for (const name of ['backstage:failed','backstage:settled']) WA.on(name, () => events.push(name));
    assert.equal(WA.injectBudget.rankOf('连续性约束'), 1);
    const doors = () => WA.store.get().worldFacts.filter(f => f.key === '旅店后门');
    host.chat.push({is_user:true,mes:'我锁上旅店后门。',swipe_id:0},
      {is_user:false,mes:'门锁咔哒一声，门外传来脚步。',swipe_id:0,name:'tester'});
    try {
      global.fetch = async () => { throw new TypeError('fixture offline'); };
      assert.equal((await WA.backstage.forceSimulate()).ok,false);
      assert.deepEqual(events,['backstage:failed']); assert.equal(doors().length,0);
      const content = JSON.stringify({ worldFacts:[{key:'旅店后门',value:'已锁'}],
        next_turn_injection:{required:['P0_LOCK 后门仍然上锁']}, nearEvent:{title:'P0_STEP',desc:'门外有人走近'} });
      let calls = 0;
      global.fetch = async (_url, init) => {
        calls++;
        assert.ok(JSON.parse(init.body).messages.some(m => m.content.includes('旅店后门')));
        return { ok:true, json:async () => ({choices:[{message:{content},finish_reason:'stop'}]}) };
      };
      assert.equal((await WA.backstage.forceSimulate()).ok,true);
      assert.equal(calls,1); assert.deepEqual(events,['backstage:failed','backstage:settled']);
      WA.store.init();
      assert.deepEqual(doors().map(f=>f.value),['已锁']);
      delivered(await send()); assert.equal(pending(),null);
      assert.doesNotMatch(await send(true),/P0_LOCK|P0_STEP/);
      WA.store.init(); assert.equal(pending(),null); assert.equal(doors().length,1);
    } finally { global.fetch = original; }
  });
  // Simulate the host lifecycle, not just a different chatId at response time.
  const home = {chatId:host.chatId, chat:host.chat, chatMetadata:host.chatMetadata};
  const away = {chatId:'p0-away', chat:[{mes:'other chat', is_user:false, swipe_id:0}], chatMetadata:{}};
  async function switchTo(ctx) {
    Object.assign(host,ctx);
    await host.eventSource.emit(host.eventTypes.CHAT_CHANGED);
  }
  // Host settlement: observe calls, not just persisted rows (the orphan batch already rejects writes).
  const finishReply = () => host.eventSource.emit(host.eventTypes.GENERATION_ENDED);
  async function settlementProbe(fn) {
    const seen = [], undo = [];
    const watch = (obj,key,tag) => {
      const original = obj[key];
      obj[key] = function (...args) { seen.push(tag); return original.apply(this,args); };
      undo.push(() => { obj[key] = original; });
    };
    watch(WA.settleGuard,'commit','commit'); watch(WA.floorSettle,'endRound','ledger');
    watch(WA.storyWindow,'open','open');
    undo.push(WA.on('reply:world-updated',() => seen.push('updated')));
    // Only the fixture nodes run; no simulated provider request or unrelated engine work.
    const list = WA.workflow.list;
    WA.workflow.list = function (chain) {
      const nodes = list.call(this,chain);
      return chain === 'after' ? nodes.filter(n => n.id.startsWith('p0.after.')) : nodes;
    };
    try { await fn(seen); }
    finally {
      WA.workflow.list = list;
      for (const n of list.call(WA.workflow,'after')) if (n.id.startsWith('p0.after.')) WA.workflow.unregister(n.id);
      for (const restore of undo.reverse()) restore();
      if (host.chatId !== home.chatId) await switchTo(home);
    }
  }
  const addAfter = (id,order,run,extra) => WA.workflow.register({id:'p0.after.'+id,chain:'after',order,run,...extra});
  const reply = mes => { const m = {mes, swipe_id:0, is_user:false}; host.chat.push(m); return m; };
  // Same session, different reply: an earlier node already mutated the draft before the wait.
  for (const mode of ['edit','replace','append','silent-swipe','swipe','both','latest','critical','refused']) await check('in-flight reply ownership: ' + mode, () => settlementProbe(async seen => {
    const m = reply('first'); m.swipes = ['first','second','third'];
    const floor = host.chat.length - 1, stamp = 'p0After' + floor;
    let release, enter, tx;
    const gate = new Promise(resolve => { release = resolve; });
    const entered = new Promise(resolve => { enter = resolve; });
    addAfter('draft',1,async ctx => {
      const text = ctx.chat.at(-1).mes;
      const write = WA.store.transact(d => { (d.meta[stamp] ||= []).push(text); });
      if (text !== 'first') return;
      tx = write; enter(); await gate;
      if (mode === 'critical') throw Error('failed after draft');
    },{critical:true});
    addAfter('next',2,ctx => seen.push(ctx.chat.at(-1).mes));
    const commit = WA.settleGuard.commit;
    if (mode === 'refused') WA.settleGuard.commit = () => false;
    const notify = async n => {
      m.swipe_id = n; m.mes = m.swipes[n];
      await host.eventSource.emit(host.eventTypes.MESSAGE_SWIPED,floor);
    };
    const job = finishReply();
    try {
      await Promise.race([entered,job.then(() => { throw Error('missing after gate'); })]);
      if (mode === 'edit') m.mes = 'edited';
      if (mode === 'replace') host.chat[floor] = {...m};
      if (mode === 'append') reply('appended');
      if (mode === 'silent-swipe') { m.swipe_id = 1; m.mes = m.swipes[1]; }
      if (['swipe','both','latest'].includes(mode)) await notify(1);
      if (mode === 'both') await finishReply();
      if (mode === 'latest') await notify(2);
      assert.deepEqual(seen,[]);
    } finally { release(); await job; WA.settleGuard.commit = commit; await new Promise(r => setImmediate(r)); }
    const n = mode === 'latest' ? 2 : ['swipe','both'].includes(mode) ? 1 : 0;
    assert.deepEqual(seen,n ? [m.swipes[n],'commit','ledger','open','updated'] : mode === 'refused' ? ['first'] : []);
    assert.equal(await tx.whenPersisted,false);
    assert.deepEqual(WA.store.get().meta[stamp],n ? [m.swipes[n]] : undefined);
    WA.store.init();
    const meta = WA.store.get().meta;
    assert.deepEqual(meta[stamp],n ? [m.swipes[n]] : undefined);
    if (n) { assert.equal(meta.lastSettle.floor,floor); assert.equal(meta.lastSettle.swipe,n); }
    else assert.notEqual(meta.lastSettle?.floor,floor);
  }));
  for (const mode of ['empty','dirty','orphan']) await check('reply waits for an independent batch, then follows the latest swipe: ' + mode, () => settlementProbe(async seen => {
    let drain;
    addAfter('active',1,ctx => seen.push(ctx.chat.at(-1).mes));
    await WA.store.batch(async () => {
      if (mode === 'orphan') WA.store.init();
      if (mode === 'dirty') WA.store.transact(d => { d.meta.p0Independent = true; });
      drain = WA.store.batchStat().whenDrained;
      const m = reply('original'); await finishReply();
      m.swipes = ['original','selected']; m.swipe_id = 1; m.mes = 'selected';
      await host.eventSource.emit(host.eventTypes.MESSAGE_SWIPED,host.chat.length - 1);
      assert.deepEqual(seen,[]);
    });
    assert.equal(await drain,mode !== 'orphan');
    await new Promise(r => setImmediate(r));
    assert.deepEqual(seen,['selected','commit','ledger','open','updated']);
    if (mode === 'dirty') assert.equal(WA.store.get().meta.p0Independent,true);
  }));
  await check('cancelled reply leaves a prior failed save eligible for retry', () => settlementProbe(async seen => {
    const ls = global.localStorage, set = ls.setItem, key = 'worldaxis_state_' + WA.store.chatId();
    let previous;
    try {
      ls.setItem = function (k,v) { if (k === key) throw Error('failed previous write'); return set.call(this,k,v); };
      previous = WA.store.transact(d => { d.meta.p0PriorDraft = 1; });
    } finally { ls.setItem = set; }
    assert.equal(previous.persisted,false);
    const m = reply('before edit');
    addAfter('changed',1,() => { WA.store.transact(d => { d.meta.p0PriorDraft = 2; }); m.mes = 'after edit'; });
    await finishReply(); assert.deepEqual(seen,[]);
    assert.equal(previous.retrySave(),true);
    WA.store.init(); assert.equal(WA.store.get().meta.p0PriorDraft,1);
  }));
  await check('only the owner can veto a batch, even when its child exits last', async () => {
    let child, release, tx;
    const gate = new Promise(resolve => { release = resolve; });
    await WA.store.batch(() => {
      child = WA.store.batch(async () => {
        tx = WA.store.transact(d => { d.meta.p0LateChild = true; }); await gate;
      },{canFlush:() => true});
    },{canFlush:() => { throw Error('guard failure'); }});
    release(); await child;
    assert.equal(await tx.whenPersisted,false); assert.equal(WA.store.get().meta.p0LateChild,undefined);
    assert.equal(WA.store.batchStat().lastFlush.reason,'batch-cancelled');
  });
  await check('ledger write refusal cancels the world draft; retry binds the same reply', () => settlementProbe(async seen => {
    WA.floorSettle.beginRound('host-before');
    const floor = host.chat.length; reply('journal this');
    const transact = WA.store.transact;
    addAfter('clock',1,() => WA.store.transact(d => { d.clock.dayIndex = 41; d.meta.p0Journal = (d.meta.p0Journal || 0) + 1; }));
    try {
      WA.store.transact = function (fn,name,...rest) {
        return name === 'floorSettle:end' ? {ok:false} : transact.call(this,fn,name,...rest);
      };
      await finishReply();
    } finally { WA.store.transact = transact; }
    assert.deepEqual(seen,['commit','ledger']); assert.equal(WA.store.get().meta.p0Journal,undefined);
    seen.length = 0; await finishReply();
    assert.deepEqual(seen,['commit','ledger','open','updated']);
    WA.store.init(); assert.equal(WA.store.get().meta.p0Journal,1);
    assert.equal(WA.store.get().floorSettle.entries.filter(e => e.floor === floor).length,1);
  }));
  await check('before skips an unconfirmed reply draft, then retries the same floor', async () => {
    seed();
    await WA.store.batch(async () => {
      assert.equal(await send(),''); assert.ok(pending());
    },{canFlush:() => false});
    delivered(await send(true)); assert.equal(pending(),null);
  });
  await check('reload invalidates the same-chat floor baseline', async () => {
    WA.floorSettle.beginRound('host-before'); WA.store.init();
    assert.equal(WA.floorSettle.endRound().reason,'changed-context');
  });
  // Real plugin dispatch runs after the initial batch decision, before the storage write.
  for (const mode of ['edit','reload','switch','switch-init','reenter','allow']) await check('reply beforeSave: ' + mode, () => settlementProbe(async seen => {
    const key = 'p0Hook' + mode, floor = host.chat.length;
    const m = reply('candidate ' + mode);
    WA.floorSettle.beginRound('host-before');
    let tx, calls = 0, nested;
    addAfter('hook',1,() => { tx = WA.store.transact(d => { d.meta[key] = m.mes; }); });
    const plugin = WA.plugin.register({name:'p0hook', hooks:{beforeSave() {
      if (++calls !== 1) return;
      if (mode === 'switch' || mode === 'switch-init') Object.assign(host,away);
      if (mode === 'reload' || mode === 'switch-init') WA.store.init();
      if (mode === 'reenter') nested = WA.store.save();
      if (mode === 'edit' || mode === 'reenter') m.mes = 'edited ' + mode;
    }}});
    assert.ok(plugin.ok);
    try { await finishReply(); } finally { WA.plugin.unregister(plugin.name); }
    const ok = mode === 'allow';
    assert.ok(calls > 0);
    assert.equal(WA.store.load(away.chatId)?.meta[key],undefined,'cross-chat disk');
    assert.equal(WA.store.load(home.chatId)?.meta[key],ok ? m.mes : undefined,'original disk');
    assert.equal(WA.store.get().meta[key],ok ? m.mes : undefined,'live cache');
    assert.equal(await tx.whenPersisted,ok);
    assert.equal(seen.filter(s => s === 'updated').length,Number(ok));
    if (mode === 'reenter') assert.equal(nested,false);
    if (mode === 'edit') {
      await finishReply(); await finishReply(); WA.store.init();
      assert.equal(WA.store.get().meta[key],m.mes);
      assert.equal(WA.store.get().floorSettle.entries.filter(e => e.floor === floor).length,1);
      assert.equal(seen.filter(s => s === 'updated').length,1);
    }
  }));
  await check('explicit save cannot publish a guarded draft ahead of its owner', async () => {
    let direct, tx;
    await WA.store.batch(() => {
      tx = WA.store.transact(d => { d.meta.p0EarlySave = true; });
      direct = WA.store.save();
    },{canFlush:() => false});
    assert.equal(await tx.whenPersisted,false);
    assert.equal(direct,false);
    assert.equal(WA.store.saveStat().face,'failed');
    assert.equal(WA.store.saveStat().reason,'batch-cancelled');
    WA.store.init(); assert.equal(WA.store.get().meta.p0EarlySave,undefined);
  });
  await check('a swipe notified inside beforeSave waits for rollback, then settles only its own draft', () => settlementProbe(async seen => {
    WA.floorSettle.beginRound('host-before');
    const m = reply('old'), floor = host.chat.length - 1;
    m.swipes = ['old','latest'];
    const writes = [];
    addAfter('swipe',1,() => writes.push(WA.store.transact(d => { (d.meta.p0HookSwipe ||= []).push(m.mes); })));
    let notification, during;
    const plugin = WA.plugin.register({name:'p0swipe', hooks:{beforeSave() {
      if (m.swipe_id) return;
      during = WA.store.batchStat();
      m.swipe_id = 1; m.mes = m.swipes[1];
      notification = host.eventSource.emit(host.eventTypes.MESSAGE_SWIPED,floor);
    }}});
    assert.ok(plugin.ok);
    try { await finishReply(); await notification; await new Promise(r => setImmediate(r)); }
    finally { WA.plugin.unregister(plugin.name); }
    WA.store.init();
    assert.deepEqual(WA.store.get().meta.p0HookSwipe,['latest']);
    assert.deepEqual(await Promise.all(writes.map(t => t.whenPersisted)),[false,true]);
    assert.equal(during.guarded,true); assert.equal(during.whenDrained,writes[0].whenPersisted);
    assert.equal(WA.store.get().meta.lastSettle.swipe,1);
    assert.equal(seen.filter(s => s === 'updated').length,1);
  }));
  await check('old beforeSave cannot erase a failed draft from another session or its retry', () => settlementProbe(async seen => {
    const ls = global.localStorage, set = ls.setItem;
    let prior, next;
    reply('old session');
    addAfter('old',1,() => { prior = WA.store.transact(d => { d.meta.p0HookOld = true; }); });
    const plugin = WA.plugin.register({name:'p0draft', hooks:{beforeSave() {
      if (host.chatId !== home.chatId) return;
      Object.assign(host,away); WA.store.init();
      try {
        ls.setItem = function (k,v) { if (k === 'worldaxis_state_' + away.chatId) throw Error('new draft failed'); return set.call(this,k,v); };
        next = WA.store.transact(d => { d.meta.p0HookNew = 42; });
      } finally { ls.setItem = set; }
    }}});
    assert.ok(plugin.ok);
    try { await finishReply(); } finally { WA.plugin.unregister(plugin.name); }
    assert.equal(await prior.whenPersisted,false); assert.equal(next.persisted,false);
    assert.equal(next.retrySave(),true); WA.store.init();
    assert.equal(WA.store.get().meta.p0HookNew,42); assert.equal(WA.store.get().meta.p0HookOld,undefined);
    assert.ok(!seen.includes('updated'));
  }));
  await check('failed reply flush never publishes a world update; retry persists once', () => settlementProbe(async seen => {
    const count = WA.settleGuard.stat().settles, journals = WA.floorSettle.stat().journaled;
    WA.floorSettle.beginRound('host-before');
    const save = WA.store.save, m = reply('save this');
    const floor = host.chat.indexOf(m);
    addAfter('write',1,() => WA.store.transact(d => { d.meta.p0Flush = (d.meta.p0Flush || 0) + 1; d.clock.dayIndex = 77; }));
    try { WA.store.save = () => false; await finishReply(); } finally { WA.store.save = save; }
    assert.ok(!seen.includes('updated')); assert.notEqual(WA.store.get().meta.lastSettle?.floor,floor);
    seen.length = 0; await finishReply(); await finishReply();
    assert.deepEqual(seen,['commit','ledger','open','updated']);
    WA.store.init(); assert.equal(WA.store.get().meta.p0Flush,1);
    const meta = WA.store.get().meta, entries = WA.store.get().floorSettle.entries.filter(e => e.floor === floor);
    assert.equal(entries.length,1); assert.equal(entries[0].replySig,meta.lastSettle.sig);
    assert.ok(entries[0].keys.clock); assert.equal(WA.settleGuard.stat().settles,count+1);
    assert.equal(WA.floorSettle.stat().journaled,journals+1);
  }));
  await check('a rejected replacement preserves the prior live candidate until retry', () => settlementProbe(async seen => {
    WA.floorSettle.beginRound('host-before');
    const m = reply('live'), floor = host.chat.length - 1;
    m.swipes = ['live','new'];
    addAfter('change',1,() => WA.store.transact(d => { d.clock.dayIndex = m.swipe_id ? 19 : 18; }));
    await finishReply();
    const prior = WA.store.get().meta.lastSettle.sig;
    seen.length = 0; m.swipe_id = 1; m.mes = m.swipes[1];
    addAfter('failed',2,() => { throw Error('failed new candidate'); },{critical:true});
    const swipe = () => host.eventSource.emit(host.eventTypes.MESSAGE_SWIPED,floor);
    await swipe(); assert.deepEqual(seen,[]);
    WA.store.init();
    assert.equal(WA.store.get().clock.dayIndex,18); assert.equal(WA.store.get().meta.lastSettle.sig,prior);
    const current = () => WA.store.get().floorSettle.entries.filter(e => e.state === 'live' && e.floor === floor).map(e => e.replySig);
    assert.deepEqual(current(),[prior]);
    WA.workflow.unregister('p0.after.failed'); await swipe(); await swipe();
    assert.deepEqual(seen,['commit','ledger','open','updated']);
    WA.store.init(); assert.equal(WA.store.get().clock.dayIndex,19);
    assert.equal(WA.store.get().meta.lastSettle.swipe,1); assert.deepEqual(current(),[WA.store.get().meta.lastSettle.sig]);
  }));
  for (const mode of ['switch','return','reload','critical','edit']) await check('after wait isolates old settlement: ' + mode, () => settlementProbe(async seen => {
    let enter, release;
    const entered = new Promise(resolve => { enter = resolve; });
    const gate = new Promise(resolve => { release = resolve; });
    const raw = 'P0 visible<think>test-only</think>';
    const m = reply(raw);
    await host.eventSource.emit(host.eventTypes.MESSAGE_RECEIVED);
    const clean = m.mes; assert.notEqual(clean,raw);
    addAfter('pre',1,() => {},{rollback:() => seen.push('rollback')});
    addAfter('wait',2,async ctx => {
      enter(ctx.chat.at(-1).mes); await gate;
      if (mode === 'critical') throw Error('late fixture failure');
    },{critical:true});
    addAfter('tail',3,() => seen.push('tail'));
    const job = finishReply();
    try {
      assert.equal(await Promise.race([entered,job.then(() => { throw Error('missing after gate'); })]),raw);
      if (mode === 'reload' || mode === 'edit') WA.store.init();
      else { await switchTo(away); if (mode === 'return') await switchTo(home); }
      if (mode === 'edit') m.mes = 'new edit';
      release(); await job;
      assert.equal(m.mes,mode === 'edit' ? 'new edit' : clean);
      assert.deepEqual(seen,[]);
    } finally { release(); await job; }
  }));
  await check('new reply during orphan batch waits for drain and settles exactly once', () => settlementProbe(async seen => {
    const other = {chatId:'p0-after-fresh',chat:[],chatMetadata:{}};
    addAfter('fresh',1,() => seen.push('node'));
    let during;
    await WA.store.batch(async () => {
      await switchTo(other); reply('new reply');
      assert.equal(WA.store.batchStat().orphaned,true);
      await finishReply(); await finishReply();
      during = seen.slice();
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(during,[]);
    assert.deepEqual(seen,['node','commit','ledger','open','updated']);
    WA.store.init(); assert.equal(WA.store.get().meta.lastSettle.chatId,other.chatId);
    await finishReply(); assert.equal(seen.length,5);
  }));
  for (const mode of ['switch','reload','swipe','edit','replace','append']) await check('deferred reply expires: ' + mode, () => settlementProbe(async seen => {
    addAfter('expired',1,() => seen.push('node'));
    await WA.store.batch(async () => {
      WA.store.init(); const m = reply('old pending'); await finishReply();
      if (mode === 'switch') await switchTo(away);
      if (mode === 'reload') WA.store.init();
      if (mode === 'swipe') m.swipe_id++;
      if (mode === 'edit') m.mes = 'new text';
      if (mode === 'replace') host.chat[host.chat.length-1] = {...m};
      if (mode === 'append') reply('later');
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(seen,[]);
  }));

    await check('a duplicate while resumed settlement awaits a node cannot start it twice', () => settlementProbe(async seen => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    addAfter('slow',1,async () => { seen.push('node'); await gate; });
    let duplicate;
    try {
      await WA.store.batch(async () => {
        WA.store.init(); reply('finish once'); await finishReply();
      });
      await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual(seen,['node']);
      duplicate = finishReply();
    } finally { release(); await duplicate; await new Promise(resolve => setImmediate(resolve)); }
    assert.deepEqual(seen,['node','commit','ledger','open','updated']);
  }));
  await check('nested stale batch shares its completion with the delayed reply; latest candidate wins', () => settlementProbe(async seen => {
    addAfter('latest',1,ctx => seen.push(ctx.chat.at(-1).mes));
    let tx;
    await WA.store.batch(async () => {
      tx = WA.store.transact(d => { d.meta.p0OldBatch = true; });
      await WA.store.batch(async () => {
        WA.store.init(); const m = reply('candidate one'); await finishReply();
        m.swipe_id++; m.mes = 'candidate two'; await finishReply();
        const stat = WA.store.batchStat();
        assert.equal(stat.whenDrained,tx.whenPersisted);
        assert.equal(Object.keys(stat).includes('whenDrained'),false);
      });
      assert.deepEqual(seen,[]);
    });
    assert.equal(await tx.whenPersisted,false);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(seen,['candidate two','commit','ledger','open','updated']);
    assert.equal(WA.store.get().meta.lastSettle.swipe,1);
    assert.equal(WA.store.get().meta.p0OldBatch,undefined);
  }));
  await check('after does not resurrect the raw version of an edited reply', () => settlementProbe(async seen => {
    const m = reply('visible<think>fixture</think>');
    await host.eventSource.emit(host.eventTypes.MESSAGE_RECEIVED);
    assert.doesNotMatch(m.mes,/<think>/);
    m.mes = 'edited';
    addAfter('edit',1,ctx => seen.push(ctx.chat.at(-1).mes));
    await finishReply(); assert.equal(seen[0],'edited'); assert.equal(m.mes,'edited');
  }));
  for (const stale of [true,false]) await check('message callbacks, reload before dispatch: ' + stale, async () => {
    const schedule = global.setTimeout, mount = WA.choiceBoard.mount, publish = WA.periodicals.checkAndPublish;
    const seen = [], timers = [];
    try {
      global.setTimeout = (fn,ms,...rest) => ms === 60 ? timers.push(fn) : schedule(fn,ms,...rest);
      WA.choiceBoard.mount = () => { seen.push('mount'); return {ok:true}; };
      WA.periodicals.checkAndPublish = () => seen.push('publish');
      reply('received'); const job = host.eventSource.emit(host.eventTypes.MESSAGE_RECEIVED);
      if (stale) WA.store.init();
      await job; assert.equal(timers.length,1); timers[0]();
      assert.deepEqual(seen,stale ? [] : ['publish','mount']);
    } finally { global.setTimeout = schedule; WA.choiceBoard.mount = mount; WA.periodicals.checkAndPublish = publish; }
  });

  for (const step of ['commit','ledger','current','settle','open']) await check('reload during after finalization: ' + step, () => settlementProbe(async seen => {
    reply('guard the next boundary');
    const undo = [];
    function wrap(obj,key,tag,result) {
      const original = obj[key];
      obj[key] = function (...args) {
        const value = tag === 'current' || tag === 'settle' ? (seen.push(tag),result) : original.apply(this,args);
        if (tag === step) WA.store.init();
        return value;
      };
      undo.push(() => { obj[key] = original; });
    }
    wrap(WA.settleGuard,'commit','commit'); wrap(WA.floorSettle,'endRound','ledger');
    wrap(WA.storyWindow,'current','current',{id:'fixture',status:'pending'});
    wrap(WA.storyWindow,'settle','settle'); wrap(WA.storyWindow,'open','open');
    try {
      await finishReply();
      const order = ['commit','ledger','current','settle','open'];
      assert.deepEqual(seen,order.slice(0,order.indexOf(step)+1));
    } finally { for (const restore of undo.reverse()) restore(); }
  }));
  await check('failed current after releases its in-flight slot for a retry', () => settlementProbe(async seen => {
    reply('retry this reply');
    addAfter('bad',1,() => { throw Error('test failure'); },{critical:true});
    await finishReply(); assert.deepEqual(seen,[]);
    WA.workflow.unregister('p0.after.bad');
    await finishReply(); await finishReply();
    assert.deepEqual(seen,['commit','ledger','open','updated']);
  }));

  // A writes its prompt only after an async node resolves. Switching worlds must stop
  // both the rest of the workflow and the interceptor's separate rendering step.
  for (const mode of ['switch','return','reload','critical']) await check('before wait isolates old delivery: ' + mode, async () => {
    seed();
    let enter, release, tail = 0, rollback = 0;
    const entered = new Promise(resolve => { enter = resolve; });
    const gate = new Promise(resolve => { release = resolve; });
    const add = (id,order,run,extra) => WA.workflow.register({id,chain:'before',order,run,...extra});
    add('p0.pre',8.1,() => {},{rollback:() => { rollback++; }});
    add('p0.wait',8.2,async ctx => {
      ctx.injections.push({source:'连续性约束',content:'P0_ONLY_A'});
      enter(); await gate;
      if (mode === 'critical') throw Error('old fixture failure');
    },{critical:true});
    add('p0.tail',8.3,() => { tail++; });
    const job = send();
    try {
      await Promise.race([entered,job.then(() => { throw Error('missing before gate'); })]);
      if (mode === 'reload') WA.store.init();
      else {
        await switchTo(away);
        if (mode === 'return') await switchTo(home);
      }
      const before = JSON.stringify(pending());
      global.__extPromptLog = [];
      release(); await job;
      assert.deepEqual({writes:global.__extPromptLog.filter(r=>r.text).length,tail,rollback},{writes:0,tail:0,rollback:0});
      assert.equal(JSON.stringify(pending()),before);
    } finally {
      release(); await job;
      for (const id of ['p0.pre','p0.wait','p0.tail']) WA.workflow.unregister(id);
      if (host.chatId !== home.chatId) await switchTo(home);
    }
    delivered(await send(true)); assert.equal(pending(),null);
  });
  await check('host rejection cache cannot replay a previous epoch with identical pending data', async () => {
    seed(); const original = host.setExtensionPrompt;
    WA.workflow.register({id:'p0.marker',chain:'before',order:8.1,run(ctx) {
      ctx.injections.push({source:'连续性约束',content:'P0_OLD_SLOT'});
    }});
    try {
      host.setExtensionPrompt = () => false;
      await send();
    } finally { host.setExtensionPrompt = original; WA.workflow.unregister('p0.marker'); }
    const count = () => WA.workflow.stats(200).nodes.find(n => n.id === 'backstage.continuity').count;
    const before = count();
    WA.store.init();
    assert.doesNotMatch(await send(true),/P0_OLD_SLOT/);
    assert.equal(count(),before); assert.ok(pending());
    delivered(await send());
    assert.equal(pending(),null);
  });
  for (const point of ['slot','main']) await check('reload from inside host setter: ' + point, async () => {
    seed(); const original = host.setExtensionPrompt;
    try { host.setExtensionPrompt = () => false; await send(); }
    finally { host.setExtensionPrompt = original; }
    const before = JSON.stringify(pending());
    let changed = false, writesAfter = 0;
    host.setExtensionPrompt = (key,text,...rest) => {
      if (changed && text) writesAfter++;
      const result = original(key,text,...rest);
      if (!changed && text && (point === 'main' ? key === 'WorldAxis' : key !== 'WorldAxis')) {
        changed = true; WA.store.init();
      }
      return result;
    };
    try { await send(true); } finally { host.setExtensionPrompt = original; }
    assert.ok(changed); assert.equal(writesAfter,0);
    assert.equal(JSON.stringify(pending()),before);
    delivered(await send()); assert.equal(pending(),null);
  });
  await check('uninject stops clearing slots when the host reloads the store', async () => {
    WA.store.transact(d => { d.lastInjection = { injected:true, slots:{landed:['one','two']} }; });
    const original = host.setExtensionPrompt;
    const keys = [];
    host.setExtensionPrompt = key => {
      keys.push(key);
      if (keys.length === 1) WA.store.init();
    };
    let result;
    try { result = WA.render.uninject('interceptor'); }
    finally { host.setExtensionPrompt = original; }
    assert.deepEqual(keys,['one']); assert.equal(result.ok,false); assert.equal(result.reason,'stale');
    assert.equal(WA.store.get().lastInjection.injected,true);
  });
  await check('new chat can retry same floor after an orphaned before batch drains', async () => {
    await switchTo(away); seed(); await switchTo(home);
    let during;
    try {
      await WA.store.batch(async () => {
        await switchTo(away);
        assert.equal(WA.store.batchStat().orphaned,true);
        during = await send();
      });
      assert.equal(during,''); assert.ok(pending());
      delivered(await send(true)); assert.equal(pending(),null);
    } finally { await switchTo(home); }
  });
  await check('a current critical failure still rolls back in reverse order', async () => {
    const rolled = [], chain = 'p0-guard';
    for (const id of ['p0.first','p0.second','p0.stop']) WA.workflow.register({id,chain,order: id === 'p0.stop' ? 2 : 1,
      run() { if (id === 'p0.stop') throw Error('current fixture'); }, critical:true, rollback() { rolled.push(id); }});
    try {
      await assert.rejects(WA.workflow.run(chain,{},() => true),/current fixture/);
      assert.deepEqual(rolled,['p0.second','p0.first']);
    } finally { for (const id of ['p0.first','p0.second','p0.stop']) WA.workflow.unregister(id); }
  });
  for (const mode of ['switch','return','abort']) await check('worldbook wait: ' + mode + ' must not dispatch', async () => {
    const build = WA.worldbook.buildPromptSection, call = WA.apiRouter.call;
    let resume, requests = 0;
    WA.worldbook.buildPromptSection = () => new Promise(resolve => { resume = resolve; });
    WA.apiRouter.call = async () => { requests++; return {}; };
    try {
      const job = WA.backstage.forceSimulate();
      assert.equal(typeof resume,'function');
      if (mode === 'abort') WA.backstage.abort();
      else {
        await switchTo(away);
        if (mode === 'return') await switchTo(home);
      }
      resume('old worldbook');
      const result = await job;
      assert.equal(requests,0);
      assert.equal(result.reason, mode === 'abort' ? 'aborted' : 'stale');
      assert.equal(WA.backstage.isRunning(),false);
    } finally {
      WA.worldbook.buildPromptSection = build; WA.apiRouter.call = call;
      if (host.chatId !== home.chatId) await switchTo(home);
    }
  });
  await check('A → B → A: reject old response and queued manual request, then allow fresh work', async () => {
    const infer = WA.backstage._runInference;
    let resume, calls = 0;
    const events = [];
    const unsubscribe = ['backstage:started','backstage:failed','backstage:settled'].map(name => WA.on(name, data => events.push({name,data})));
    WA.backstage._runInference = async () => ++calls === 1 ? new Promise(resolve => { resume = resolve; }) : {};
    try {
      const job = WA.backstage.forceSimulate();
      const queued = WA.backstage.forceSimulate();
      assert.equal(queued.queued,true);
      await switchTo(away); await switchTo(home);
      const before = JSON.stringify(pending());
      resume({worldFacts:[{key:'P0_OLD',value:'stale'}],next_turn_injection:{required:['P0_OLD']}});
      const [old,waiting] = await Promise.all([job,queued.completion]);
      assert.equal(WA.store.get().worldFacts.some(f=>f.key==='P0_OLD'),false);
      assert.equal(JSON.stringify(pending()),before);
      assert.equal(old.reason,'stale'); assert.equal(waiting.reason,'chat-changed');
      assert.equal(calls,1); assert.equal(WA.backstage.isRunning(),false);
      assert.deepEqual(events.map(e=>e.name),['backstage:started','backstage:failed']);
      assert.equal(events[0].data.id,events[1].data.id);
      assert.equal((await WA.backstage.forceSimulate()).ok,true);
      assert.equal(calls,2); assert.equal(events.at(-1).name,'backstage:settled');
    } finally {
      unsubscribe.forEach(off => off());
      WA.backstage._runInference = infer;
      if (host.chatId !== home.chatId) await switchTo(home);
    }
  });
  await check('late error from A does not report an HTTP failure in B or cancel the queued work in B', async () => {
    const infer = WA.backstage._runInference;
    let rejectOld;
    const calls = [], errors = [], failed = [];
    const log = WA.log;
    const off = WA.on('backstage:failed', data => failed.push([data.chat, data.reason, data.status]));
    WA.log = (level, message, ...args) => {
      if (level === 'error' && String(message).includes('世界推演失败')) errors.push(message);
      return log.call(WA,level,message,...args);
    };
    WA.backstage._runInference = async () => {
      calls.push(host.chatId);
      if (calls.length === 1) return new Promise((_, reject) => { rejectOld = reject; });
      return {};
    };
    try {
      const job = WA.backstage.forceSimulate();
      await switchTo(away);
      const queued = WA.backstage.forceSimulate();
      assert.equal(queued.queued,true);
      rejectOld(Object.assign(new Error('old request'), {status:401}));
      const [old,fresh] = await Promise.all([job,queued.completion]);
      assert.equal(old.reason,'stale'); assert.equal(fresh.ok,true);
      assert.deepEqual(calls,[home.chatId,away.chatId]);
      assert.deepEqual(failed,[[home.chatId,'stale',null]]);
      assert.deepEqual(errors,[]);
      assert.equal(WA.backstage.isRunning(),false);
    } finally {
      off(); WA.log = log;
      WA.backstage._runInference = infer;
      if (host.chatId !== home.chatId) await switchTo(home);
    }
  });
  await check('reload during batch: no receipt or pending injection for the reloaded chat', async () => {
    const infer = WA.backstage._runInference;
    WA.backstage._runInference = async () => ({next_turn_injection:{required:['P0_EXPIRED']}});
    const before = JSON.stringify(pending());
    const settled = WA.backstage.simHealth().okCount;
    try {
      let result;
      await WA.store.batch(async () => {
        result = await WA.backstage.forceSimulate();
        assert.equal(result.pendingSave,true);
        WA.store.init();
      });
      const final = await result.completion;
      assert.equal(final.reason,'stale');
      assert.equal(WA.backstage.simHealth().okCount,settled);
      assert.equal(WA.backstage.isRunning(),false);
      assert.equal(JSON.stringify(pending()),before);
    } finally { WA.backstage._runInference = infer; }
  });
  await check('readback mismatch keeps only the live draft eligible for retry', async () => {
    const key = 'worldaxis_state_' + WA.store.chatId(), ls = global.localStorage, get = ls.getItem;
    let tx;
    try {
      ls.getItem = k => {
        const raw = get.call(ls,k);
        return k === key && raw?.includes('P0_VERIFY') ? raw.slice(0,-1) : raw;
      };
      tx = WA.store.transact(d => { d.meta.p0Marker = 'P0_VERIFY'; });
      assert.equal(tx.persisted,false); assert.equal(WA.store.saveStat().face,'unconfirmed');
      assert.equal(typeof tx.retrySave,'function');
      assert.equal(Object.keys(tx).includes('retrySave'),false);
    } finally { ls.getItem = get; }
    WA.store.transact(() => { assert.equal(tx.retrySave(),false); return false; });
    assert.equal(tx.retrySave(),true);
    const rev = WA.store.committedRev();
    assert.equal(tx.retrySave(),true); assert.equal(WA.store.committedRev(),rev);
    WA.store.init(); assert.equal(WA.store.get().meta.p0Marker,'P0_VERIFY');
    assert.equal(tx.retrySave(),false);
  });
  // Inject at localStorage, not store.save: throwing away the draft is NOT the same failure.
  async function withSaveFault(run) {
    const message = host.chat.at(-1), originalText = message.mes;
    message.mes = 'A' + 'same suffix '.repeat(4);
    const b = WA.backstage, ls = global.localStorage, set = ls.setItem;
    const infer = b._runInference, apply = b.applyResult, mark = WA.readingBookmark.mark, tick = WA.roundDrivers.tickAll;
    const key = 'worldaxis_state_' + WA.store.chatId();
    const t = { calls:0, applies:0, ticks:0, marks:0, writes:0, blocked:true, events:[], disk:() => JSON.parse(ls.getItem(key)) };
    const off = ['started','failed','settled'].map(name => WA.on('backstage:' + name, data => t.events.push([name,data.id])));
    b._runInference = async () => {
      t.calls++;
      return {worldFacts:[{key:'P0_GATE',value:'locked'}], next_turn_injection:{required:['P0_LOCK']}, nearEvent:{title:'P0_STEP',desc:'outside'}};
    };
    b.applyResult = function (...args) { t.applies++; return apply.apply(this,args); };
    WA.roundDrivers.tickAll = function (...args) { t.ticks++; return tick.apply(this,args); };
    WA.readingBookmark.mark = function (...args) { t.marks++; return mark.apply(this,args); };
    ls.setItem = function (k,v) {
      if (k === key && v.includes('P0_GATE')) {
        t.writes++;
        if (t.blocked) throw new Error('fixture write refused');
      }
      return set.call(this,k,v);
    };
    try {
      const task = b.forceSimulate(), queued = b.forceSimulate();
      assert.equal(queued.queued,true);
      const failed = await task, id = failed.retryId;
      assert.equal(failed.reason,'store-save-failed'); assert.ok(id);
      assert.equal((await queued.completion).retryId,id);
      assert.equal(b.simHealth().retryId,id); assert.match(b.simHealthLine(),/重试保存推演/);
      assert.deepEqual(t.events,[['started',id],['failed',id]]);
      assert.deepEqual([t.calls,t.applies,t.ticks,t.marks,t.writes],[1,1,0,0,1]);
      assert.equal(t.disk().worldFacts.some(f => f.key === 'P0_GATE'),false);
      assert.equal(WA.store.get().worldFacts.filter(f => f.key === 'P0_GATE').length,1);
      await run(b,t,id);
    } finally {
      message.mes = originalText;
      off.forEach(fn => fn()); ls.setItem = set; b._runInference = infer; b.applyResult = apply;
      WA.readingBookmark.mark = mark; WA.roundDrivers.tickAll = tick;
      if (host.chatId !== home.chatId) await switchTo(home);
      WA.store.init();
    }
  }
  for (const mode of ['reload','switch','swipe','edit','replacement']) await check('save retry expires: ' + mode, () => withSaveFault(async (b,t,id) => {
    const msg = host.chat.at(-1), original = {...msg};
    try {
      if (mode === 'reload') WA.store.init();
      if (mode === 'switch') await switchTo(away);
      if (mode === 'swipe') msg.swipe_id++;
      if (mode === 'edit') msg.mes = 'B' + msg.mes.slice(1); // same length + same last 32 characters
      if (mode === 'replacement') WA.store.transact(d => { d.meta.p0Marker = 'other'; });
      const before = t.writes;
      t.blocked = false;
      assert.equal(b.retrySave(id).reason,'stale'); assert.equal(b.simHealth().retryId,null);
      assert.equal(t.writes,before); assert.equal(t.events.length,2);
      assert.deepEqual([t.calls,t.applies,t.ticks,t.marks],[1,1,0,0]);
      assert.equal(WA.store.get().worldFacts.some(f => f.key === 'P0_GATE'),mode === 'swipe' || mode === 'edit' || mode === 'replacement');
    } finally { Object.assign(msg,original); }
  }));
  await check('retry only the failed save, finish once, reload and deliver once', () => withSaveFault(async (b,t,id) => {
    const op = WA.store.get().commit.receipts.at(-1).opId;
    assert.equal((await b.forceSimulate()).retryId,id);
    assert.equal(b.retrySave(id+1).reason,'stale');
    assert.equal(b.retrySave(id).retryId,id);
    assert.deepEqual([t.calls,t.applies,t.ticks,t.marks,t.writes],[1,1,0,0,2]);
    t.blocked = false;
    await WA.store.batch(() => { assert.equal(b.retrySave(id).ok,false); });
    assert.equal(t.writes,2);
    assert.equal(b.retrySave(id).ok,true);
    const writes = t.writes;
    assert.equal(b.retrySave(id).reason,'stale'); assert.equal(t.writes,writes);
    assert.equal(b.simHealth().retryId,null); assert.equal(b.isRunning(),false);
    assert.deepEqual(t.events,[['started',id],['failed',id],['failed',id],['failed',id],['settled',id]]);
    assert.deepEqual([t.calls,t.applies,t.ticks,t.marks],[1,1,1,1]);
    WA.store.init();
    assert.equal(WA.store.get().commit.receipts.filter(r => r.opId === op).length,1);
    assert.deepEqual(WA.store.get().worldFacts.filter(f => f.key === 'P0_GATE').map(f => f.value),['locked']);
    delivered(await send()); assert.equal(pending(),null); assert.doesNotMatch(await send(true),/P0_LOCK|P0_STEP/);
  }));
  process.exit(failures ? 1 : 0);
})().catch(e => {out(e.stack);process.exit(1);});
