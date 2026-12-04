'use strict';
const fs = require('fs');
const path = require('path');
const FILE = 'completed-sections.jsonl';

function recorder(task) {
  const file = path.join(task, FILE);
  let active = null;
  let ordinal = 0;
  function complete(pass, fail, failures) {
    if (!active) return;
    const row = { ordinal: ordinal + 1, name: active.name, pass: pass - active.pass,
      fail: fail - active.fail, failures: failures.slice(active.failures) };
    fs.appendFileSync(file, JSON.stringify(row) + String.fromCharCode(10), { mode: 0o600 });
    ordinal++;
    active = null;
  }
  return {
    complete,
    start(name, pass, fail, failures) {
      complete(pass, fail, failures);
      active = { name, pass, fail, failures: failures.length };
    }
  };
}

function completed(task) {
  let text;
  try { text = fs.readFileSync(path.join(task, FILE), 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  // A worker killed during append may leave a partial final line.
  return text.split(String.fromCharCode(10)).slice(0, -1).map((line, i) => {
    const row = JSON.parse(line);
    if (row.ordinal !== i + 1 || typeof row.name !== 'string') throw Error('Invalid section journal');
    return row;
  });
}

function interruptionProgress(text, rows) {
  const titles = text.match(/^■ .*$/gm) || [];
  const last = titles.length ? titles[titles.length - 1].slice(2) : '(尚未进入任何 section)';
  return '跑到「' + last + '」· 已完成节 ' + rows.length + ' · 日志可见标题 ' + titles.length;
}

// Only audited read-only checks may be replayed. Shared suite state is rebuilt normally.
const REPLAYABLE = './readings-v2106.js:runAll';
function readReplay(task) {
  try {
    const value = JSON.parse(fs.readFileSync(path.join(task, 'readings-replay.json'), 'utf8'));
    if (value.key !== REPLAYABLE || !Array.isArray(value.rows) || !value.rows.length ||
        value.rows.some(r => !Array.isArray(r) || r.length !== 3 || typeof r[0] !== 'boolean' ||
          typeof r[1] !== 'string' || (r[2] !== null && typeof r[2] !== 'string'))) {
      throw Error('Invalid readings replay');
    }
    return value.rows;
  } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
function saveReplay(task, rows) {
  const file = path.join(task, 'readings-replay.json');
  fs.writeFileSync(file + '.tmp', JSON.stringify({key: REPLAYABLE, rows}), {flag:'wx', mode:0o600});
  fs.renameSync(file + '.tmp', file);
}
module.exports = { recorder, completed, interruptionProgress, readReplay, saveReplay, REPLAYABLE };
