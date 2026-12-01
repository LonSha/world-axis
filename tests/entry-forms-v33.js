'use strict';
require('./mock');
const assert = require('node:assert/strict');
const w = require('./ui-gate-sync').fresh().WA;
(async () => {
  w.store.init();
  const specs = ['activity.settle', 'collab.settle', 'commission.advance', 'commission.settle', 'operations.settle'];
  const html = w.entryForms.render(String);
  assert.equal((html.match(/<form /g) || []).length, 5);
  for (const id of specs) {
    assert.ok(html.includes(id));
    const [ns, key] = id.split('.');
    const values = id === 'commission.advance' ? [' X ', ' Y '] : [' X '];
    const button = { disabled: false }, output = {};
    const inputs = values.map(value => ({ value }));
    const el = { getAttribute: () => id, querySelector: k => k === 'button' ? button : output, querySelectorAll: () => inputs };
    w.entryForms.bind({ querySelectorAll: () => [el] });
    const event = { preventDefault() {} };
    await el.onsubmit(event);
    assert.match(output.textContent, /未执行（[^）]+）：.*[一-龥]/);
    const original = w[ns][key];
    let calls = 0, release;
    w[ns][key] = (...args) => { calls++; assert.deepEqual(args, values.map(v => v.trim())); return new Promise(r => { release = r; }); };
    const pending = el.onsubmit(event);
    await el.onsubmit(event);
    assert.equal(calls, 1);
    release({ ok: true });
    await pending;
    assert.match(output.textContent, /已提交/);
    inputs[0].value = ' ';
    await el.onsubmit(event);
    assert.equal(calls, 1);
    assert.match(output.textContent, /请填写/);
    w[ns][key] = original;
  }
  console.log('ENTRY-FORMS-V33: pass');
})().catch(e => { console.log(e.stack); process.exitCode = 1; });
