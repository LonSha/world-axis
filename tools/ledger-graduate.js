#!/usr/bin/env node
'use strict';
// Graduate only live exports with code-backed references in other product files.
const fs = require('fs');
const path = require('path');
const inventory = require('../tests/inventory');
const gate = require('../tests/dead-export-gate');
const nsGate = require('../tests/module-cycle-gate');
const root = path.resolve(__dirname, '..');
function main(write) {
  const old = gate.loadLedger();
  const result = inventory.collect();
  const dead = new Set(result.dead.map(gate.keyOf));
  const zeroNs = new Set((nsGate.audit().deadNs || []).map(x => x.ns));
  const providers = gate.nsToFile();
  const refs = new Map();
  for (const file of inventory.PRODUCT_FILES) {
    const found = gate.refCountIn(fs.readFileSync(path.join(root, file), 'utf8'));
    for (const key of Object.keys(found)) {
      const ns = key.split('.')[0];
      if (!Object.hasOwn(old.dead, key) || file === providers[ns] || zeroNs.has(ns) || dead.has(key)) continue;
      if (!refs.has(key)) refs.set(key, []);
      refs.get(key).push(file);
    }
  }
  const gone = [...refs].sort((a, b) => a[0].localeCompare(b[0]));
  for (const [key, consumers] of gone) console.log(key + ' <- ' + consumers.join(', '));
  console.log('dead ' + Object.keys(old.dead).length + ' -> ' + (Object.keys(old.dead).length - gone.length) + (write ? '' : ' (dry-run)'));
  if (!write || !gone.length) return;
  for (const [key] of gone) delete old.dead[key];
  const note = gone.map(([key, consumers]) => key + ' ← ' + consumers.join(', ')).join('; ');
  old._note += ' V33 OP4: ' + note + '. 复算：node tools/ledger-graduate.js（只读预览；--write 仅销有产品引用的账项）。';
  const temp = gate.LEDGER_PATH + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(old, null, 2) + String.fromCharCode(10), { flag: 'wx' });
  try { fs.renameSync(temp, gate.LEDGER_PATH); } finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
}
if (process.argv.slice(2).every(a => a === '--write')) main(process.argv.includes('--write'));
else { console.error('usage: node tools/ledger-graduate.js [--write]'); process.exitCode = 2; }
