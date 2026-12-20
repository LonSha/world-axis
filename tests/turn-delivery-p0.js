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
  // Simulate the host lifecycle, not just a different chatId at response time.
  const home = {chatId:host.chatId, chat:host.chat, chatMetadata:host.chatMetadata};
  const away = {chatId:'p0-away', chat:[{mes:'other chat', is_user:false, swipe_id:0}], chatMetadata:{}};
  async function switchTo(ctx) {
    Object.assign(host,ctx);
    await host.eventSource.emit(host.eventTypes.CHAT_CHANGED);
  }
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
  process.exit(failures ? 1 : 0);
})().catch(e => {out(e.stack);process.exit(1);});
