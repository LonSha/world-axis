'use strict';
// WorldAxis tests/test-wp-b2-integration.js
// 验证 B 包第 2 阶段深度切片：
// WP-8 真实物理场景与局部知情隔离 + WX-3 有边界的人情互惠与有限担保链 + WX-4 可引用/可区分的社会先例与规则演化

const assert = require('node:assert/strict');
const path = require('node:path');
require('./mock.js');
const fresh = require('./ui-gate-sync.js').fresh;

let passCount = 0;
let failCount = 0;

function test(name, fn) {
  try {
    fn();
    console.log('  PASS ' + name);
    passCount++;
  } catch (err) {
    console.error('  FAIL ' + name);
    console.error(err);
    failCount++;
  }
}

function createTestEnv() {
  if (global.localStorage) global.localStorage.clear();
  const W = fresh().WA;
  W.store.init();
  W.recipe.apply('scifi');
  W.economy.setSettings({ enabled: true });
  W.production.setSettings({ enabled: true });
  W.family.setSettings({ enabled: true });
  W.laborSchedule.setSettings({ enabled: true });
  W.actionDesk.setSettings({ enabled: true });
  W.store.transact(function (d) {
    d.people = d.people || {};
    const chars = [
      { name: '大师傅', status: 'active', funds: 200, loc: '青石桥工坊' },
      { name: '青年学徒', status: 'active', funds: 40, loc: '青石桥工坊' },
      { name: '驻站行商', status: 'traveling', funds: 300, loc: '荒野边境' },
      { name: '边境守林人', status: 'active', funds: 90, loc: '荒野营地' }
    ];
    chars.forEach(function (c) {
      d.people['p_' + c.name] = {
        id: 'p_' + c.name,
        name: c.name,
        location: c.loc,
        status: c.status,
        resources: { funds: c.funds },
        life: {}
      };
    });

    d.region = d.region || {};
    d.region.currentPlace = '青石桥工坊';
    d.region.places = [
      { id: 'town_workshop', name: '青石桥工坊' },
      { id: 'frontier_camp', name: '荒野营地' }
    ];
    d.world = d.world || {};
    d.world.places = [
      { id: 'town_workshop', name: '青石桥工坊' },
      { id: 'frontier_camp', name: '荒野营地' }
    ];

    return true;
  }, 'seed:b2');

  return W;
}

console.log('=== 开始 B 包第 2 阶段深度集成验证 (test-wp-b2-integration) ===');

// ── 1. WP-8: 场景可知叙事（真实在场过滤与物理因果追溯） ───────────
test('WP-8: 真实物理地点过滤在场人，途中人员绝不在场，跨引擎真实因果链追溯', function () {
  const W = createTestEnv();

  // 1. 青石桥工坊场景：在场人只有大师傅与青年学徒；驻站行商（traveling）与边境守林人（荒野营地）不在场
  const sc1 = W.actionDesk.plan('sceneNarrative.currentScene', {
    place: '青石桥工坊'
  });
  assert.equal(sc1.ok, true);
  assert(sc1.present.includes('大师傅'), '大师傅应在工坊现场');
  assert(sc1.present.includes('青年学徒'), '学徒应在工坊现场');
  assert(!sc1.present.includes('驻站行商'), '途中旅行人员绝不出现在场列表');
  assert(!sc1.present.includes('边境守林人'), '远在荒野营地的人员不出现在城镇工坊现场');

  // 2. 荒野营地场景：只有边境守林人在场
  const sc2 = W.actionDesk.plan('sceneNarrative.currentScene', {
    place: '荒野营地'
  });
  assert.equal(sc2.ok, true);
  assert(sc2.present.includes('边境守林人'), '守林人应在荒野营地现场');
  assert(!sc2.present.includes('大师傅'), '城镇工匠不在荒野营地现场');

  // 3. 建立设施并在产发生损耗
  W.serviceNetwork.declareFacility({
    name: '公共锻造台',
    placeId: 'town_workshop',
    serviceType: 'crafting',
    capacity: 2
  });
  const fac = (W.store.get().serviceNetwork.facilities || [])[0];
  W.serviceNetwork.activateFacility(fac.id);
  W.serviceNetwork.decayFacility(fac.id);

  // 4. 追溯已发生设施事件的因果链（通过设施 ID 追踪真实因果）
  const trRes = W.actionDesk.plan('sceneNarrative.traceFrom', {
    seed: fac.id
  });
  assert.equal(trRes.ok, true);
  assert(trRes.count >= 1, '应追溯到设施损坏因果记录');
  const facNode = trRes.traces.find(function (t) { return t.source === 'serviceNetwork'; });
  assert(facNode, '因果追溯应标明 serviceNetwork 实体来源');
  assert.equal(facNode.stage, 'degraded');
  assert.equal(facNode.immediate, '服务降级容量折半');
});

// ── 2. WP-8: 局部知情保护（远方未知事件不泄露，消息送达后合法感知） ──
test('WP-8: 远方场外消息对未送达者严格隔离，送达信箱后进入该角色视界', function () {
  const W = createTestEnv();

  // 模拟远方荒野发生了一起严重的突发事故，记入 chronicle horizon
  W.store.transact(function (d) {
    d.chronicle = d.chronicle || [];
    d.chronicle.push({
      id: 'chr_frontier_cave_in',
      horizon: true,
      visibility: 'visible',
      title: '荒野矿脉塌方',
      summary: '远方西山矿脉发生塌方，运输道路受阻',
      at: 120,
      recipients: [] // 初始没有任何收信人，尚未派信使传讯
    });
    return true;
  });

  // 1. 城镇大师傅读取场外感知视界 -> 严格保护，不得泄露远方秘密
  const phBefore = W.actionDesk.plan('sceneNarrative.perceivedHorizon', {
    who: '大师傅'
  });
  assert.equal(phBefore.ok, true);
  const leakedEvent = (phBefore.horizonEvents || []).find(function (e) { return e.ref === 'chr_frontier_cave_in'; });
  assert(!leakedEvent, '未收到传讯前，远方场外事故严禁进入角色视界');

  // 2. 作者/全知视角可以俯瞰全景
  const phAuthor = W.sceneNarrative.perceivedHorizon('大师傅', { allKnowing: true });
  assert.equal(phAuthor.ok, true);
  const authorSeen = (phAuthor.horizonEvents || []).find(function (e) { return e.ref === 'chr_frontier_cave_in'; });
  assert(authorSeen, '作者全知模式下应能看见全量远方事件');

  // 3. 信使将事故快报送达大师傅的个人收件箱（inbox）
  W.store.transact(function (d) {
    d.people['p_大师傅'].inbox = [
      { id: 'msg_01', ref: 'chr_frontier_cave_in', topic: 'chr_frontier_cave_in', text: '行商带来西山矿脉塌方消息' }
    ];
    return true;
  });

  // 4. 消息送达后，大师傅再次观察场外感知 -> 合法感知该事件
  const phAfter = W.actionDesk.plan('sceneNarrative.perceivedHorizon', {
    who: '大师傅'
  });
  assert.equal(phAfter.ok, true);
  const legallySeen = (phAfter.horizonEvents || []).find(function (e) { return e.ref === 'chr_frontier_cave_in'; });
  assert(legallySeen, '经由信使送达后，场外变化合法进入当前角色视界');
  assert.equal(legallySeen.summary, '行商带来西山矿脉塌方消息');
  assert.equal(legallySeen.basis, 'inbox');
});

test('WP-8: 同一场外事件按目击、收信、提及分别呈现', function () {
  const W = createTestEnv();
  const id = 'evt_08', route = 'sceneNarrative.perceivedHorizon';
  W.store.transact(d => {
    d.chronicle = [
      { id, title: '仓门失守', desc: '守卫把钥匙递给内应', horizon: true, witnesses: ['p_青年学徒'], recipients: ['大师傅'], refs: ['边境守林人'], at: 80 },
      { id: 'evt_09', title: '仓门失守', summary: '另一件同名案', horizon: true },
      { title: '无编号的远方记录', horizon: true },
      { id: 'hidden', title: '隐藏记录', horizon: true, visibility: 'hidden', witnesses: ['青年学徒'] }
    ];
    d.people.p_大师傅.inbox = [{ id: 'unrelated', text: '日常问候' }, { ref: id, stage: 'submitted', text: '发出未送达' }];
    d.noesis = { people: { 边境守林人: { facts: { '仓门失守': { text: '听说有事' }, [id]: { known: false, text: '未获知的内情' } } } } };
  });
  const read = (who, opts) => W.actionDesk.plan(route, Object.assign({ who }, opts)).horizonEvents;
  const bare = read('青年学徒');
  assert.equal(bare.length, 1);
  assert.doesNotMatch(JSON.stringify(bare), /仓门失守|钥匙|内应/, '只登记目击名单，不能还原所见细节');
  W.epistemicView.registerBelief('青年学徒', id, { source: 'witnessed', summary: '只见守卫递出钥匙', certainty: 'certain' });
  const witnessed = read('青年学徒');
  assert.equal(witnessed.length, 1);
  assert.equal(witnessed[0].basis, 'witness');
  assert.equal(witnessed[0].summary, '只见守卫递出钥匙');
  assert.equal(read('大师傅').length, 0, '收件人名单和不相干的信都不证明已收到');
  assert.equal(read('边境守林人').length, 0, '被提及、同名事实都不是事件的知情证据');
  assert.doesNotMatch(JSON.stringify(W.actionDesk.plan(route, { who: '边境守林人' })), /未获知的内情/);
  assert.equal(read('narrator').length, 0, '角色名字不授予作者视角');
  assert.equal(read('').length, 0, '缺观察者不切换为全知');
  assert.equal(read('', { allKnowing: true }).length, 3, '显式作者视角也不返回隐藏条目');
  W.store.transact(d => {
    d.people.p_大师傅.inbox.push({ ref: id, text: '明早暂缓交货', at: 100 });
    d.noesis.people['边境守林人'].facts[id] = { summary: '哨岗收到口信', at: 90, known: true };
  });
  const received = read('大师傅');
  assert.equal(received.length, 1);
  assert.equal(received[0].basis, 'inbox');
  assert.equal(received[0].summary, '明早暂缓交货');
  assert.equal(received[0].at, 100);
  assert.doesNotMatch(JSON.stringify(received), /仓门失守|内应|钥匙/);
  const remembered = read('边境守林人');
  assert.equal(remembered.length, 1);
  assert.equal(remembered[0].summary, '哨岗收到口信');
  assert.equal(remembered[0].basis, 'fact');
});

test('WP-8: 真实入账的同名远景只能按编号关联本人版本', function () {
  const W = createTestEnv();
  for (const desc of ['上游冲垮便桥', '下游检修渡船']) {
    assert.ok(W.horizon.acceptResult('distant', { type: 'event', title: '停渡', desc }));
  }
  const rows = W.store.get().chronicle.slice(-2);
  assert.ok(rows.every(e => typeof e.id === 'string' && e.id.length > 0));
  assert.notEqual(rows[0].id, rows[1].id);
  const read = () => W.sceneNarrative.perceivedHorizon('大师傅').horizonEvents;
  const before = JSON.stringify(W.store.get());
  assert.equal(read().length, 0);
  assert.equal(JSON.stringify(W.store.get()), before, '读未登记版本不初始化存档');
  W.epistemicView.registerBelief('大师傅', rows[1].id, { summary: '船夫让我晚些过来', source: 'hearsay', faithful: false });
  const seen = read();
  assert.equal(seen.length, 1);
  assert.equal(seen[0].ref, rows[1].id);
  assert.equal(seen[0].summary, '船夫让我晚些过来');
  assert.doesNotMatch(JSON.stringify(seen), /上游|下游|faithful|claimTruth/);
});

test('WP-8: 正文宿主只收到单人视角实得的场外消息，换镜头后不残留', function () {
  const W = createTestEnv(), host = W.mainWin.SillyTavern.getContext();
  const old = host.setExtensionPrompt, slots = new Map();
  const id = 'pov_event_08', message = '明早暂缓交货', secret = /仓门失守|守卫把钥匙递给内应/;
  W.store.transact(d => {
    d.chronicle = [{ title: '桥头工坊开张' }, { id, horizon: true, title: '仓门失守', summary: '守卫把钥匙递给内应', refs: ['边境守林人'] }];
    d.people.p_大师傅.inbox = [{ ref: id, text: message, stage: 'submitted' }];
    return true;
  });
  const assign = (lens, persons) => assert.equal(W.perspective.assign('工坊', lens, persons, { replace: true }).ok, true);
  const prompt = (omniscient = false) => {
    W.render.applyInjections({ chat: [], injections: [] });
    const text = Array.from(slots.values()).join('\n');
    assert.equal(secret.test(text), omniscient, '场外纪事原文只在显式全知镜头出现');
    assert.ok(text.includes('桥头工坊开张'), '普通纪事保留');
    return text;
  };
  host.setExtensionPrompt = (key, text) => slots.set(key, text);
  try {
    W.render.setVisibility('worldAutobiography', true);
    W.worldAutobiography.setSettings({ enabled: true });
    assert.match(W.worldAutobiography.buildBlock(), /仓门失守/, '作者侧章节摘录确实含远方原文');
    assert.ok(prompt().includes('防全知铁律'), '未登记也保留通用约束');
    assign('limited', ['大师傅']);
    assert.ok(!prompt().includes(message), '未送达');
    W.store.transact(d => { d.people.p_大师傅.inbox[0].stage = 'delivered'; return true; });
    assert.ok(prompt().includes(message), '已送达的信文进入单人限知正文');
    assign('first', ['边境守林人']);
    assert.ok(!prompt().includes(message), '上个视角的信不留在宿主槽位');
    assign('first', ['大师傅']);
    assert.ok(prompt().includes(message));
    const setBelief = (who, summary) => W.epistemicView.registerBelief(who, id, { source: 'rumor', summary, certainty: 'tentative', faithful: false });
    setBelief('大师傅', '听说桥板裂了');
    setBelief('边境守林人', '听说商队改道');
    assert.match(prompt(), /传闻[^\n]*待核[^\n]*听说桥板裂了/);
    assert.doesNotMatch(prompt(), /听说商队改道/);
    assert.ok(W.epistemicView.correctBelief('大师傅', id, { proofText: '修缮单只写了换锁' }).ok);
    assert.match(prompt(), /修缮单只写了换锁/);
    assert.doesNotMatch(prompt(), /听说桥板裂了|听说商队改道/);
    assign('limited', ['边境守林人']);
    assert.match(prompt(), /听说商队改道/);
    assert.doesNotMatch(prompt(), /修缮单只写了换锁|听说桥板裂了/);
    for (const [lens, people] of [['limited', ['大师傅', '青年学徒']], ['ensemble', ['大师傅']], ['camera', []], ['omniscient', ['大师傅']]]) {
      assign(lens, people);
      assert.ok(!prompt(lens === 'omniscient').includes(message), lens + ' 不读取个人消息');
      assert.doesNotMatch(prompt(lens === 'omniscient'), /修缮单只写了换锁|听说商队改道/);
    }
    assign('limited', ['大师傅']);
    W.render.setVisibility('antiOmniscience', false);
    assert.ok(!prompt().includes(message), '关闭注入源');
  } finally {
    host.setExtensionPrompt = old;
    W.render.setVisibility('antiOmniscience', true);
  }
});

test('WP-8: 旧聊天提及不授予私人记忆', function () {
  const W = createTestEnv(), host = W.mainWin.SillyTavern.getContext();
  const slots = new Map(), old = host.setExtensionPrompt, oldChat = host.chat, sampler = W.memorySampler;
  const secret = '铜印藏在第三块砖下', world = '城外还有一枚银印', recap = '密使已经调包了账册';
  const privateOnly = '账房门闩有第二把钥匙';
  const history = [{ mes: '大师傅发现：' + secret + '。边境守林人还在远方。' }, { is_user: true, mes: '大师傅 铜印' }];
  W.store.transact(d => {
    W.pmem.applyPersonalMemory(d, [{ name: '大师傅', memory: secret, known_by: ['青年学徒'] }]);
    W.pmem.applyPersonalMemory(d, [{ name: '大师傅', memory: privateOnly }]);
    d.memory.l3 = [{ theme: world }]; d.memory.bigSummaries = [{ content: recap }];
    return true;
  });
  const prompt = (place, lens, persons) => {
    W.store.transact(d => { d.region.currentPlace = place; return true; });
    assert.ok(W.perspective.assign(place, lens, persons, { replace: true }).ok);
    W.render.applyInjections({ chat: history, injections: [] });
    return Array.from(slots.values()).join(' ');
  };
  try {
    host.chat = history; host.setExtensionPrompt = (key, text) => slots.set(key, text);
    W.render.setVisibility('memory', true);
    assert.ok(prompt('工坊', 'limited', ['大师傅']).includes(secret), '持有人可回忆');
    assert.ok(!prompt('林场', 'first', ['边境守林人']).includes(secret), '旧楼层提到本人也不解锁');
    assert.ok(prompt('工坊', 'limited', ['大师傅']).includes(secret), '返回旧地点并重新登记镜头后恢复本人记忆');
    for (const mode of [sampler, null, { buildBlock: () => '' }]) {
      W.memorySampler = mode;
      const known = prompt('林场', 'limited', ['青年学徒']);
      assert.ok(known.includes(secret), '明确知情者可回忆，含无采样器路径');
      assert.ok(!known.includes(privateOnly), '不足额度也不能补同一持有人的另一条私密记忆');
      assert.ok(!known.includes(world) && !known.includes(recap), '作者回顾不是本人知识');
      for (const [lens, people] of [['first', ['边境守林人']], ['camera', []], ['ensemble', ['大师傅']], ['limited', ['青年学徒', '边境守林人']]]) {
        assert.ok(!prompt('林场', lens, people).includes(secret), lens + ' 不合并全员记忆');
      }
    }
    W.retrieval.setSettings({ enabled: true });
    assert.ok(W.retrieval.buildBlock({ text: history[1].mes }).includes(secret), '历史检索命中对照');
    assert.ok(!prompt('林场', 'limited', ['边境守林人']).includes(secret), '检索不绕过知情人');
    const all = prompt('林场', 'omniscient', ['大师傅']);
    for (const text of [secret, world, recap]) assert.ok(all.includes(text), '显式全知保留：' + text);
    assert.equal(history[0].mes, '大师傅发现：' + secret + '。边境守林人还在远方。');
  } finally { host.chat = oldChat; host.setExtensionPrompt = old; W.memorySampler = sampler; }
});

test('WP-8: 传闻按听众投影，误信只给本人且不附作者判断', function () {
  const W = createTestEnv(), host = W.mainWin.SillyTavern.getContext(), slots = new Map();
  const old = host.setExtensionPrompt;
  const master = '大师傅', apprentice = '青年学徒', forest = '边境守林人';
  const one = '铜印被送去码头', two = '铜印还留在山下', belief = '送信人是旧掌柜';
  for (const [listener, content] of [[master, one], [apprentice, two]]) {
    assert.ok(W.hearsayLedger.version({ eventRef: 'seal', listener, content }).ok);
  }
  assert.ok(W.misbelief.assert({ who: master, about: '信使', belief, truth: 'known-false' }).ok);
  const prompt = (lens, people) => {
    if (lens) assert.ok(W.perspective.assign('工坊', lens, people, { replace: true }).ok);
    W.render.applyInjections({ chat: [], injections: [] });
    return Array.from(slots.values()).join(' ');
  };
  try {
    host.setExtensionPrompt = (key, text) => slots.set(key, text);
    W.render.setVisibility('hearsayLedger', true); W.render.setVisibility('misbelief', true);
    const unknown = prompt();
    for (const word of [one, two, belief]) assert.ok(!unknown.includes(word), '未登记视角：' + word);
    const a = prompt('first', [master]);
    assert.ok(a.includes(one) && a.includes(belief));
    assert.ok(!a.includes(two) && !a.includes('与事实不符'));
    const b = prompt('limited', [apprentice]);
    assert.ok(b.includes(two) && !b.includes(one) && !b.includes(belief));
    const c = prompt('limited', [forest]);
    for (const word of [one, two, belief]) assert.ok(!c.includes(word));
    const all = prompt('omniscient', [master]);
    for (const word of [one, two, belief, '与事实不符']) assert.ok(all.includes(word));
  } finally { host.setExtensionPrompt = old; }
});

test('旧约遇上新约，修缮只回到本人在场的设施', function () {
  const W = createTestEnv(), host = W.mainWin.SillyTavern.getContext();
  const master = '大师傅', pupil = '青年学徒', shop = '青石桥工坊';
  const slots = new Map(), old = host.setExtensionPrompt;
  W.store.transact(d => {
    const row = (a, b, subject, status) => ({ promiser: a, beneficiary: b, subject, status });
    d.customLax = Object.assign(d.customLax || {}, { promises: [row(pupil, master, '交还旧模', 'defaulted'), row(master, pupil, '试烧新坯', 'active'), row(master, '驻站行商', '另送釉料', 'active')] });
    d.serviceNetwork = { facilities: [{ name: '南窗拉坯台', placeId: 'town_workshop', repairLog: [{ worker: master, materials: { 榆木: 2, 铜钉: 0 }, at: 42 }] }] };
    return true;
  });
  const read = (who, place, lens = 'limited') => {
    W.store.transact(d => { d.region.currentPlace = place; return true; });
    assert.ok(W.perspective.assign(place, lens, who ? [who] : [], { replace: true }).ok);
    W.render.applyInjections({ chat: [], injections: [] });
    return [...slots.values()].join(' ');
  };
  try {
    host.setExtensionPrompt = (key, text) => slots.set(key, text); W.render.setVisibility('memory', true);
    const own = read(master, shop);
    assert.ok(own.includes('青年学徒曾答应大师傅「交还旧模」（失约）') && own.includes('这次是大师傅答应青年学徒「试烧新坯」'));
    assert.ok(own.includes('亲手修过南窗拉坯台，用过榆木×2') && !own.includes('铜钉×0'));
    const other = read(pupil, shop); assert.ok(other.includes('这次是大师傅') && !other.includes('亲手修过南窗'));
    W.store.transact(d => { d.people.p_青年学徒.status = 'traveling'; return true; });
    assert.ok(!read(master, shop).includes('这次是大师傅'));
    for (const t of [read(master, '荒野营地'), read('边境守林人', '荒野营地'), read(null, shop, 'camera')]) assert.ok(!t.includes('【眼前的旧事】'));
    W.render.setVisibility('memory', false); assert.ok(!read(master, shop).includes('【眼前的旧事】'));
  } finally { host.setExtensionPrompt = old; }
});

test('日常素材：工序停复与照护交接各随当事人更新', () => {
  const W = createTestEnv(), m = '大师傅', a = '青年学徒', b = '边境守林人', read = who => W.sceneNarrative.encounterMemory(who);
  W.store.transact(d => {
    d.production = { jobs: [{ by: m, recipe: '镶木', status: 'paused', pausedReason: 'short-input', done: 1, days: 3, place: 'town_workshop', crew: [] }] };
    d.people.p_边境守林人.location = '青石桥工坊'; return true;
  });
  const cc = W.careChain.registerCareCommitment({ caregiver: a, ward: m, placeId: 'town_workshop' });
  assert.ok(cc.ok); const id = cc.commitment.id;
  assert.ok(read(m).includes('因缺料停工，3天工期已做1天') && read(a).includes('约定照看'));
  assert.equal(read(b), ''); assert.ok(!read(a).includes('镶木'));
  W.store.transact(d => { d.production.jobs[0].status = 'running'; d.careChain.commitments[0].status = 'delayed'; d.careChain.commitments[0].delaysCount = 2; return true; });
  assert.ok(read(m).includes('仍在做') && !read(m).includes('缺料') && read(a).includes('已延误2次'));
  assert.ok(W.careChain.referCare({ commitmentId: id, toCaregiver: b }).ok);
  assert.equal(read(a), ''); assert.ok(read(b).includes('接手了大师傅的照护') && !read(b).includes('延误'));
  W.store.transact(d => { d.production.jobs[0].status = 'done'; d.production.jobs[0].done = 3; return true; });
  assert.ok(read(m).includes('工序已完') && !read(m).includes('已交货'));
  assert.ok(W.careChain.referCare({ commitmentId: id, toFacilityId: '另行安排' }).ok);
  assert.equal(read(b), '');
  W.store.transact(d => { d.production.jobs[0].status = 'delivered'; return true; }); assert.equal(read(m), '');
});

test('日常素材：同一笔人情不共用内心，担保只认本人责任和索赔', () => {
  const W = createTestEnv(), m = '大师傅', a = '青年学徒', b = '边境守林人', read = who => W.sceneNarrative.encounterMemory(who);
  assert.ok(W.customLax.recordFavor({ fromWho: m, toWho: a, task: '誊写唱本', expectation: false }).ok);
  const g = W.customLax.provideGuarantee({ guarantor: a, debtor: m, creditor: b, maxLiability: 7 });
  assert.ok(g.ok); assert.ok(read(m).includes('当时不图回报') && !read(m).includes('上限7'));
  assert.ok(read(a).includes('誊写唱本') && !read(a).includes('回报') && read(a).includes('上限7') && !read(a).includes('已被索赔'));
  assert.ok(W.customLax.claimGuarantee(g.guarantee.id, 12).ok); assert.ok(read(a).includes('已被索赔7') && !read(a).includes('已付'));
  W.store.transact(d => { d.people.p_大师傅.status = 'traveling'; return true; });assert.equal(read(a), '');
});

test('预算：先保视界，再保现场亲历，预算耗尽时不强留旧事', () => {
  const W = createTestEnv(), b = W.injectBudget, src = '眼前的旧事';
  W.customLax.recordFavor({ fromWho: '大师傅', toWho: '青年学徒', task: '誊写唱本', expectation: false });
  const memory = W.sceneNarrative.encounterMemory('大师傅');
  assert.ok(memory.includes('当时不图回报'));
  const guard = { source: '防全知认知视界', content: '只认本人经手的事实。'.repeat(8) };
  const items = [{ source: '世界推演', content: '远处的消息。'.repeat(40) }, { source: src, content: memory }, guard];
  const cap = b.tokensOf(guard.content);
  for (const [budget, keep] of [[cap + b.tokensOf(memory), true], [cap, false]]) {
    const plan = b.plan(items, { budget }), out = b.apply(items, plan);
    assert.ok(plan.used <= budget && out.some(x => x.content === guard.content));
    assert.equal(out.some(x => x.source === src && x.content === memory), keep);
    assert.ok(!plan.unranked.includes(src));
  }
});

function privatePromptTest(fn) {
  const W = createTestEnv(), host = W.mainWin.SillyTavern.getContext();
  const old = host.setExtensionPrompt, slots = new Map();
  const prompt = (who, lens = 'limited') => {
    if (who !== null) assert.ok(W.perspective.assign('本幕', lens, who ? [who] : [], { replace: true }).ok);
    W.render.applyInjections({ chat: [], injections: [] });
    return Array.from(slots.values()).join(' ');
  };
  try {
    host.setExtensionPrompt = (key, text) => slots.set(key, text);
    for (const key of ['farAccount', 'interlude', 'shadow', 'letterPost', 'socialEncounter']) W.render.setVisibility(key, true);
    fn(W, prompt);
  } finally { host.setExtensionPrompt = old; }
}

test('WP-8: 邮递只透露本人经手的信文，不向寄件人报告截信与到达', () => privatePromptTest((W, prompt) => {
  const from = '青年学徒', to = '大师傅', by = '驻站行商', stranger = '边境守林人';
  const post = W.letterPost, one = '暗号是第七盏灯', two = '请换回靛蓝印泥';
  const a = post.send({ from, to, content: one, delay: 1 }), b = post.send({ from, to, content: two, delay: 1 });
  assert.ok(a.ok && b.ok);
  const lost = post.send({ from, to, content: '换一份黄纸契', delay: 1 });
  assert.ok(lost.ok);
  assert.ok(!prompt(to).includes('的信在路上'), '收件人事先不知道有人寄信');
  assert.ok(prompt(from).includes(one), '发件人知道信文');
  assert.ok(!prompt(to).includes(one));
  W.store.transact(d => { d.evolution.round = a.arriveRound; return true; });
  assert.ok(!post.deliver({ id: lost.id, verdict: 'pending' }).ok, '未知状态不能当作送达');
  assert.ok(post.deliver({ id: lost.id, verdict: 'lost' }).ok);
  assert.ok(post.deliver({ id: a.id, verdict: 'intercepted', by }).ok);
  assert.ok(post.deliver({ id: b.id, verdict: 'arrived' }).ok);
  const recipient = prompt(to), interceptor = prompt(by), sender = prompt(from), other = prompt(stranger);
  assert.ok(recipient.includes(two) && !recipient.includes(one));
  assert.ok(!recipient.includes('换一份黄纸契'));
  assert.ok(interceptor.includes(one) && !interceptor.includes(two));
  assert.ok(sender.includes(one) && sender.includes(two) && !sender.includes('截得') && !sender.includes('有人拆过'));
  assert.ok(!other.includes(one) && !other.includes(two) && !other.includes('有人拆过'));
  assert.ok(prompt(from, 'omniscient').includes('有人拆过'), '保留作者侧邮路');
}));

test('WP-8: 插曲逐句区分听者，异地流水不因切到当地就成为回忆', () => privatePromptTest((W, prompt) => {
  const a = '青年学徒', b = '大师傅', c = '边境守林人';
  const line = '请把旧契交给账房', unsaid = '桌底夹着第二张契', far = '山背的矿道已经封死';
  const scene = W.interlude.open({ scene: '夜谈', who: [a, b], knows: ['旧契'] });
  assert.ok(scene.ok);
  assert.ok(W.interlude.line({ id: scene.id, text: line, heardBy: [a, c] }).ok);
  assert.ok(W.interlude.line({ id: scene.id, text: unsaid }).ok);
  assert.ok(W.interlude.close({ id: scene.id }).ok);
  assert.ok(W.farAccount.tick({ place: '荒野营地', what: far }).ok);
  const unknown = prompt(null), own = prompt(a), cast = prompt(b), local = prompt(c), all = prompt(c, 'omniscient');
  for (const s of [unknown, cast, local]) for (const text of [line, unsaid, far]) assert.ok(!s.includes(text), '未获知：' + text);
  assert.ok(own.includes(line) && !own.includes(unsaid) && !own.includes(far));
  assert.ok(all.includes(unsaid) && all.includes(far));
}));

test('WP-8: 他人的亲历偶遇和关系经历不进入本人的视角', () => privatePromptTest((W, prompt) => {
  const a = '青年学徒', b = '大师傅', c = '边境守林人', place = '藏青回廊';
  const author = '他其实早已卖掉货船', mine = '他答应过陪我出海';
  W.shadow.setSettings({ enabled: true });
  assert.ok(W.shadow.addShadow(a, b, { kind: 'compact', stakes: 'high' }).ok);
  assert.ok(W.shadow.recordExperience(a, b, { what: author, behavior: 'concealed', views: { [a]: { noticed: 'kept', note: mine } } }).ok);
  assert.ok(W.socialEncounter.evaluateEncounter(place, { actorId: 'player' }, { actorId: 'p_' + a, name: a }, { crowdDensity: 50 }).ok);
  const stranger = prompt(c), own = prompt(a), partner = prompt(b), player = prompt('player');
  for (const text of [author, mine, place]) assert.ok(!stranger.includes(text) && !partner.includes(text), '非本人版本：' + text);
  assert.ok(own.includes(mine) && !own.includes(author) && own.includes(place));
  assert.ok(player.includes(place) && !player.includes(mine));
  assert.ok(own.includes('共同隐瞒：compact') && partner.includes('共同隐瞒：compact') && !stranger.includes('共同隐瞒：compact'));
  const all = prompt(a, 'omniscient'); assert.ok(all.includes(author) && all.includes(place));
}));

test('WP-8: 旧档私人条目的标题和摘要不能从编年史与章节回顾再进正文', () => privatePromptTest((W, prompt) => {
  const secret = '旧账夹层里是一张回执';
  W.store.transact(d => { d.chronicle = [{ kind: 'letter', title: '私信归档', summary: secret, content: '请回电', to: '大师傅', from: '青年学徒' }]; return true; });
  W.worldAutobiography.setSettings({ enabled: true }); W.render.setVisibility('worldAutobiography', true);
  assert.ok(W.chrono.buildBlock().includes(secret) && W.worldAutobiography.buildBlock().includes(secret), '两个作者读面都确有原文');
  assert.ok(!prompt('边境守林人').includes(secret));
  assert.ok(!prompt('', 'camera').includes(secret));
  assert.ok(prompt('大师傅', 'omniscient').includes(secret));
}));

// ── 3. WX-3: 有边界的人情、互惠权衡与有限担保链 ─────────────────
test('WX-3: 互惠事实改变求助条件，繁忙正当拒助，有限担保严守责任上限', function () {
  const W = createTestEnv();

  // 1. 登记前序人情事实：学徒曾替大师傅值守工坊
  const favorRes = W.actionDesk.plan('customLax.recordFavor', {
    fromWho: '青年学徒',
    toWho: '大师傅',
    task: '代班值守工坊',
    expectation: true,
    details: '学徒曾自愿代班让师傅处理家事'
  });
  assert.equal(favorRes.ok, true);
  const favorId = favorRes.favor.id;

  // 2. 求助场景 A：向正在外出的远行商贩求助现场劳动 -> 正当拒绝（不记过）
  const aidTraveling = W.actionDesk.plan('customLax.requestAid', {
    who: '青年学徒',
    targetWho: '驻站行商',
    need: { kind: 'labor', amount: 1 }
  });
  assert.equal(aidTraveling.ok, true);
  assert.equal(aidTraveling.outcome, 'refused');
  assert.equal(aidTraveling.reason, 'target-traveling', '在途人员无法分身提供现场帮助');

  // 3. 求助场景 B：向排班已满但无前序人情的陌生人求助
  // 先将边境守林人上午时段排班占满
  W.laborSchedule.claim({
    who: '边境守林人',
    day: 1,
    slot: 'morning',
    task: '巡林'
  });
  const aidBusyNoFavor = W.actionDesk.plan('customLax.requestAid', {
    who: '青年学徒',
    targetWho: '边境守林人',
    need: { kind: 'labor', amount: 1, day: 1, slot: 'morning' }
  });
  assert.equal(aidBusyNoFavor.ok, true);
  assert.equal(aidBusyNoFavor.outcome, 'refused');
  assert.equal(aidBusyNoFavor.reason, 'schedule-busy', '日程繁忙且无人情，正当拒绝且不扣好感');

  // 4. 求助场景 C：向日程繁忙的大师傅求助 2 单位工时，因大师傅欠学徒前序人情
  W.laborSchedule.claim({
    who: '大师傅',
    day: 1,
    slot: 'morning',
    task: '锻造'
  });
  const aidWithFavor = W.actionDesk.plan('customLax.requestAid', {
    who: '青年学徒',
    targetWho: '大师傅',
    need: { kind: 'labor', amount: 2, day: 1, slot: 'morning' }
  });
  assert.equal(aidWithFavor.ok, true);
  assert.equal(aidWithFavor.outcome, 'scaled_down', '因有人情在身，即使繁忙仍协商缩量协助');
  assert.equal(aidWithFavor.offeredAmount, 1, '协商减半提供 1 单位协助');
  assert.equal(aidWithFavor.favorReferenced, favorId);

  // 5. 有限第三方连带担保（严守责任上限，杜绝无限债务）
  // 大师傅为学徒借用贵重仪器提供连带担保，最高承担 40 funds 责任上限
  const guaRes = W.actionDesk.plan('customLax.provideGuarantee', {
    guarantor: '大师傅',
    debtor: '青年学徒',
    creditor: '城镇行会',
    maxLiability: 40,
    terms: '仪器损坏有限赔付'
  });
  assert.equal(guaRes.ok, true);
  const guaId = guaRes.guarantee.id;

  // 债务人操作失误导致造成 70 funds 实际损失，行会主张追索
  const claimRes = W.actionDesk.plan('customLax.claimGuarantee', {
    guaranteeId: guaId,
    breachAmount: 70
  });
  assert.equal(claimRes.ok, true);
  assert.equal(claimRes.claimed, 40, '担保赔付严格截断在 40 funds 承诺上限');
  assert.equal(claimRes.unrecoverable, 30, '超出上限的 30 funds 差额依法自担，不凭空追索');
  assert.equal(claimRes.liabilityCapped, true);

  // 6. 人情违约失信记录
  const settleRes = W.actionDesk.plan('customLax.settleFavor', {
    favorId: favorId,
    outcome: 'breached'
  });
  assert.equal(settleRes.ok, true);
  const apprentice = W.store.get().people['p_大师傅']; // toWho 的失信记入
  assert(apprentice.life && apprentice.life.brokenTrust >= 1, '违约必须如实生成失信记录');
});

// ── 4. WX-4: 可引用、可区分的社会先例与规则演化 ─────────────────
test('WX-4: 确立地方先例，关键情境失配拒绝套用，条件吻合建议沿用并升格规则', function () {
  const W = createTestEnv();

  // 1. 确立青石桥工坊的紧急维修优先先例
  const precRes = W.actionDesk.plan('customLax.establishPrecedent', {
    title: '工坊紧急抢修优先工位先例',
    orgId: 'craft_guild',
    placeId: 'town_workshop',
    sourceCaseId: 'dispute_repair_01',
    conditions: {
      urgency: 'critical',
      taskType: 'repair'
    },
    ruling: '遇设施损毁严重且危及生产时，允许抢修人员优先调拨工位免排队',
    by: '大师傅'
  });
  assert.equal(precRes.ok, true);
  const precId = precRes.precedent.id;

  // 2. 争议场景 A：常规生产工单试图援引先例抢占工位 -> 关键情境失配，拒绝机械套用！
  const evalMismatched = W.actionDesk.plan('customLax.evaluatePrecedent', {
    precedentId: precId,
    caseFacts: {
      placeId: 'town_workshop',
      urgency: 'normal', // 实质区别：非紧急
      taskType: 'production' // 实质区别：非维修
    }
  });
  assert.equal(evalMismatched.ok, true);
  assert.equal(evalMismatched.applicable, false, '情境不符绝不机械套用');
  assert(evalMismatched.distinction.startsWith('condition-mismatch'), '精准指出条件差异');

  // 3. 争议场景 B：外地（荒野营地）试图援引该地方先例 -> 地域不符拦截！
  const evalPlaceMismatch = W.actionDesk.plan('customLax.evaluatePrecedent', {
    precedentId: precId,
    caseFacts: {
      placeId: 'frontier_camp', // 实质区别：地方先例不跨地域无声扩大
      urgency: 'critical',
      taskType: 'repair'
    }
  });
  assert.equal(evalPlaceMismatch.ok, true);
  assert.equal(evalPlaceMismatch.applicable, false);
  assert.equal(evalPlaceMismatch.distinction, 'place-mismatch');

  // 4. 争议场景 C：青石桥水渠发生紧急损毁抢修 -> 条件与地域完全吻合！
  const evalMatched = W.actionDesk.plan('customLax.evaluatePrecedent', {
    precedentId: precId,
    caseFacts: {
      placeId: 'town_workshop',
      urgency: 'critical',
      taskType: 'repair'
    }
  });
  assert.equal(evalMatched.ok, true);
  assert.equal(evalMatched.applicable, true, '条件吻合，建议沿用先例');
  assert.equal(evalMatched.recommendation, '遇设施损毁严重且危及生产时，允许抢修人员优先调拨工位免排队');

  // 5. 权限人采纳先例，升格为正式规则
  const ruleRes = W.actionDesk.plan('customLax.adoptRuleFromPrecedent', {
    precedentId: precId,
    by: '大师傅',
    ruleType: 'slot-booking'
  });
  assert.equal(ruleRes.ok, true);
  assert.equal(ruleRes.rule.status, 'active');
  assert.equal(ruleRes.rule.sourcePrecedentId, precId);

  // 验证规则已进入 customLax.rules 真源
  const rules = W.store.get().customLax.rules;
  assert(rules.some(function (r) { return r.sourcePrecedentId === precId; }), '规则真源应包含该先例规则');
});

// ── 5. 跨机制联动与跨会话序列化重载 ───────────────────────────
test('跨会话重载持久化：人情账簿、有限担保单、社会先例与新规则完整恢复', function () {
  const W = createTestEnv();

  // 注入数据
  W.customLax.recordFavor({
    fromWho: '大师傅',
    toWho: '青年学徒',
    task: '传授图纸工艺',
    scope: 'tech'
  });
  W.customLax.provideGuarantee({
    guarantor: '边境守林人',
    debtor: '驻站行商',
    creditor: '城镇行会',
    maxLiability: 50
  });
  W.customLax.establishPrecedent({
    title: '集市摊位轮转先例',
    orgId: 'market_union',
    placeId: 'town_workshop',
    conditions: { tradeVolume: 'high' },
    ruling: '人流高峰期每三日轮换一次主要摊位',
    by: '大师傅'
  });

  // 模拟序列化与全新实例重载
  const raw = JSON.stringify(W.store.get());
  const W2 = fresh().WA;
  W2.store.init();
  W2.actionDesk.setSettings({ enabled: true });
  W2.store.restore(JSON.parse(raw));

  const s2 = W2.store.get().customLax;
  assert.equal(s2.favors.length, 1, '人情记录完整');
  assert.equal(s2.guarantees.length, 1, '担保单完整');
  assert.equal(s2.precedents.length, 1, '先例记录完整');

  // 重载后继续调用业务方法
  const prec = s2.precedents[0];
  const evalRes = W2.customLax.evaluatePrecedent(prec.id, {
    placeId: 'town_workshop',
    tradeVolume: 'high'
  });
  assert.equal(evalRes.ok, true);
  assert.equal(evalRes.applicable, true, '重载后先例比对机制完好运行');
});

console.log('----------------------------------------------------');
console.log('WP-B2 整合门禁套件运行结果: ' + passCount + ' 通过 / ' + failCount + ' 失败');
if (failCount > 0) {
  process.exit(1);
} else {
  console.log('WP-B2 ' + passCount + '/' + passCount + ' 全部用例断言通过！');
}
