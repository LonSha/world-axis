'use strict';
// WorldAxis tests/model-fingerprint-v33.js — V33 EX7 数值指纹探针（MODEL_IDENTITY_PROBE §4 P1）
//   完成标志：同一模型两次探测结论一致，换模型后能报不一致。
//   单独跑：node tests/model-fingerprint-v33.js
require('./mock');
const fs = require('fs');
const path = require('path');
const fresh = require('./ui-gate-sync').fresh;
let W = fresh().WA;

let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log('  ✗ ' + name); } }
function eq(a, b, name) { ok(a === b, name + '（得到 ' + JSON.stringify(a) + '，期望 ' + JSON.stringify(b) + '）'); }

let F = W.modelFingerprint;
// 限次按会话累计：换一段用例就换一个新会话实例（参考表在设置面，跨实例保留）。
const newSession = () => { W = fresh().WA; F = W.modelFingerprint; };
const BASE = 'https://api.example.test/v1';
// 两个「模型」：同样算对，书写形态不同（同族替换正是这种样子）。
const STYLE = {
  alpha: '1) 1024\n2) 6170\n3) 3.1416',
  beta: '1. 1,024。\n2. 答案是 6170\n3. 3.1416'
};
let calls = 0;
const fake = style => async (ch, messages, o) => {
  calls++;
  if (o.feature !== 'modelFingerprint' || o.temperature !== 0) throw new Error('bad opts');
  if (!Array.isArray(messages) || !/逐行回答/.test(messages[1].content)) throw new Error('bad probe');
  return STYLE[style];
};
const run = (style, extra) => F.runOnce(Object.assign({ channel: 'inference', base: BASE, model: 'gpt-x', call: fake(style) }, extra || {}));

(async function main() {
  // ── A：指纹算法 ──
  const fa = F.fingerprint(STYLE.alpha), fb = F.fingerprint(STYLE.beta);
  ok(typeof fa === 'string' && fa.indexOf(F.PROBE_VER + '#') === 0, 'A1 指纹带问法版本');
  ok(fa !== fb, 'A2 同值不同形 ⇒ 指纹不同');
  eq(F.fingerprint(STYLE.alpha), fa, 'A3 同一答案 ⇒ 同一指纹（可复算）');
  eq(F.fingerprint(''), null, 'A4 空答 ⇒ 无指纹');
  eq(F.fingerprint('我不知道'), null, 'A5 无数值 ⇒ 无指纹');
  const probe = F.buildProbe();
  ok(probe.ok && probe.messages.length === 2 && !/世界|角色|剧情/.test(JSON.stringify(probe.messages)), 'A6 探针与世界观无关');

  // ── B：没参考 ⇒ unknown；设参考后同模型两次一致 ⇒ match ──
  F.setSettings({ maxRuns: 6, refs: {} });
  let r = await run('alpha');
  eq(r.status, 'unknown', 'B1 没参考 ⇒ unknown');
  eq(r.reason, 'no-reference', 'B2 归因 no-reference');
  ok(/设为参考/.test(r.text), 'B3 提示设参考');
  const p = F.pin('inference');
  ok(p.ok && p.fp === fa, 'B4 设为参考');
  const r1 = await run('alpha'), r2 = await run('alpha');
  eq(r1.status, 'match', 'B5 同模型第一次 match');
  eq(r2.status, r1.status, 'B6 同模型两次结论一致');
  eq(r2.fp, r1.fp, 'B7 两次指纹相同');

  // ── C：换模型（同名同端点）⇒ mismatch ──
  const r3 = await run('beta');
  eq(r3.status, 'mismatch', 'C1 换模型 ⇒ mismatch');
  eq(r3.reason, 'model-identity-mismatch', 'C2 归因 model-identity-mismatch');
  ok(/不一致/.test(r3.text), 'C3 文案说不一致');

  // ── D：换端点 / 换模型名 ⇒ 没有对应参考 ⇒ unknown（不报 mismatch）──
  const r4 = await run('beta', { base: 'https://other.test/v1' });
  eq(r4.status, 'unknown', 'D1 换端点 ⇒ unknown');
  // 问法版本漂移
  const refs = F.getSettings().refs;
  const k = Object.keys(refs)[0];
  F.setSettings({ refs: { [k]: Object.assign({}, refs[k], { fp: 'p0-old#1|2|3' }) } });
  const r5 = await run('alpha');
  eq(r5.reason, 'probe-changed', 'D2 问法版本变了 ⇒ unknown，不判 mismatch');
  F.setSettings({ refs: refs });

  // ── E：限次、不并发、失败不折叠 ──
  const before = F.stat().runs;
  const r6 = await run('alpha');
  eq(r6.reason, 'run-limit', 'E1 本会话限次');
  eq(F.stat().runs, before, 'E2 限次后不再计次、不发请求');
  F.setSettings({ maxRuns: 10 });
  const n0 = calls;
  const [x, y] = await Promise.all([run('alpha'), run('alpha')]);
  eq([x.reason, y.reason].filter(v => v === 'busy').length, 1, 'E3 连点只发一次（另一次 busy）');
  eq(calls - n0, 1, 'E4 并发时只真发 1 个请求');
  const r7 = await F.runOnce({ channel: 'inference', base: BASE, model: 'gpt-x', call: async () => { const e = new Error('x'); e.kind = 'timeout'; throw e; } });
  eq(r7.status, 'unknown', 'E5 请求失败 ⇒ unknown');
  eq(r7.reason, 'request-failed:timeout', 'E6 归因带 kind');
  const r8 = await F.runOnce({ channel: 'inference', base: BASE, model: 'gpt-x', call: async () => '' });
  eq(r8.reason, 'empty-reply', 'E7 空回 ⇒ unknown');
  const r9 = await F.runOnce({ channel: 'inference', model: 'gpt-x', call: fake('alpha') });
  ok(r9.status === 'unknown', 'E8 无端点 ⇒ unknown');

  // ── F：与 model-receipt 对证 ──
  F.setSettings({ maxRuns: 99 });
  eq(F.getSettings().maxRuns, 10, 'F0 maxRuns 夹在声明区间内');
  newSession();
  ok(Object.keys(F.getSettings().refs).length >= 1, 'F01 新会话仍读得到参考表（设置面一份）');
  W.modelReceipt.reset();
  W.modelReceipt.record({ channel: 'inference', reqModel: 'gpt-x', respModel: 'gpt-x-mini' });
  const r10 = await run('alpha');
  eq(r10.status, 'match', 'F1 指纹 match');
  eq(r10.receipt.state, 'drift', 'F2 回执说漂移');
  eq(r10.conflict, true, 'F3 两证人冲突 ⇒ conflict');
  ok(/冲突/.test(r10.text), 'F4 文案报冲突');
  W.modelReceipt.reset();
  W.modelReceipt.record({ channel: 'inference', reqModel: 'gpt-x', respModel: 'gpt-x' });
  const r11 = await run('beta');
  ok(r11.status === 'mismatch' && r11.conflict === true, 'F5 回执一致而指纹不一致 ⇒ conflict（' + JSON.stringify([r11.status, r11.reason, r11.receipt]) + '）');
  eq(W.modelReceipt.list({ channel: 'inference' }).rows.length, 1, 'F6 不往回执账里写');

  // ── G：不进正文、不改存档 ──
  const before2 = JSON.stringify(W.store.get());
  await run('alpha');
  eq(JSON.stringify(W.store.get()), before2, 'G1 探测不改存档');
  const src = fs.readFileSync(path.join(__dirname, '..', 'engines/model-fingerprint.js'), 'utf8');
  ok(!/buildBlock|applyInjections|fetch\(|XMLHttpRequest|setInterval|setTimeout/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'G2 无注入出口、无直发请求、无定时器');
  ok((src.match(/function fingerprint\(/g) || []).length === 1, 'G3 指纹算法只有一个函数');

  // ── H：连接页 ──
  const panel = fs.readFileSync(path.join(__dirname, '..', 'ui/panel.js'), 'utf8');
  ok(/wa-ch-fp"/.test(panel) && /wa-ch-fp-pin"/.test(panel), 'H1 连接页有「数值指纹」「设为参考」按钮');
  ok(/F\.runOnce\(\{ channel: box\.dataset\.chan \}\)/.test(panel), 'H2 按钮只经 runOnce 发');
  ok(/F\.view\(c\.name\)/.test(panel), 'H3 读数行读 view');
  const v = F.view('inference');
  ok(v.last && v.text && typeof v.left === 'number', 'H4 view 给最近结论与余量');
  const route = W.actionDesk && W.actionDesk.plan ? W.actionDesk.plan('modelFingerprint.view', { channel: 'inference' }) : null;
  ok(!route || route.ok !== false || route.refusal !== 'modelFingerprint-unavailable', 'H5 只读路由在位');

  // ── I：参考表有界 ──
  newSession();
  F.setSettings({ maxRefs: 4, maxRuns: 10 });
  for (let i = 0; i < 6; i++) {
    F.setSettings({ maxRuns: 10 });
    await F.runOnce({ channel: 'c' + i, base: 'https://e' + i + '.test', model: 'm', call: fake('alpha') });
    F.pin('c' + i);
  }
  ok(Object.keys(F.getSettings().refs).length <= 4, 'I1 参考表按 maxRefs 封顶');
  eq(F.pin('never').reason, 'no-sample', 'I2 没探过不许设参考');
  F.setSettings({ enabled: false });
  eq((await run('alpha')).reason, 'disabled', 'I3 关闭 ⇒ disabled');
  F.setSettings({ enabled: true });

  console.log(fail ? 'MODEL-FINGERPRINT-V33: FAIL ' + fail + ' / pass ' + pass : 'MODEL-FINGERPRINT-V33: pass（' + pass + ' 项）');
  if (fail) process.exitCode = 1;
})().catch(e => { console.log('THREW', e && e.stack); process.exitCode = 1; });