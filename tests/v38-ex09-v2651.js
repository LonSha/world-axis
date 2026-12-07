#!/usr/bin/env node
// WorldAxis tests/v38-ex09-v2651.js (v2.651.0) — EXV38-09 聚散 / 征用写口专锁
//   咬三件事：① 自己改 store（复制写逻辑）；② 截断不报；③ 疏散猜一个增量。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/assemble-write.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
console.log('=== v38-ex09-v2651: EXV38-09 聚散 / 征用写口 ===');

a(SRC.indexOf('WA.assembleWrite') >= 0, 'A1: 自述命名空间 WA.assembleWrite');
a(SRC.indexOf("registerModule('engines/assemble-write.js'") >= 0, 'A2: 尾部 registerModule');
a(SRC.indexOf('transact(') < 0 && SRC.indexOf('draft.') < 0, 'A3: 零 transact / 零 draft（写全部转发 owner）');
a(IDX.indexOf("'engines/assemble-write.js'") >= 0 && RUN.indexOf("'engines/assemble-write.js'") >= 0
  && DIAG.indexOf("'engines/assemble-write.js': 'assembleWrite'") >= 0, 'A4: 三处装载登记齐');

function mk(src, opt) {
  const o = opt || {};
  const calls = { set: [], quell: [], withdraw: [] };
  const WA = {
    registerModule: function () {},
    settingsBus: { read: function () { return o.settings || {}; }, normalize: function (r, v) { return Object.assign({}, v); }, saveOrThrow: function () {} },
    store: { get: function () { return Object.freeze(o.data || { mobStampede: { places: { 广场: { crowdCount: 20 } } } }); } },
    __settingsRegs: []
  };
  if (o.crowd !== null) {
    WA.mobStampede = {
      setCrowdDensity: function (p, n) { calls.set.push([p, n]); if (o.setThrows) throw new Error('boom'); if (o.setReason) return { ok: false, refusal: o.setReason }; return { ok: true, placeId: p, crowdCount: n }; },
      quellMob: function (p, m) { calls.quell.push([p, m]); return { ok: true }; }
    };
  }
  if (o.cap !== null) WA.capacityRead = { view: function (p) { return o.cap === undefined ? { ok: true, cap: 50 } : { ok: true, cap: o.cap }; } };
  if (o.env !== null) WA.envCapacity = { withdraw: function (id, amt) { calls.withdraw.push([id, amt]); if (o.envReason) return { ok: false, reason: o.envReason }; return { ok: true, stock: 1 }; } };
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array, Math: Math, String: String, Number: Number, isFinite: isFinite };
  vm.createContext(ctx); vm.runInContext(src, ctx, { filename: REL });
  return { WA: WA, calls: calls };
}
const safe = function (f) { try { return f(); } catch (e) { return { threw: String(e && e.message) }; } };

{
  const E = mk(SRC);
  const r = E.WA.assembleWrite.assemble({ placeId: '广场', add: 10 });
  a(r.ok === true && r.before === 20 && r.after === 30 && r.capped === false, 'D1: 聚众 = 当前 20 + 10 ⇒ 30（before/after 都报）');
  a(E.calls.set.length === 1 && E.calls.set[0][1] === 30, 'D2: 写落在 owner（setCrowdDensity 收到 30）');
}
{
  const E = mk(SRC, { cap: 25 });
  const r = E.WA.assembleWrite.assemble({ placeId: '广场', add: 100 });
  a(r.ok === true && r.after === 25 && r.capped === true && r.cap === 25, 'D3: 超上限 ⇒ 截到 25 并 capped 如实报');
  a(String(r.hint).indexOf('只来了 25 人') >= 0, 'D4: 截断时说「只来了多少」（不让人以为没传到）');
}
{
  const E = mk(SRC);
  const r = E.WA.assembleWrite.assemble({ placeId: '广场', add: 0 });
  a(r.ok === false && r.reason === 'bad-amount', 'D5: 加 0 人 ⇒ bad-amount（不假装成功）');
  const r2 = E.WA.assembleWrite.assemble({ add: 5 });
  a(r2.ok === false && r2.reason === 'missing-place', 'D6: 不写去哪儿 ⇒ missing-place');
}
{
  const E = mk(SRC);
  const r = E.WA.assembleWrite.disperse({ placeId: '广场', to: 5, quell: true });
  a(r.ok === true && r.after === 5 && r.quelled === true, 'D7: 疏散按目标人数落盘，并可同时压下骚动');
  a(E.calls.quell.length === 1, 'D8: quell 真调了 owner 的 quellMob');
  const r2 = E.WA.assembleWrite.disperse({ placeId: '广场' });
  a(r2.ok === false && r2.reason === 'missing-target', 'D9: 不给目标人数 ⇒ missing-target（不猜「散一半」）');
}
{
  const E = mk(SRC);
  const r = E.WA.assembleWrite.requisition({ resourceId: 'grain', amount: 3 });
  a(r.ok === true && r.reason === 'requisitioned' && E.calls.withdraw.length === 1, 'D10: 征用转发 owner 的 withdraw');
}
{
  const E = mk(SRC, { crowd: null });
  const r = E.WA.assembleWrite.assemble({ placeId: '广场', add: 5 });
  a(r.ok === false && r.reason === 'owner-absent' && r.file === 'engines/mob-stampede.js', 'D11: owner 缺席 ⇒ 点名文件');
  a(E.WA.assembleWrite.view().wired.crowd === false, 'D12: view 如实报 crowd 未接上');
}
{
  const E = mk(SRC);
  const r = safe(function () { return E.WA.assembleWrite.assemble({ placeId: '广场', add: 1 }); });
  a(!r.threw && r.ok === true, 'D13: store 快照被 freeze 也能跑通 —— 本模块自己不写 store');
}
function cut(src, from, to, tag) { const n = src.split(from).length - 1; a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次'); return src.split(from).join(to); }
function cappedOf(src) { const E = mk(src, { cap: 25 }); const r = safe(function () { return E.WA.assembleWrite.assemble({ placeId: '广场', add: 100 }); }); return r.threw ? 'threw' : r.capped; }
{
  const s = cut(SRC, 'if (cap !== null && cap > 0 && after > cap) { after = cap; capped = true; }', '/* 不截断 */', 'cap');
  a(cappedOf(s) === false, 'N1: 不截断也不报 ⇒ capped 恒 false（人会超出场地）→ 判据变红');
  a(cappedOf(SRC) === true, 'N1b: 原版上同款判据为真');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);