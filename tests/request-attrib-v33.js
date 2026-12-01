'use strict';
// V33 OP3：请求 → 功能归因（engines/request-attrib.js + apiRouter 喂账 + 工具页「本轮请求去哪了」）。
//   完成标志：任意一次请求能读出发起功能、token、耗时。
//   负向：没报功能的记 unattributed（不按通道猜）；usage 缺席记 null 不记 0；失败也记；
//   归因故障不拖垮真调用；产品内每个 apiRouter.call 调用点都报了 feature。
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
require('./mock');
const W = require('./ui-gate-sync').fresh().WA;
W.store.init();
const RA = W.requestAttrib;
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.equal(a, b, m); n++; };

// 假通道 + 假 fetch：按调用顺序回不同的 usage / 失败
W.apiRouter.getChannel = () => ({ baseUrl: 'http://fake', model: 'req-model', apiKey: 'k', temperature: 0.5, maxTokens: 100 });
const replies = [];
global.fetch = async () => {
  const r = replies.shift() || { usage: null };
  if (r.status) return { ok: false, status: r.status, text: async () => 'nope' };
  return { ok: true, json: async () => ({ model: 'resp-model', usage: r.usage, choices: [{ message: { content: '{"a":1}' }, finish_reason: 'stop' }] }) };
};

(async () => {
  RA.clear();
  // A. 成功请求：功能、通道、模型、token、耗时
  replies.push({ usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 } });
  await W.apiRouter.call('digest', [{ role: 'user', content: 'x' }], { json: true, feature: 'memory' });
  let v = RA.view({});
  eq(v.total, 1, 'A1 一次请求记一笔');
  const r0 = v.rows[0];
  eq(r0.feature, 'memory', 'A2 发起功能');
  eq(r0.channel, 'digest', 'A2 通道');
  eq(r0.model, 'resp-model', 'A2 记响应侧模型');
  eq(r0.totalTokens, 150, 'A2 token');
  ok(typeof r0.ms === 'number' && r0.ms >= 0, 'A2 耗时');
  ok(r0.ok === true && r0.error === null, 'A2 结果');

  // B. 同通道不同功能分得开；没报功能 ⇒ unattributed
  replies.push({ usage: { prompt_tokens: 10, completion_tokens: 5 } });
  await W.apiRouter.call('digest', [{ role: 'user', content: 'x' }], { json: true, feature: 'summarizer' });
  replies.push({ usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } });
  await W.apiRouter.call('digest', [{ role: 'user', content: 'x' }], { json: true });
  v = RA.view({});
  const f = name => v.byFeature.find(x => x.feature === name);
  ok(f('memory') && f('summarizer'), 'B1 同在 digest 通道的两个功能分开聚合');
  eq(f('summarizer').tokens, 15, 'B1 没给 total_tokens 时用 prompt + completion');
  ok(f(RA.UNATTRIBUTED) && f(RA.UNATTRIBUTED).calls === 1, 'B2 没报功能 ⇒ unattributed，不按通道猜');

  // C. usage 缺席记 null；失败也记
  replies.push({ usage: null });
  await W.apiRouter.call('observe', [{ role: 'user', content: 'x' }], { json: true, feature: 'opinion' });
  replies.push({ status: 429 });
  await W.apiRouter.call('observe', [{ role: 'user', content: 'x' }], { json: true, feature: 'opinion' }).catch(() => null);
  v = RA.view({});
  const op = v.byFeature.find(x => x.feature === 'opinion');
  eq(op.calls, 2, 'C1 失败请求也记');
  eq(op.errors, 1, 'C1 失败计数');
  eq(op.tokens, null, 'C2 没回 usage ⇒ token 为 null，不记 0');
  eq(v.rows[0].error, 'rate-limit', 'C3 失败类型');
  eq(v.rows[1].totalTokens, null, 'C2 单笔 token 为 null');
  ok(v.rows[1].promptTokens === null && v.rows[1].completionTokens === null, 'C2 prompt / completion 也为 null（不记 0）');

  // D. 归因故障不拖垮真调用
  const keep = RA.record;
  RA.record = () => { throw new Error('boom'); };
  replies.push({ usage: null });
  const out = await W.apiRouter.call('digest', [{ role: 'user', content: 'x' }], { json: true, feature: 'memory' });
  eq(out.a, 1, 'D1 record 抛错时调用照常返回');
  RA.record = keep;

  // E. 有界环 + 关闭时不记
  const REG = W.__settingsRegs.find(x => x.key === 'worldaxis_request_attrib_settings_v1');
  W.settingsBus.saveOrThrow(REG, W.settingsBus.normalize(REG, { enabled: true, maxKeep: 10 }));
  RA.clear();
  for (let i = 0; i < 14; i++) RA.record({ feature: 'f' + i, channel: 'digest', ms: 1 });
  eq(RA.view({}).total, 10, 'E1 环有上界');
  eq(RA.view({}).rows[0].feature, 'f13', 'E1 最新在前，最旧先出');
  W.settingsBus.saveOrThrow(REG, W.settingsBus.normalize(REG, { enabled: false, maxKeep: 60 }));
  eq(RA.record({ feature: 'x', ms: 1 }).reason, 'disabled', 'E2 关闭时不记');

  // F. 工具页「本轮请求去哪了」
  W.settingsBus.saveOrThrow(REG, W.settingsBus.normalize(REG, { enabled: true, maxKeep: 60 }));
  RA.clear();
  ok(W.panelToolsPage.requestAttribCard().includes('还没有发出过模型请求'), 'F1 空态如实说');
  RA.record({ feature: 'memory', channel: 'digest', model: 'm<b>', ms: 12, usage: { total_tokens: 40 } });
  RA.record({ feature: 'polish', channel: 'inference', ms: 30, usage: null });
  const card = W.panelToolsPage.requestAttribCard();
  ok(card.includes('memory') && card.includes('40t') && card.includes('12ms'), 'F2 卡片列出功能、token、耗时');
  ok(card.includes('未回 usage'), 'F2 usage 缺席如实写');
  ok(!card.includes('m<b>'), 'F3 模型名经转义');
  const fold = require('fs').readFileSync(path.join(__dirname, '..', 'ui/panel-fold.js'), 'utf8');
  ok(fold.includes("id: 'reqattrib'"), 'F4 折叠表登记');

  // G. 每个产品调用点都报了 feature（静态扫：apiRouter.call( 之后 12 行内出现 feature:）
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p);
    }
  })(path.join(__dirname, '..', 'engines'));
  ['render', 'ui'].forEach(d => (function walk(x) {
    for (const e of fs.readdirSync(x, { withFileTypes: true })) {
      const p = path.join(x, e.name);
      if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p);
    }
  })(path.join(__dirname, '..', d)));
  const missing = [];
  let sites = 0;
  for (const p of files) {
    const L = fs.readFileSync(p, 'utf8').split('\n');
    L.forEach((line, i) => {
      if (!/apiRouter\.call\(/.test(line) || /^\s*\/\//.test(line)) return;
      if (/function \(ch, msgs, oo\)/.test(line)) return;   // channel-probe 的转发包装：feature 在外层 opts 里
      sites++;
      if (!/feature\s*:/.test(L.slice(i, i + 12).join('\n'))) missing.push(path.relative(path.join(__dirname, '..'), p) + ':' + (i + 1));
    });
  }
  ok(sites >= 18, 'G1 扫到的调用点数（' + sites + '）');
  eq(missing.join(' '), '', 'G2 每个 apiRouter.call 调用点都报了 feature');

  // H. V34 EX7：耗时榜只聚同一轮的请求，取单笔最长（不是把跨轮耗时相加）
RA.clear();
const realRoundOf = W.evolution.roundOf;
let curRound = 11;
W.evolution.roundOf = () => curRound;
RA.record({ feature: 'memory', channel: 'digest', ms: 9, usage: { total_tokens: 10 } });
RA.record({ feature: 'memory', channel: 'digest', ms: 40, usage: { total_tokens: 10 } });
RA.record({ feature: 'polish', channel: 'inference', ms: 25, usage: null });
let vr = RA.view({ round: 11 });
const mem = vr.byFeature.find(x => x.feature === 'memory');
eq(mem.slowMs, 40, 'H1 耗时榜取该功能单笔最长');
eq(mem.slowRound, 11, 'H1 最长那笔带轮次');
eq(vr.singleRound, true, 'H2 指定轮次时结果只含一轮');
curRound = 12;
RA.record({ feature: 'memory', channel: 'digest', ms: 300 });
eq(RA.view({ round: 12 }).byFeature.find(x => x.feature === 'memory').slowMs, 300, 'H3 下一轮单独算');
eq(RA.view({}).byFeature.find(x => x.feature === 'memory').slowMs, 300, 'H4 不带轮次也只取最大单笔（跨轮不相加）');
eq(RA.view({}).singleRound, false, 'H5 跨轮时标出不是单一轮次');
W.evolution.roundOf = realRoundOf;

// I. V34 OP9：账单按调用号归并三处读数 —— token 只算一次，缺 usage 不估算
RA.clear();
if (W.modelReceipt && W.modelReceipt.reset) W.modelReceipt.reset();
if (W.tokenBudget && W.tokenBudget.reset) W.tokenBudget.reset();
replies.push({ usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 } });
await W.apiRouter.call('digest', [{ role: 'user', content: 'x' }], { json: true, feature: 'memory' });
replies.push({ usage: null });
await W.apiRouter.call('observe', [{ role: 'user', content: 'x' }], { json: true, feature: 'opinion' });
const b = RA.bill({});
eq(b.total, 2, 'I1 两次调用两行账单');
const withTok = b.rows.find(x => x.feature === 'memory');
eq(withTok.totalTokens, 120, 'I2 token 只算一次（三处读数是同一份 usage 的副本，不相加）');
eq(withTok.tokenSource, 'modelReceipt', 'I2 以回执为第一读数源');
ok(withTok.sources.join('+') === 'modelReceipt+tokenBudget+requestAttrib', 'I3 标出三个来源都到齐');
const noTok = b.rows.find(x => x.feature === 'opinion');
eq(noTok.totalTokens, null, 'I4 服务端没回 usage ⇒ null，不估算');
ok(noTok.missingTokens === true, 'I4 缺读数如实标出');
eq(b.tokens, 120, 'I5 账单合计只含有读数的那一笔');
eq(b.missingTokens, 1, 'I5 缺读数的笔数如实计数');
const card9 = W.panelToolsPage.requestAttribCard();
ok(card9.includes('耗时榜') && card9.includes('账单'), 'I6 工具页有耗时榜与账单两块');
ok(card9.includes('缺') && card9.includes('modelReceipt'), 'I7 卡片写出缺读数与读数来源');

console.log('REQUEST-ATTRIB-V33: pass（' + n + ' 项）');
})().catch(e => { console.error(e); process.exit(1); });