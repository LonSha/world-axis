#!/usr/bin/env node
'use strict';
/**
 * WorldAxis tests/late-fail-v2670.js (v2.670.0 / R389) — 工作流「迟到失败」专锁
 *
 * ── 它治什么 ─────────────────────────────────────────────────────
 *   after 链里有一部分节点是「只发起、不等结果」（`backstage.simulate` 是其中之一）：
 *   节点返回的那一刻，401 / 没拿到结果 / 存盘被拒都还没发生，于是 `run()` 只能记 ok。
 *   后果不是报错，而是**账上一片绿**：健康分满分、tool-diag 无报错节点、巡视看不见，
 *   而玩家那一轮的世界推演其实什么也没写成。这正是「401 之后还在报成功」的那一层。
 *
 * ── 为什么不是「改成 await」 ─────────────────────────────────────
 *   after 链的次序是硬约束：v9-backstage-chain-2295 钉着「第 20 节发起、第 30 节
 *   evolution 跑的时候推演还没回来」。在节点里等结果会把整条链拖死。
 *   所以出口是「落定后补账」：节点拿住返回的 Promise，结果出来若真失败，回工作流层补一笔。
 *
 * ── 口径（三组，两向自证）──────────────────────────────────────
 *   A 补账生效：401 ⇒ 台账多一笔、点名 backstage.simulate、带原因、errors/lastStatus 补成 error
 *   B 不误报：成功路径不补账；设计内跳过（auto-off 等）不补账；count 不重复计
 *   C 边界：未登记 id 拒收 unknown-node；resetHistory 一并清空补的账
 */
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const { load } = require('./v8-harness');

let pass = 0, fail = 0;
function a(ok, msg) { if (ok) pass++; else { fail++; console.log('  ✗ ' + msg); } }

(async function () {
  const W = load();
  W.__testContext.AbortController = AbortController;
  W.store.transact(d => { d.currents = []; });
  const cfg = W.backstage.getSettings();
  W.backstage.setSettings(Object.assign({}, cfg, { autoSimulate: true, simulationMode: 'auto' }));

  // ── A. 401 ⇒ 补一笔 ──────────────────────────────────────────────
  W.backstage._runInference = async () => { const e = new Error('401 Unauthorized'); e.status = 401; throw e; };
  // 走真链路：只让 after 链跑 backstage.simulate 这一个节点（其它节点与本锁无关）
  const list = W.workflow.list;
  W.workflow.list = function (chain) {
    const r = list.call(W.workflow, chain);
    return chain === 'after' ? r.filter(n => n.id === 'backstage.simulate') : r;
  };
  const f0 = W.workflow.fails(50).tracked;
  await W.workflow.run('after', {});
  await new Promise(r => setTimeout(r, 150));
  W.workflow.list = list;
  const f1 = W.workflow.fails(50);
  a(f1.tracked === f0 + 1, 'A1 401 ⇒ 台账多一笔（' + f0 + ' → ' + f1.tracked + '）');
  a(f1.items[0] && f1.items[0].id === 'backstage.simulate', 'A2 台账点名 backstage.simulate');
  a(f1.items[0] && /HTTP 401/.test(f1.items[0].msg), 'A3 台账带 401 原因（实 ' + (f1.items[0] && f1.items[0].msg) + '）');
  const st = W.workflow.stats(200).nodes.find(n => n.id === 'backstage.simulate');
  a(st && st.count === 1, 'A4 count 不重复计（节点只执行一次，实 ' + (st && st.count) + '）');
  a(st && st.errors === 1, 'A5 errors 补到 1（实 ' + (st && st.errors) + '）');
  a(st && st.lastStatus === 'error', 'A6 lastStatus 补成 error（实 ' + (st && st.lastStatus) + '）');
  const m1 = W.store.maintain({});
  a((m1.signals.wfFailNodes || []).indexOf('backstage.simulate') >= 0,
    'A7 巡视透出本轮新增失败（实 ' + (m1.signals.wfFailNodes || []).join(',') + '）');
  const iss = (m1.issues || []).find(i => i.key === 'engine.workflow');
  a(!!iss, 'A8 产 engine.workflow 议题（健康分不假绿）');

  // ── B. 不误报 ────────────────────────────────────────────────────
  W.backstage._runInference = async () => ({});
  const f2 = W.workflow.fails(50).tracked;
  await W.workflow.list('after').find(n => n.id === 'backstage.simulate').run({});
  await new Promise(r => setTimeout(r, 150));
  a(W.workflow.fails(50).tracked === f2, 'B1 成功路径不补账');
  W.backstage.setSettings(Object.assign({}, W.backstage.getSettings(), { autoSimulate: false }));
  const f3 = W.workflow.fails(50).tracked;
  await W.workflow.list('after').find(n => n.id === 'backstage.simulate').run({});
  await new Promise(r => setTimeout(r, 150));
  a(W.workflow.fails(50).tracked === f3, 'B2 auto-off（设计内跳过）不补账');

  // ── C. 边界 ──────────────────────────────────────────────────────
  a(W.workflow.lateFail('__no_such_node__', 'x').reason === 'unknown-node', 'C1 未登记节点拒收 unknown-node');
  a(typeof W.workflow.lateFail === 'function', 'C2 workflow.lateFail 已导出');
  // 两向：真登记节点可补账（否则 C1 的拒收只是恒真）
  W.workflow.register({ id: '__latefail_probe__', chain: 'probe', order: 1, label: '探针', async run() {} });
  const before = W.workflow.fails(50).tracked;
  a(W.workflow.lateFail('__latefail_probe__', 'probe-boom').ok === true, 'C3 已登记节点可补账（两向自证）');
  a(W.workflow.fails(50).tracked === before + 1, 'C4 补账真进台账');
  W.workflow.unregister('__latefail_probe__');
  W.workflow.resetHistory();
  a(W.workflow.fails(50).tracked === 0, 'C5 resetHistory 一并清空补的账');

  // ── D. 静态：节点未改成 await（after 链次序是硬约束）──────────────
  const bs = fs.readFileSync(path.join(BASE, 'engines/backstage.js'), 'utf8');
  a(bs.indexOf("await WA.backstage.requestSimulate") < 0, 'D1 节点未 await 推演结果（不拖死 after 链）');
  a(bs.indexOf('WA.workflow.lateFail(') >= 0, 'D2 节点已接迟到补账出口');
  const wf = fs.readFileSync(path.join(BASE, 'core/workflow.js'), 'utf8');
  a(wf.indexOf('function recLateFail(') >= 0, 'D3 补账与 recFail 同一本台账（recLateFail 在位）');
  a(wf.indexOf('lateFail(id, msg)') >= 0, 'D4 公开出口单一写点');

  console.log('late-fail-v2670: ' + pass + ' pass / ' + fail + ' fail');
  process.exitCode = fail ? 1 : 0;
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
