'use strict';
// index.js owns order. Keep a literal LOAD for legacy tests that extract it without running run.js.
// node tools/production-load.js --check | --write
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

// Accept only the repository's static path arrays. Never execute index.js or count commented paths.
function list(source, name) {
  const re = new RegExp(`^[ \\t]*const ${name} = \\[\\r?\\n([\\s\\S]*?)^[ \\t]*\\];[ \\t]*$`, 'gm');
  const match = re.exec(source);
  if (!match || re.exec(source)) throw new Error(`Missing or ambiguous ${name} declaration`);
  const body = match[1].replace(/\/\/[^\n]*/g, '').trim().replace(/,$/, '');
  const files = body.split(',').map(entry => {
    const m = /^(['"])((?:[\w-]+\/)+[\w.-]+\.js)\1$/.exec(entry.trim());
    if (!m) throw new Error(`Invalid ${name} path: ${entry.trim().slice(0, 80)}`);
    return m[2];
  });
  return { files, start: match.index, end: match.index + match[0].length };
}

function production(source = read('index.js')) {
  // loadScript caches successful paths. First occurrence wins, including across phases.
  const eager = [...new Set(list(source, 'LOAD_ORDER').files)];
  const vault = eager.indexOf('engines/api-vault.js');
  if (vault < 0 || vault >= eager.indexOf('core/api-router.js')) {
    throw new Error('Cold start requires engines/api-vault.js before core/api-router.js in LOAD_ORDER');
  }
  const all = new Set([...eager, ...list(source, 'LAZY_ORDER').files]);
  return { eager, headless: [...all].filter(rel => !rel.startsWith('ui/')) };
}

function verify(actual, expected = production().headless) {
  for (let i = 0; i < Math.max(actual.length, expected.length); i++) {
    if (actual[i] !== expected[i]) {
      throw new Error(`tests/run.js LOAD[${i}] = ${actual[i]}, expected ${expected[i]}; run node tools/production-load.js --write`);
    }
  }
}

function project(run, source) {
  const { start, end } = list(run, 'LOAD');
  const lines = production(source).headless.map(rel => `  '${rel}',`);
  const block = ['const LOAD = [', ...lines, '];'].join(run.includes('\r\n') ? '\r\n' : '\n');
  return run.slice(0, start) + block + run.slice(end);
}

module.exports = { production, verify, project };
if (require.main === module) {
  const mode = process.argv[2] || '--check';
  if (!['--check','--write'].includes(mode)) throw new Error('Use --check or --write');
  const run = read('tests/run.js');
  const next = mode === '--write' ? project(run) : run;
  const files = list(next, 'LOAD').files;
  verify(files);
  if (next !== run) fs.writeFileSync(path.join(root, 'tests/run.js'), next);
  console.log(`production-load: ${files.length} non-UI modules in production order${next !== run ? ' (updated)' : ''}`);
}
