'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let state = {
  actors: { a: { id: 'a', name: '见证人' } }, chronicle: [],
  worldFacts: [{ key: 'registered', value: '钥匙已登记' }],
  memory: { foreshadows: [
    { id: 'f1', status: 'waiting', content: '私密伏笔一', hidden: true },
    { id: 'f2', status: 'waiting', content: '私密伏笔二', visibility: 'hidden' },
    { id: 'f3', status: 'waiting', content: '公开伏笔' }
  ] },
  currents: [
    { id: 'hidden', title: '私密暗线', hidden: true, visibility: 'known' },
    { id: 'trace', title: '暗线真名', public_trace: '公开铜扣', how: '私密来路', visibility: 'trace' },
    { id: 'trace2', title: '匿名暗线真名', public_trace: '  ', visibility: 'trace' },
    { id: 'missed', title: '公开暗线', ladder: '已错过', stage: '进行中', visibility: 'direct' }
  ]
};
let writes = 0, deny = false;
const cfg = new Map();
const WA = {
  clock: { now: () => 10000 + writes }, evolution: { roundOf: () => 4 },
  settingsBus: { read: r => cfg.get(r.key), normalize: (_, v) => v, saveOrThrow: (r, v) => cfg.set(r.key, v) },
  inputGuard: { text: (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '' },
  evict: { array: () => {} },
  store: { get: () => state, transact: fn => {
    const draft = structuredClone(state);
    if (fn(draft) === false) return { ok: false, aborted: true };
    if (deny) return { ok: false, denied: true };
    draft.meta = { writeSeq: ++writes }; state = draft;
    return { ok: true, persisted: true };
  } }
};
const ctx = vm.createContext({ window: { WorldAxis: WA } });
for (const name of ['misbelief','dormant-ladder','interlude','rumor','foreshadow']) {
  const filename = path.join(__dirname, '..', 'engines', name + '.js');
  vm.runInContext(fs.readFileSync(filename, 'utf8'), ctx, { filename });
}
const M = WA.misbelief, D = WA.dormantLadder, I = WA.interlude, R = WA.rumor, F = WA.foreshadow;
function reject(fn, reason) {
  const before = JSON.stringify(state), rev = writes, res = fn();
  assert.equal(res.ok, false); assert.equal(res.reason, reason);
  assert.equal(writes, rev); assert.equal(JSON.stringify(state), before);
}
const beforeRead = writes;
D.setSettings({ blockLimit: 6 });
const ladder = D.buildBlock();
for (const word of ['公开铜扣','未辨明的异常迹象','公开暗线']) assert.ok(ladder.includes(word), word);
for (const word of ['私密暗线','暗线真名','匿名暗线真名','私密来路','私密伏笔']) assert.ok(!ladder.includes(word), word);
F.setSettings({ maxItems: 1 });
assert.match(F.buildBlock(), /公开伏笔/);
assert.doesNotMatch(F.buildBlock(), /私密伏笔/);
assert.equal(writes, beforeRead);

const belief = { id: 'a', about: '钥匙', belief: '钥匙在井里', truth: 'known-false' };
assert.equal(M.assert(belief).reason, 'asserted');
assert.equal(M.cost({ ...belief, what: '白跑一趟' }).reason, 'cost-recorded');
reject(() => M.correct({ ...belief, about: '无此信念', evidence: '见证' }), 'belief-not-found');
reject(() => M.cost({ ...belief, about: '无此信念', what: '白跑' }), 'belief-not-found');
M.setSettings({ enabled: false });
reject(() => M.correct({ ...belief, evidence: '凭证' }), 'disabled');
reject(() => M.cost({ ...belief, what: '白跑' }), 'disabled');
reject(() => M.plant({ factKey: 'registered' }), 'disabled');
M.setSettings({ enabled: true });
assert.equal(M.correct({ ...belief, evidence: '凭证' }).priorCosts, 1);
assert.equal(state.actors.a.misbeliefs[0].costs[0].undone, false);
reject(() => M.correct({ ...belief, evidence: '重复纠正' }), 'belief-not-found');
reject(() => M.plant({ content: '未经登记' }), 'missing-fields');
reject(() => M.plant({ factKey: 'unknown' }), 'unknown-fact');
R.setSettings({ enabled: false });
reject(() => M.plant({ factKey: 'registered' }), 'disabled');
R.setSettings({ enabled: true });
deny = true;
reject(() => M.plant({ factKey: 'registered' }), 'write-failed');
reject(() => M.assert(belief), 'write-failed');
reject(() => M.cost({ ...belief, what: '被拒' }), 'write-failed');
deny = false;
assert.equal(M.plant({ factKey: 'registered' }).chain, 'rm_registered');
assert.equal(state.rumor.chains[0].factValue, '钥匙已登记');
reject(() => M.plant({ factKey: 'registered' }), 'exists');

reject(() => D.mark({ id: 'hidden', state: '已介入' }), 'hidden-leak');
reject(() => D.mark({ id: 'absent', state: '已介入' }), 'entry-missing');
reject(() => D.mark({ id: 'missed', state: '已介入', evidence: ' ' }), 'no-evidence');
D.setSettings({ enabled: false });
reject(() => D.mark({ id: 'missed', state: '已介入', evidence: '凭证' }), 'disabled');
D.setSettings({ enabled: true });
assert.equal(D.mark({ id: 'missed', state: '已介入', evidence: '新凭证' }).reason, 'marked');
assert.equal(state.currents.find(x => x.id === 'missed').stage, '进行中');

const scene = { scene: '私密场名', place: '私密地点', who: ['私密人名'], knows: ['事实甲'] };
deny = true;
reject(() => I.open(scene), 'write-failed');
deny = false;
const opened = I.open(scene), id = opened.id;
assert.equal(opened.reason, 'opened');
reject(() => I.line({ id, text: '喃喃自语', facts: ['事实乙'] }), 'leak');
assert.equal(I.line({ id, text: '私密末句', facts: ['事实甲'] }).reason, 'lined');
assert.equal(I.buildBlock(), '');
I.setSettings({ enabled: false });
reject(() => I.close({ id }), 'disabled');
I.setSettings({ enabled: true });
deny = true;
reject(() => I.close({ id }), 'write-failed');
deny = false;
assert.equal(I.close({ id }).reason, 'closed');
assert.match(I.buildBlock(), /有场外插曲已结束/);
assert.doesNotMatch(I.buildBlock(), /私密|事实甲/);
assert.equal(state.chronicle.find(x => x.id === id).lines[0].text, '私密末句');
console.log('wave5 knowledge and write boundaries: pass');