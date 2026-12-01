#!/usr/bin/env node
'use strict';
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const host = 'http://127.0.0.1:8000';
const suites = ['tests/v10-ui-pills.js', 'tests/v10-r3-persist-hosted.js'];
function run(file) {
  const p = cp.spawnSync(process.execPath, [file, host], { cwd: root, encoding: 'utf8', timeout: 180000 });
  return { file, at: new Date().toISOString(), code: p.status, signal: p.signal, error: p.error && p.error.code, stdout: p.stdout, stderr: p.stderr };
}
function save(report) {
  const dir = path.join(root, 'docs', 'evidence');
  fs.mkdirSync(dir, { recursive: true });
  const name = 'v33-op9-' + report.at.replace(/[:.]/g, '-') + '.json';
  fs.writeFileSync(path.join(dir, name), JSON.stringify(report, null, 2) + String.fromCharCode(10), { flag: 'wx', mode: 0o600 });
  console.log(report.status.toUpperCase() + ': ' + (report.reason || '两组场景完成') + '；docs/evidence/' + name);
}
(async () => {
  const report = { at: new Date().toISOString(), tier: 'hosted', host, status: 'blocked', suites: [] };
  try {
    const response = await fetch(host, { signal: AbortSignal.timeout(4000), redirect: 'manual' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    await response.body.cancel();
  } catch (e) {
    report.reason = '本机 SillyTavern @8000 不可用：' + (e.cause && e.cause.code || e.message);
    save(report); process.exitCode = 2; return;
  }
  const preflight = run('tools/hosted_smoke.js');
  report.preflight = preflight;
  if (preflight.code !== 0) { report.reason = '真宿主/CDP 冒烟未通过'; save(report); process.exitCode = 2; return; }
  report.suites = suites.map(run);
  const ok = report.suites.every(s => s.code === 0 && (s.stdout || '').split(String.fromCharCode(10)).some(l => l.startsWith('PASS:')));
  report.status = ok ? 'passed' : 'failed';
  if (!ok) report.reason = '至少一组真宿主断言未通过';
  save(report); process.exitCode = ok ? 0 : 1;
})().catch(e => { console.error(e.message); process.exitCode = 1; });
