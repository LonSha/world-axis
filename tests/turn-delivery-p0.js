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
const order = read('index.js').split('const LOAD_ORDER = [')[1].split('];')[0];
const files = vm.runInNewContext('[' + order + ']');
assert.ok(files.indexOf('engines/api-vault.js') >= 0 && files.indexOf('engines/api-vault.js') < files.indexOf('core/api-router.js'));
for (const f of new Set(files)) {
  if (!f.startsWith('ui/')) vm.runInContext(read(f), box, { filename: f });
}
global.fetch = async () => ({ok:false, status:401, text:async () => 'test-body-not-for-ui'});
WA.store.init();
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
    WA.backstage._runInference = async () => ({ next_turn_injection:{ required:['P0_SAVED'] } });
    if (!success) WA.store.save = () => false;
    try {
      let r;
      if (mode === 'direct-failure') r = await WA.backstage.forceSimulate();
      else {
        await WA.store.batch(async () => {
          r = await WA.backstage.forceSimulate();
          assert.equal(r.pendingSave,true);
          assert.deepEqual(events.map(e=>e.name),['backstage:started']);
          assert.equal(WA.backstage.isRunning(),true);
        });
        r = await r.completion;
      }
      assert.equal(WA.backstage.isRunning(),false);
      assert.equal(r.ok,success);
      assert.deepEqual(events.map(e=>e.name),['backstage:started',success ? 'backstage:settled' : 'backstage:failed']);
      assert.equal(events[0].data.id,events[1].data.id);
      if (!success) assert.equal(events[1].data.reason,'store-save-failed');
    } finally { WA.store.save = save; WA.backstage._runInference = infer; }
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
  process.exit(failures ? 1 : 0);
})().catch(e => {out(e.stack);process.exit(1);});
