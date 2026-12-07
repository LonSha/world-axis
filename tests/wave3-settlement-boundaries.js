'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let turn = 4, pos = null, deny = false, writes = 0;
let state = { actors: {}, region: { currentPlace: '渡口' }, chronicle: [], consequences: [] };
const cfg = new Map();
const WA = {
  settingsBus: { read: r => cfg.get(r.key), normalize: (_, x) => x, saveOrThrow: (r, x) => cfg.set(r.key, x) },
  evolution: { roundOf: () => turn }, clock: { now: () => 10000 + writes },
  world: { getSettings: () => ({ enabled: true }), where: () => pos },
  store: { get: () => state, transact: fn => {
    const draft = structuredClone(state);
    if (fn(draft) === false) return { ok: false, aborted: true };
    if (deny) return { ok: false, denied: true };
    draft.meta = { writes: ++writes }; state = draft;
    return { ok: true, persisted: true };
  } }
};
const ctx = vm.createContext({ window: { WorldAxis: WA } });
for (const name of ['trace-post', 'chrono', 'chronicle-view', 'appointment', 'consequence-schedule']) {
  const filename = path.join(__dirname, '..', 'engines', name + '.js');
  vm.runInContext(fs.readFileSync(filename, 'utf8'), ctx, { filename });
}
const T = WA.tracePost, A = WA.appointment, Q = WA.consequenceSchedule;
function refused(fn, reason) {
  const before = JSON.stringify(state), n = writes, result = fn();
  assert.equal(result.ok, false); assert.equal(result.reason, reason);
  assert.equal(writes, n); assert.equal(JSON.stringify(state), before);
}
function due(id, opts) { return Q.due(opts).items.some(x => x.id === id); }

state.chronicle.push({ id: 'fact1', kind: 'fact', title: '公开归档事件', at: 1 });
T.post({ what: '本地脚印', place: '渡口', life: 1 });
T.post({ what: '异地脚印', place: '祠堂' });
T.post({ what: '隐藏脚印', place: '渡口', hidden: true });
T.post({ what: '需要后续观察', place: '渡口', discover: { time: 7, seek: true, relation: true } });
T.post({ what: '公开口信' });
assert.match(T.buildBlock('渡口'), /本地脚印/);
assert.doesNotMatch(T.buildBlock('渡口'), /异地脚印|隐藏脚印|需要后续观察/);
assert.match(T.buildBlock(), /公开口信/);
assert.doesNotMatch(T.buildBlock(), /本地脚印|异地脚印/);
const hints = T.find({ place: '未知处', seeking: true }).items.filter(x => x.hint);
assert.equal(JSON.stringify(hints), '[{"hint":true,"what":"似乎有人动过什么，但你看不清。"}]');
assert.equal(T.find({ place: '渡口', seeking: true, relation: true, atRound: 7 }).items.some(x => x.what === '需要后续观察'), true);
WA.chrono.setSettings({ enabled: true });
assert.deepEqual(Array.from(WA.chrono.chronicle().rows, x => x.title), ['公开归档事件']);
assert.match(WA.chrono.buildBlock(), /公开归档事件/);
assert.doesNotMatch(WA.chrono.buildBlock(), /脚印|公开口信/);
assert.ok(WA.chronicleView.entries().rows.some(x => x.title === '公开归档事件'));
assert.ok(!WA.chronicleView.entries().rows.some(x => /脚印|公开口信/.test(x.title)));
turn++;
assert.doesNotMatch(T.buildBlock('渡口'), /本地脚印/);
T.setSettings({ enabled: false }); assert.equal(T.buildBlock('渡口'), '');
T.setSettings({ enabled: true });

const ap = A.make({ who: '甲', withWhom: '乙', place: '渡口', from: 7, to: 8 });
A.setSettings({ enabled: false }); refused(() => A.settle({ id: ap.id }), 'disabled');
A.setSettings({ enabled: true }); refused(() => A.settle({ id: ap.id }), 'too-early');
refused(() => A.settle({ id: ap.id, atRound: 7 }), 'too-early');
refused(() => A.settle({ id: 'missing' }), 'entry-missing');
turn = 7;
refused(() => A.settle({ id: ap.id, showUp: false }), 'too-early');
assert.equal(A.settle({ id: ap.id }).result, '到场');
refused(() => A.settle({ id: ap.id }), 'already-settled');
const miss = A.make({ who: '甲', withWhom: '乙', place: '渡口', from: 7, to: 8 });
turn = 9; assert.equal(A.settle({ id: miss.id, showUp: false }).result, '失约');
assert.match(T.buildBlock('渡口'), /失约/); assert.doesNotMatch(T.buildBlock('祠堂'), /失约/);

const q = Q.schedule({ choiceId: 'choice', effect: '开仓', dueRound: 10,
  cond: { whenRound: 11, where: '渡口', premise: '持有回执' } });
const attestation = { id: q.id, evidence: '见证人提交了登记', observation: { premise: '持有回执' } };
Q.setSettings({ enabled: false }); refused(() => Q.settle(attestation), 'disabled');
Q.setSettings({ enabled: true }); refused(() => Q.settle(attestation), 'not-due');
turn = 10; assert.equal(due(q.id, attestation), false); refused(() => Q.settle(attestation), 'not-due');
turn = 11; assert.equal(due(q.id), false);
refused(() => Q.settle({ id: q.id, evidence: '持有回执' }), 'condition-unmet');
refused(() => Q.settle({ ...attestation, evidence: '  ' }), 'no-evidence');
pos = { arrived: true, place: '祠堂' }; refused(() => Q.settle(attestation), 'condition-unmet');
pos = { inTransit: true }; refused(() => Q.settle(attestation), 'condition-unmet');
pos = { arrived: true, place: '渡口' }; assert.equal(due(q.id, attestation), true);
deny = true; refused(() => Q.settle(attestation), 'write-failed'); deny = false;
assert.equal(Q.settle(attestation).persisted, true); assert.equal(due(q.id, attestation), false);
refused(() => Q.settle(attestation), 'already-settled');
const u = Q.schedule({ choiceId: 'unknown', effect: '无法比较', dueRound: 0, cond: { unknown: true } });
assert.equal(due(u.id), false); refused(() => Q.settle({ id: u.id, evidence: '未知' }), 'condition-unmet');
const rev = Q.schedule({ choiceId: 'revoked', effect: '此条撤回', dueRound: 0 });
assert.equal(Q.revoke({ id: rev.id }).ok, true); assert.equal(due(rev.id), false);
refused(() => Q.settle({ id: rev.id, evidence: '不能复活' }), 'already-settled');
console.log('wave3-settlement-boundaries: pass');