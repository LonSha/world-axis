#!/usr/bin/env node
'use strict';
// Compatibility entry: refresh the shared snapshot, never rewrite test source.
const fs = require('fs');
const rd = require('../tests/readings');
const args = process.argv.slice(2);
if (args.some(a => !['--write', '--json', '--check'].includes(a)) ||
    (args.includes('--write') && args.includes('--check'))) throw new Error('Invalid arguments');
const log = console.log;
let live;
try { console.log = () => {}; live = rd.measure(); } finally { console.log = log; }
const previous = fs.existsSync(rd.SNAPSHOT) ? rd.frozen() : {};
const plan = Object.keys(live).filter(k => live[k] !== previous[k])
  .map(field => ({ field, from: previous[field], to: live[field] }));
const write = args.includes('--write');
if (write && plan.length) {
  const tmp = rd.SNAPSHOT + '.' + process.pid + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(live, null, 2) + String.fromCharCode(10), {flag: 'wx'});
    fs.renameSync(tmp, rd.SNAPSHOT);
  } finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
}
const ledgerDrift = rd.snapshotDrift(live, live);
console.log(JSON.stringify({ live, plan, write, ledgerDrift }, null, 2));
if (args.includes('--check') && (plan.length || ledgerDrift.length)) process.exitCode = 1;
