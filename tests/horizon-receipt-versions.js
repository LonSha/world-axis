'use strict';

// Shared with the isolated host interceptor test. Each read inspects final text.
async function matrix(W, prompt) {
  const who = '纸商', other = '过客', place = '渡口纸坊', id = 'evt_ferry_notice';
  const old = '改从北埠装纸', next = '现在改走南埠', belief = '我仍认北埠的旧约';
  const secret = '河堤另有暗渠', failed = '请改西埠', rows = [];
  W.store.transact(d => {
    d.region.currentPlace = place;
    d.chronicle = [{ id, title: secret, horizon: true, recipients: [who, other] }];
    for (const name of [who, other]) d.people['p_' + name] = { name, location: place, status: 'active' };
    d.people.p_纸商.inbox = [
      { ref: id, status: 'received', text: old, receivedAt: 10, at: 95 },
      { ref: id, stage: 'in-transit', text: next, receivedAt: 20, at: 5 },
      { ref: id, stage: 'read', delivered: false, text: failed, receivedAt: 99 }
    ]; return true;
  });
  async function read(label, person, want) {
    const { text, valid, used } = await prompt(person, place);
    const known = [old, next, belief].filter(s => text.includes(s));
    const labels = (!want.includes(next) || text.includes('只知来信如此说）：' + next)) &&
      (!want.includes(belief) || text.includes('待核）：' + belief));
    rows.push({ label, known, used, pass: valid && labels && !text.includes(secret) && !text.includes(failed) && JSON.stringify(known) === JSON.stringify(want) });
  }
  await read('新信在途', who, [old]);
  W.store.transact(d => { d.people.p_纸商.inbox[1].stage = 'received'; return true; });
  await read('两信实收', who, [next]);
  W.store.transact(d => { d.people.p_纸商.inbox.reverse(); return true; });
  await read('数组倒序', who, [next]);
  W.epistemicView.registerBelief(who, id, { summary: belief, source: 'hearsay', certainty: 'tentative' });
  await read('旧判断和新通知', who, [next, belief]);
  await read('同场未收', other, []);
  await read('切回本人', who, [next, belief]);
  return rows;
}
module.exports = matrix;
if (require.main === module) {
  require('./mock.js');
  const W = require('./ui-gate-sync.js').fresh().WA;
  W.store.init();
  matrix(W, who => ({ text: W.antiOmniscience.buildBlock(null, { ok: true, lens: 'limited', persons: [who] }), valid: true }))
    .then(rows => { console.log(JSON.stringify(rows)); if (rows.some(r => !r.pass)) process.exitCode = 1; });
}
