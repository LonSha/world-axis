#!/usr/bin/env node
'use strict';
/**
 * WorldAxis tests/persisted-state-v2670.js (v2.670.0 / R390) — 「存档结果三态」口径专锁
 *
 * ── 它治什么 ─────────────────────────────────────────────────────
 *   事务回执的 `persisted` 是**三态**（`true` 落盘 / `false` 落盘失败 / `null` 批内延迟）。
 *   复核报告第四条指出：`core/commit.js` 一侧如实把它当「还没结论」报了出去，但仓里
 *   消费点存在两种判法，对批内那一格 `null` 结论**恰好相反**：
 *     · `!tx.persisted`（engines/living-world.js 两处）⇒ 读成「落盘失败」，停定时器、报未保存；
 *     · `tx.persisted === false`（floor-settle / backstage / settle-guard）⇒ 读成「没事」。
 *   同一份回执、同一个字段，两个模块给出相反结论 —— 一份读数两个真值，必然有一个是错的。
 *
 * ── 出口 ─────────────────────────────────────────────────────────
 *   把判定收成 `WA.store.persistedState(tx)` 唯一一处（'saved' | 'pending' | 'failed'），
 *   口径：**只有 `false` 是失败**；`null`（批内延迟）与缺字段（嵌套事务随外层）算 `pending`，
 *   要用回执上的 `whenPersisted` 追终局；没提交的事务（`ok:false`）算 `failed`。
 *
 * ── 判据（四组）─────────────────────────────────────────────────
 *   A 三态实测（真跑 store，不造假回执）：批外 saved / 批内 pending / 落盘失败 failed /
 *     未提交 failed / 嵌套 pending；A6 两向自证——旧判法 `!tx.persisted` 与新口径对同一份
 *     批内回执给出相反结论，本锁因此真能抓住那种回归。
 *   B 消费方口径：living-world 两处 / floor-settle / backstage / settle-guard 均改走 store 出处，
 *     旧判法形态已绝迹；行为面——落盘失败仍如实报失败（换判据没把失败放松成成功）。
 *   C 不是死导出：persistedState 有 ≥4 个产品消费方。
 *   D 契约面：出口面冻结串 store 段已显式含 persistedState（新增导出经过确认，不是夹带的）。
 */
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const { load } = require('./v8-harness');

let pass = 0, fail = 0;
function a(ok, msg) { if (ok) pass++; else { fail++; console.log('  ✗ ' + msg); } }
const rd = f => fs.readFileSync(path.join(BASE, f), 'utf8');

(async function () {
  const W = load();
  W.__testContext.AbortController = AbortController;
  const S = tx => W.store.persistedState(tx);

  // ── A. 三态实测 ──────────────────────────────────────────────────
  a(typeof W.store.persistedState === 'function', 'A0 store.persistedState 在导出面上');

  const t1 = W.store.transact(d => { d.meta = d.meta || {}; d.meta.p0 = 1; });
  a(t1.ok === true && t1.persisted === true && S(t1) === 'saved',
    'A1 批外成功 ⇒ persisted:true ⇒ saved（实 ' + t1.persisted + ' / ' + S(t1) + '）');

  let inBatch = null, inState = null;
  await W.store.batch(async () => {
    inBatch = W.store.transact(d => { d.meta = d.meta || {}; d.meta.p0 = 2; });
    inState = S(inBatch);
  });
  a(inBatch && inBatch.persisted === null && inState === 'pending',
    'A2 批内 ⇒ persisted:null ⇒ pending（实 ' + (inBatch && inBatch.persisted) + ' / ' + inState + '）');

  const save = W.store.save;
  let t3 = null;
  W.store.save = function () { return false; };
  try { t3 = W.store.transact(d => { d.meta = d.meta || {}; d.meta.p0 = 3; }); }
  finally { W.store.save = save; W.store.save(); }
  a(t3 && t3.ok === true && t3.persisted === false && S(t3) === 'failed',
    'A3 落盘失败 ⇒ persisted:false ⇒ failed（实 ' + (t3 && t3.persisted) + ' / ' + S(t3) + '）');

  const t4 = W.store.transact(() => false);
  a(t4.ok === false && S(t4) === 'failed', 'A4 未提交事务（ok:false，无落盘证据）⇒ failed（实 ' + S(t4) + '）');

  let nested = null;
  W.store.transact(d => { d.meta = d.meta || {}; nested = W.store.transact(dd => { dd.meta.p0 = 5; }); });
  a(nested && nested.ok === true && nested.deferred === true && nested.persisted === undefined && S(nested) === 'pending',
    'A5 嵌套事务（随外层提交、无 persisted 字段）⇒ pending（实 ' + (nested && nested.persisted) + ' / ' + S(nested) + '）');

  // 两向自证：同一份批内回执，旧判法说「失败」，新口径说「待定」。
  const oldJudge = tx => !!(tx && tx.ok && !tx.persisted);
  a(inBatch.persisted === null && oldJudge(inBatch) === true && S(inBatch) === 'pending'
    && (inBatch.persisted === false) === false,
    'A6 旧判法 `!tx.persisted` 判失败、新口径判 pending —— 两者对批内那格结论相反（本锁抓得住这种回归）');

  // ── B. 消费方口径 ────────────────────────────────────────────────
  // 静态面必须剥注释：本轮把「旧判法为什么错」写进了注释，注释里点名旧写法不算旧判法还在。
  const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const lw = strip(rd('engines/living-world.js'));
  a(lw.indexOf('!tx.persisted') < 0, 'B1 living-world 不再用 `!tx.persisted` 判失败');
  a((lw.match(/WA\.store\.persistedState\(/g) || []).length === 2, 'B2 living-world 两处都改走 store 三态判定');

  const fsa = strip(rd('engines/floor-settle.js'));
  a(fsa.indexOf('r.persisted === false') < 0 && fsa.indexOf('WA.store.persistedState(r)') >= 0,
    'B3 floor-settle 改走 store 三态判定');

  const bs = strip(rd('engines/backstage.js'));
  a(bs.indexOf('tx.persisted === false') < 0 && bs.indexOf('WA.store.persistedState(tx)') >= 0,
    'B4 backstage 改走 store 三态判定');

  const sg = strip(rd('core/settle-guard.js'));
  a(sg.indexOf('tx.persisted !== false') < 0 && sg.indexOf('WA.store.persistedState(tx)') >= 0,
    'B5 settle-guard 改走 store 三态判定');

  // 行为面：换判据没把「落盘失败」放松成成功（真跑 livingWorld.setAutonomy）
  W.store.transact(d => { d.clock = { iso: '2026-01-01T08:00:00.000Z', label: '第1日·清晨', dayIndex: 1, source: 'user' }; });
  W.livingWorld.setSettings(Object.assign({}, W.livingWorld.getSettings(), { enabled: true }));
  const realSave = W.store.save;
  let rFail = null, rOk = null;
  W.store.save = function () { return false; };
  try { rFail = W.livingWorld.setAutonomy(true); }
  finally { W.store.save = realSave; W.store.save(); }
  a(rFail && rFail.ok === false && /开关未保存/.test(String(rFail.reason)),
    'B6 真落盘失败仍如实报失败（' + JSON.stringify(rFail) + '）');
  try { rOk = W.livingWorld.setAutonomy(true); }
  finally { try { W.livingWorld.setAutonomy(false); } catch (e) {} }
  a(rOk && rOk.ok === true, 'B7 成功路径照旧 ok:true（两向，' + JSON.stringify(rOk) + '）');

  // ── C. 不是死导出 ────────────────────────────────────────────────
  const prodFiles = require('./product-files.js').productFiles(BASE);
  const callers = prodFiles.filter(f => /WA\s*\.\s*store\s*\.\s*persistedState/.test(rd(f)));
  a(callers.length >= 4, 'C1 persistedState 有 ≥4 个产品消费方：' + callers.join(', '));
  a(rd('core/store.js').indexOf('persistedState(tx) {') >= 0, 'C2 判定实现只在 store 一处（无第二份副本）');

  // ── D. 契约面 ────────────────────────────────────────────────────
  const run = rd('tests/run.js');
  const m = run.match(/const FROZEN2800 = '([^']*)'/);
  const seg = ((m ? m[1] : '').match(/store:[^|]*/) || [''])[0];
  a(seg.split(' ').indexOf('persistedState') >= 0,
    'D1 出口面冻结串 store 段已含 persistedState（新增导出显式确认过）');

  console.log('persisted-state-v2670: ' + pass + ' pass / ' + fail + ' fail');
  process.exitCode = fail ? 1 : 0;
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
