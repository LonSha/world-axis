'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
const panel = source('ui/panel.js');
const people = source('ui/pages/people-page.js');
const table = source('engines/tool-diag-tables.js');
const ledger = JSON.parse(source('tests/ns-consumer-ledger.json'));
const modules = ['memoryEntropy', 'testimonyDrift', 'recordDecay'];
const ids = ['wa-v39-mem-present', 'wa-v39-drift-present', 'wa-v39-record-present', 'wa-v39-drift-id', 'wa-v39-drift-trace', 'wa-v39-drift-out', 'wa-v39-record-id', 'wa-v39-record-medium', 'wa-v39-record-trace', 'wa-v39-record-out'];
for (const ns of modules) a(!ledger.entries[ns], 'ledger: ' + ns + ' is no longer classified as zero-read after OPV39 wiring');
a(panel.includes('WA.memoryEntropy.view()') && !/WA\.memoryEntropy\.decay\(/.test(panel), 'OPV39-01 reads aggregate without advancing stages');
a(people.includes('WA.testimonyDrift.view()') && panel.includes('WA.testimonyDrift.trace(id)'), 'OPV39-02 reads view and trace');
a(panel.includes('WA.recordDecay.view()') && panel.includes('WA.recordDecay.trace(id, medium)') && !/WA\.recordDecay\.read\(/.test(panel), 'OPV39-03 reads existing entries without advancing decay');
for (const id of ids) a(table.includes("'" + id + "'"), 'UI_BINDINGS registers ' + id);
for (const status of ['absent', 'unreadable', 'refused', 'present']) {
  a(panel.includes('wa-v39-mem-' + status), 'memory entropy status: ' + status);
  a(people.includes('wa-v39-drift-' + status), 'testimony drift status: ' + status);
  a(panel.includes('wa-v39-record-' + status), 'record decay status: ' + status);
}
// Execute the memory render path; other pages are checked statically above.
function context(extra) {
  const WA = Object.assign({ store: { get: () => ({ memory: {}, people: {} }) } }, extra || {});
  const ctx = {
    WorldAxis: WA, WA, window: null, document: {}, console, Date, Map, Set, Object, Array, Number, String, Math, isFinite,
    __memQ: '', __memRefKey: null, __v38XD: () => '', VIS_NAMES: [],
    esc: (value) => String(value == null ? '' : value).replace(/[&<>\"']/g, (ch) => ch === String.fromCharCode(34) ? '&' + 'quot;' : ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;' })[ch]),

    _msTs: () => '', _msAudit: () => null, _msRefBadge: () => '', _msRefToggle: () => '', _msFloorText: () => ''
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  return { ctx, WA };
}
a(context().ctx.esc(String.fromCharCode(34) + '<&') === String.fromCharCode(38) + 'quot;&lt;&amp;', 'fixture escapes attribute quotes');
const memFn = panel.slice(panel.indexOf('function renderMemory()'), panel.indexOf('function renderEnemies()'));
function renderMemoryWith(api) {
  const { ctx } = context({
    memoryEntropy: api, store: { get: () => ({ memory: {}, chronicle: [] }) }, memory: { stats: () => null },
    timeline: null, schemaView: null
  });
  vm.runInContext(memFn + ';this.renderMemory=renderMemory;', ctx);
  return ctx.renderMemory();
}
a(renderMemoryWith(null).includes('wa-v39-mem-absent'), 'memory page renders absent state');
a(renderMemoryWith({ view: () => ({ enabled: false, shapeOk: true }) }).includes('wa-v39-mem-refused'), 'memory page renders disabled state distinctly');
a(renderMemoryWith({ view: () => ({ enabled: true, shapeOk: false, shapeNote: 'shape-bad' }) }).includes('wa-v39-mem-unreadable'), 'memory page renders unreadable state distinctly');
a(renderMemoryWith({ view: () => ({ enabled: true, shapeOk: true, count: 2, cap: 10, stages: ['clear'], stageWord: { clear: '记得清楚' }, byStage: { clear: 2 } }) }).includes('wa-v39-mem-present'), 'memory page renders live aggregate');
console.log('OPV39-01..03: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);
