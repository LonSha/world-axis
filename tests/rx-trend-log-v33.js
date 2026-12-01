'use strict';
require('./mock');
const assert = require('node:assert/strict');
const { fresh } = require('./ui-gate-sync');
const json = x => JSON.stringify(x);
(async function () {
  const w = fresh().WA;
  w.store.init();
  const node = w.workflow.list('after').find(n => n.id === 'rxTrendLog.tick');
  assert.ok(node && node.enabled);
  let round = 1;
  w.evolution.roundOf = () => round;
  const units = w.rxCraftBrief.UNITS;
  assert.equal(units.length, 36);
  let sampled = false;
  for (const [i, ns] of units.entries()) w[ns].view = () => ({ ring: sampled ? [
    { round: round - 1, chatId: w.store.chatId(), band: ['ok', 'watch', 'alarm'][i % 3] },
    { round: null, band: 'alarm' },
    { round: round - 1, chatId: 'another-chat', band: 'alarm' }
  ] : [{ round: null, band: 'alarm' }] });
  assert.equal((await node.run()).changed, true);
  assert.equal(w.rxTrendLog.view().rows[0].missing, 36);
  assert.match(w.panelWorldPulse.worldPulseBlock(), /第 0 轮：缺测/);
  sampled = true;
  assert.equal((await node.run()).changed, true);
  assert.equal((await node.run()).changed, false);
  let first = w.rxTrendLog.view().rows[0];
  assert.deepEqual([first.round, first.ok, first.watch, first.alarm], [0, 12, 12, 12]);
  delete first.bands[units[0]];
  assert.equal(w.rxTrendLog.view().rows[0].bands[units[0]], 'ok');
  for (round = 2; round <= 202; round++) assert.equal((await node.run()).ok, true);
  const raw = json(w.store.get());
  const saved = JSON.parse(raw).rxTrendLog;
  assert.equal(Object.keys(saved.items).length, 200);
  assert.ok(Buffer.byteLength(json(saved)) < 240000);
  assert.equal(w.rxTrendLog.view().rows[0].round, 2);
  const rebooted = fresh().WA;
  rebooted.store.init();
  rebooted.store.restore(JSON.parse(raw));
  assert.equal(json(rebooted.rxTrendLog.view()), json(w.rxTrendLog.view()));
  const html = rebooted.panelWorldPulse.worldPulseBlock();
  assert.match(html, /近 8 轮文风曲线/);
  assert.match(html, /第 201 轮：12 项要改、12 项提醒、12 项正常/);
  assert.match(html, /最近两轮文风对照/);
  assert.match(html, /第 200 轮<\/th><th>第 201 轮/);
  console.log('RX-TREND-LOG-V33: pass');
})().catch(e => { console.log(e.stack); process.exitCode = 1; });
