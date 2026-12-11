'use strict';
/**
 * V40 EXV40-09 专项锁（v2.654.0）
 *   `thread-drop-reason`：降级必须带理由码；码表是**唯一真源**，`thread-sprout.drop()` 直连它。
 *
 * 关注四件事：**缺码拒收、未知码拒收、没有兜底码、旧账不补写**。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

function ctxOf(state, opt) {
  const o = opt || {};
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: () => 1700000000000 };
  WA.evolution = { roundOf: () => 9 };
  if (!o.noStore) {
    WA.store = {
      get: () => state,
      transact: (fn) => { const r = fn(state); return { ok: true, result: r }; }
    };
  }
  vm.createContext(ctx);
  vm.runInContext(source('engines/thread-drop-reason.js'), ctx, { filename: 'engines/thread-drop-reason.js' });
  if (o.withSprout) vm.runInContext(source('engines/thread-sprout.js'), ctx, { filename: 'engines/thread-sprout.js' });
  return ctx;
}

const st = { currents: [
  { id: 's1', kind: 'seed', title: '后巷的药箱', stage: '噪点', dropReason: 'no-traction', at: 100 },
  { id: 's2', kind: 'seed', title: '河边的空船', stage: '噪点', at: 200 },            // 没记理由
  { id: 's3', kind: 'seed', title: '庙里的灯', stage: '噪点', dropReason: 'bored', at: 300 }, // 码不在表里
  { id: 's4', kind: 'seed', title: '还在跟的线', stage: '进行中', at: 400 }
] };
const A = ctxOf(st);
const R = A.WorldAxis.threadDropReason;

// ── A 码表 ──
a(R.VERSION === '2.654.0', 'A1 版本 2.654.0');
a(R.ORDER.length === 4, 'A2 四个码（不是三个，也不是五个）');
a(R.ORDER.join(',') === 'no-traction,superseded,expired,player-declined', 'A3 码表与顺序确定');
a(!('other' in R.CODES) && !('misc' in R.CODES), 'A4 没有兜底码（不许用 other 收一切）');
a(R.label('expired').indexOf('过期') >= 0, 'A5 label 给中文说法');

// ── B check() ──
a(R.check('no-traction').ok === true && R.check('no-traction').code === 'no-traction', 'B1 已知码放行');
a(R.check('no-traction').cn.length > 0, 'B2 放行时带中文说法（面板可直接用）');
const miss = R.check('');
a(miss.ok === false && miss.reason === 'missing-reason', 'B3 空码 ⇒ missing-reason');
a(miss.allowed.length === 4, 'B4 拒收时把可选码一并回传（不让人猜）');
const unk = R.check('bored');
a(unk.ok === false && unk.reason === 'unknown-code' && unk.got === 'bored', 'B5 未知码 ⇒ unknown-code（不复用兜底）');
a(R.check('other').ok === false, 'B6 `other` 被拒（兜底码不存在这件事本身要被钉住）');
a(R.check(null).ok === false && R.check(undefined).ok === false, 'B7 null/undefined 都是 missing-reason');

// ── C 盘点 ──
const rb = R.build({});
a(rb.ok === true, 'C1 build ok');
a(rb.counts.dropped === 3, 'C2 只数降级成噪点的（还在跟的那条不算）');
a(rb.counts.recorded === 1, 'C3 记了理由且码合法：1 条');
a(rb.counts.unrecorded === 1, 'C4 降级了但没记理由：1 条');
a(rb.counts.unknownCode === 1, 'C5 记了码但不在表里：1 条');
const row = function (k) { return (rb.rows || []).filter(function (x) { return x.lineKey === k; })[0] || null; };
a(row('sprout:s1') && row('sprout:s1').codeKnown === true, 'C6 合法码逐条标 known');
a(row('sprout:s2') && row('sprout:s2').dropReason === null && row('sprout:s2').why.indexOf('没带理由码') >= 0,
  'C7 没记理由的逐条说明（不按标题反推一个补上）');
a(row('sprout:s3') && row('sprout:s3').codeKnown === false && row('sprout:s3').why.indexOf('不在码表') >= 0,
  'C8 非法码逐条点名');
a(rb.byCode['no-traction'] === 1, 'C9 byCode 分档计数');

// ── D 有界 / 缺席 / 读不到 ──
const rg = R.build({ cap: 1 });
a(rg.rows.length === 1 && rg.truncated === true && rg.hidden === 2, 'D1 cap 截断如实报');
const D = ctxOf({});
const rd = D.WorldAxis.threadDropReason.build({});
a(rd.ok === true && rd.counts.dropped === 0 && rd.absent.length === 1, 'D2 currents 不在 ⇒ 零条 + 缺席点名');
a(rd.absent[0].why.indexOf('不是「读不到」') >= 0, 'D3 缺席理由写明不是读不到');
const E = ctxOf(st, { noStore: true });
const re = E.WorldAxis.threadDropReason.build({});
a(re.ok === false && re.reason === 'store-absent', 'D4 读不到世界快照 ⇒ store-absent');

// ── F 零写（本模块自己） ──
const F = ctxOf(JSON.parse(JSON.stringify(st)));
const before = JSON.stringify(F.WorldAxis.store.get());
F.WorldAxis.threadDropReason.build({});
F.WorldAxis.threadDropReason.check('expired');
a(JSON.stringify(F.WorldAxis.store.get()) === before, 'F1 build/check 零写：store 快照逐字不变');
const code = source('engines/thread-drop-reason.js').replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n');
a(code.indexOf('transact') < 0, 'F2 源码（剥注释）零 transact');
a(code.indexOf('Date.now') < 0, 'F3 源码（剥注释）不落 Date.now');

// ── G 真拒收：接到 thread-sprout.drop 上 ──
const G = ctxOf({ currents: [{ id: 'g1', kind: 'seed', title: '测试线', hook: '钩子', stage: '候选', born: 1, at: 1 }] }, { withSprout: true });
const S = G.WorldAxis.threadSprout;
const g1 = S.drop({ id: 'g1', force: true });
a(g1.ok === false && g1.reason === 'missing-drop-reason', 'G1 不带理由码 ⇒ 拒收 missing-drop-reason');
a(Array.isArray(g1.allowed) && g1.allowed.length === 4, 'G2 拒收时回传可选码');
const g2 = S.drop({ id: 'g1', force: true, reason: 'bored' });
a(g2.ok === false && g2.reason === 'unknown-drop-reason', 'G3 未知码 ⇒ 拒收 unknown-drop-reason');
a(G.WorldAxis.store.get().currents[0].stage === '候选', 'G4 两次拒收都没改到记录（拒收就是真不写）');
const g3 = S.drop({ id: 'g1', force: true, reason: 'expired' });
a(g3.ok === true && g3.reason === 'dropped' && g3.dropReason === 'expired', 'G5 带合法码 ⇒ dropped 并回显码');
const rec = G.WorldAxis.store.get().currents[0];
a(rec.stage === '噪点' && rec.dropReason === 'expired', 'G6 码随同一次写落盘（记录上有 dropReason）');
a(typeof rec.droppedAt === 'number' && rec.dropRound === 9, 'G7 落盘同时留时间与轮次（可回看「哪一轮放下的」）');
const G2 = ctxOf({ currents: [{ id: 'g2', kind: 'seed', title: 'x', hook: 'h', stage: '候选', born: 1, at: 1 }] }, { withSprout: true });
// 拆掉码表：drop 必须拒收（没有可信码表就不放行）
delete G2.WorldAxis.threadDropReason;
const g4 = G2.WorldAxis.threadSprout.drop({ id: 'g2', force: true, reason: 'expired' });
a(g4.ok === false && g4.reason === 'reason-table-absent', 'G8 码表缺席 ⇒ 拒收（拒收必须有可信码表）');

// ── H 单一真源：sprout 里不许出现第二份码表 ──
const sproutSrc = source('engines/thread-sprout.js');
a(sproutSrc.indexOf('no-traction') < 0 && sproutSrc.indexOf('player-declined') < 0,
  'H1 thread-sprout 源码里没有码字面（码表只有 thread-drop-reason 一份）');
a(sproutSrc.indexOf('WA.threadDropReason') >= 0, 'H2 drop 显式读那张表');

// ── I 装载次序与接线 ──
const idx = source('index.js'), run = source('tests/run.js'), table = source('engines/tool-diag-tables.js');
a(idx.indexOf("'engines/thread-drop-reason.js'") >= 0, 'I1 index.js 已登记');
a(run.indexOf("'engines/thread-drop-reason.js'") >= 0, 'I2 tests/run.js 已登记');
a(table.indexOf("'engines/thread-drop-reason.js': 'threadDropReason'") >= 0, 'I3 tool-diag 已登记');
const iP = idx.indexOf("'engines/thread-drop-reason.js'"), iS = idx.indexOf("'engines/thread-sprout.js'");
a(iP >= 0 && iS >= 0 && iP < iS, 'I4 LOAD_ORDER 里码表排在 sprout 之前（drop 才读得到）');
const rP = run.indexOf("'engines/thread-drop-reason.js'"), rS = run.indexOf("'engines/thread-sprout.js'");
a(rP >= 0 && rS >= 0 && rP < rS, 'I5 tests/run.js 的 LOAD 同序');

console.log('V40 EXV40-09: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);