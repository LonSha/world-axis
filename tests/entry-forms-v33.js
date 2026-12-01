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
    // V34 EX9：拒收回执带业务编号（玩家能对上自己填的那一行）
    assert.match(output.textContent, /编号 X 未执行（/);
    const original = w[ns][key];
    let calls = 0, release;
    w[ns][key] = (...args) => { calls++; assert.deepEqual(args, values.map(v => v.trim())); return new Promise(r => { release = r; }); };
    const pending = el.onsubmit(event);
    await el.onsubmit(event);
    assert.equal(calls, 1);
    release({ ok: true });
    await pending;
    assert.match(output.textContent, /已提交/);
    // V34 EX9：成功回执也带编号
    assert.match(output.textContent, /编号 X：已提交/);
    inputs[0].value = ' ';
    await el.onsubmit(event);
    assert.equal(calls, 1);
    assert.match(output.textContent, /请填写/);
    w[ns][key] = original;
  }
  // V34 OP7：业务抛异常后去重锁必须释放（异常 ≠ 正在处理），可以立刻重试并拿到回执。
  {
    const id = 'activity.settle';
    const button = { disabled: false }, output = {};
    const inputs = [{ value: 'R-1' }];
    const el2 = { getAttribute: () => id, querySelector: k => k === 'button' ? button : output, querySelectorAll: () => inputs };
    w.entryForms.bind({ querySelectorAll: () => [el2] });
    const orig = w.activity.settle;
    let calls = 0;
    w.activity.settle = () => { calls += 1; throw new Error('boom'); };
    await el2.onsubmit({ preventDefault() {} });
    assert.match(output.textContent, /编号 R-1 调用异常/);
    assert.equal(button.disabled, false);
    w.activity.settle = () => { calls += 1; return { ok: true }; };
    await el2.onsubmit({ preventDefault() {} });
    assert.equal(calls, 2);
    assert.match(output.textContent, /编号 R-1：已提交/);
    w.activity.settle = orig;
  }

  console.log('ENTRY-FORMS-V33: pass');
})().catch(e => { console.log(e.stack); process.exitCode = 1; });
