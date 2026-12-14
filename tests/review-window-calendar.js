#!/usr/bin/env node
/**
 * WorldAxis tests/review-window-calendar.js (R353 / 无人值守队列 #1) — 复查窗「日历化」的锁
 *
 * ── 它要钉住什么 ─────────────────────────────────────────────────────
 * 复查窗此前是**版本窗**（`'2.657.0'`）：每抬一个小版本就把一批条目整体推过线，
 * `KNOWN_OVERDUE_DEBT` 只能跟着抬（460 → 488 → 510 → 538 → 594）。那不是还债，是每版交税。
 * v2.663.0 只让**新**条目写日历窗，旧条目一条没动；本版在**有取证**的前提下把 594 条全迁完：
 *   日期 = 「该版本被取代」那次提交的日期（`tests/review-window-map.json` 里逐条带 commit，可复核）。
 *
 * 本锁防的就是「迁完之后又被悄悄写回版本形态」，以及「升版又把欠账推高」这两件事。
 *
 * ── 断言分组 ─────────────────────────────────────────────────────────
 *  A 现场：全部条目都是日历窗；每个用到的日期都能在映射表里找到出处（date → commit）
 *  B **升版免疫**（这是本版真正的交付物）：把「当前版本」人为抬高 / 换成完全不同的大版本，
 *    到期条数**一个不变**。版本窗时代这条必然红。
 *  C 两向：日期未到时**不**算过期；日期已过时**算**过期（同一判据两边都验）
 *  D 后向兼容：版本窗条目（历史遗留 / 第三方台账）仍按版本语义判定，没被一刀切掉
 */
'use strict';

const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const CT = require('../tools/consumer-types.js');

let pass = 0, fail = 0;
function A(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' —— ' + extra : '')); }
}

const LEDGER = JSON.parse(fs.readFileSync(path.join(BASE, 'tests/consumer-ledger.json'), 'utf8'));
const MAP = JSON.parse(fs.readFileSync(path.join(BASE, 'tests/review-window-map.json'), 'utf8'));
const PROG = LEDGER.programmatic || {};
const KEYS = Object.keys(PROG);
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v === null || v === undefined ? '' : v).trim());

// ── A. 现场 ────────────────────────────────────────────────
console.log('\nA. 现场：日历窗 + 每个日期都有出处');
{
  const versionForm = KEYS.filter(k => PROG[k] && PROG[k].reviewAfter !== undefined && !isDate(PROG[k].reviewAfter));
  A(versionForm.length === 0, 'A1 台账里没有版本形态的 reviewAfter（实 ' + versionForm.length + ' 条）',
    versionForm.slice(0, 3).map(k => k + '=' + PROG[k].reviewAfter).join(', '));

  const dates = {};
  KEYS.forEach(k => { const d = PROG[k] && PROG[k].reviewAfter; if (isDate(d)) dates[d] = (dates[d] || 0) + 1; });
  const known = {};
  Object.keys(MAP.windows || {}).forEach(v => { const w = MAP.windows[v]; if (w && w.supersededAt) known[w.supersededAt] = v; });
  const orphanDates = Object.keys(dates).filter(d => !known[d]);
  A(orphanDates.length === 0, 'A2 每个在用的日期都能在映射表里找到出处（' + Object.keys(dates).length + ' 个日期）',
    orphanDates.join(','));

  const badProv = Object.keys(MAP.windows || {}).filter(v => {
    const w = MAP.windows[v] || {};
    return !/^[0-9a-f]{7,40}$/.test(String(w.commit || '')) || !isDate(w.supersededAt) || !w.how;
  });
  A(badProv.length === 0, 'A3 映射表每条都带 commit + 日期 + 取证法（可 git show 复核）', badProv.join(','));

  A(typeof LEDGER._reviewWindowMigration === 'object' && LEDGER._reviewWindowMigration !== null,
    'A4 台账里记了「这是形态迁移，不是复核」（防止把迁移读成已复核）');
}

// ── B. 升版免疫 ────────────────────────────────────────────
console.log('\nB. 升版免疫：改「当前版本」不改变到期条数');
{
  function overdueAt(nowV) {
    const res = CT.classify();
    const led = CT.loadRegistry();
    return CT.staleReviews(res, led, nowV).filter(x => x.kind === 'overdue').length;
  }
  const real = CT.versionOf();
  const a = overdueAt(real);
  const b = overdueAt('2.900.0');
  const c = overdueAt('9.9.9');
  A(a === b && b === c,
    'B1 当前版 / 2.900.0 / 9.9.9 三个版本下到期条数相同（' + a + ' / ' + b + ' / ' + c + '）',
    '若不等 ⇒ 台账里还有版本窗条目在跟着版本号漂');
  A(a > 0, 'B2 到期条数非零（' + a + ' 条）—— 判据不是空集上恒真');
}

// ── C. 两向 ────────────────────────────────────────────────
console.log('\nC. 两向：同一判据在「未到」与「已过」两侧都成立');
{
  const TODAY = new Date().toISOString().slice(0, 10);
  const probe = CT.dueCompare ? null : null;   // dueCompare 未导出，用 staleReviews 的黑盒行为验
  const base = JSON.parse(JSON.stringify(CT.loadRegistry()));
  const key = Object.keys(base.programmatic || {})[0];
  A(!!key, 'C1 台账里至少有一个条目可用于探针（取 ' + key + '）');
  if (key) {
    base.programmatic[key].reviewAfter = '2999-01-01';
    const notDue = CT.staleReviews(CT.classify(), base, CT.versionOf()).filter(x => x.kind === 'overdue' && x.key === key).length;
    base.programmatic[key].reviewAfter = '1999-01-01';
    const due = CT.staleReviews(CT.classify(), base, CT.versionOf()).filter(x => x.kind === 'overdue' && x.key === key).length;
    A(notDue === 0 && due === 1,
      'C2 日期未到不算过期、日期已过就算过期（未到 ' + notDue + ' / 已过 ' + due + '）');
  }
}

// ── D. 后向兼容 ────────────────────────────────────────────
console.log('\nD. 后向兼容：版本窗条目仍按版本语义判定');
{
  const base = JSON.parse(JSON.stringify(CT.loadRegistry()));
  const key = Object.keys(base.programmatic || {})[0];
  if (key) {
    base.programmatic[key].reviewAfter = '2.600.0';
    const hi = CT.staleReviews(CT.classify(), base, '2.700.0').filter(x => x.kind === 'overdue' && x.key === key).length;
    base.programmatic[key].reviewAfter = '2.999.0';
    const lo = CT.staleReviews(CT.classify(), base, '2.700.0').filter(x => x.kind === 'overdue' && x.key === key).length;
    A(hi === 1 && lo === 0,
      'D1 版本窗语义未被日历化一刀切掉（2.600.0 过期 ' + hi + ' / 2.999.0 未过期 ' + lo + '）');
  }
}

console.log('\n通过 ' + pass + ' / 失败 ' + fail);
process.exitCode = fail ? 1 : 0;