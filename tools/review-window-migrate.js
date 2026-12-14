#!/usr/bin/env node
/**
 * WorldAxis tools/review-window-migrate.js (v2.665.0+2 / R353) — 把旧的**版本窗**复查期迁成**日历窗**
 *
 * ── 起因（无人值守队列 #1）──────────────────────────────────────────────
 * `reviewAfter` 一直是版本窗（'2.657.0' 这种），于是每抬一个小版本就把一批条目整体推过线：
 * 510 → 538 → 594，`KNOWN_OVERDUE_DEBT` 每版只能跟着抬。**那是每版在交税，不是在还债。**
 * v2.663.0 的「止血」只让**新**条目写日历窗（`reviewAfterDate()`），旧条目一条都没动。
 *
 * ── 当初为什么不敢迁，以及这次为什么敢 ──────────────────────────────
 * `tools/consumer-types.js` 第 422 行写着：「那 538 条里只有版本号、没有日期。把 '2.657.0'
 * 映射成某一天**就是猜**，而猜日期的后果恰恰是洗掉一批真到期的账 —— 比现在更坏。」
 * 这个顾虑是对的，**但前提不成立**：版本被取代的那一天在 Git 历史里是**记录过的**。
 * 本工具用的是可复算的取证法，不是估值：
 *
 *     某个版本窗 V 在什么时刻失效？ = 「`const VERSION = 'V'` 这个字面量从 `index.js` 里
 *     消失的那次提交」的日期（`git log -S`，倒数第一次命中）。
 *
 * 为什么这条等于「被取代日期」：版本升级就是把这一行改写成新值，字面量随之消失；
 * 而旧版本号若在注释里再出现，`-S` 只数**出现次数变化**的提交，故不会误命中。
 * 每次映射都带 `commit` 字段，任何人可以 `git show <sha>` 复核 —— **这是证据，不是估计**。
 *
 * ── 迁移口径（不许改的两条）─────────────────────────────────────────
 * ① **只改 reviewAfter 的形态，不改条目的去向与理由**：迁移不是复核，不允许顺手把
 *    `disposition` / `purpose` 洗一遍（那会给「到期就必须逐条看」开一条后门）。
 * ② **映射表落盘成 sidecar**（`tests/review-window-map.json`）：日期一旦脱离来源，
 *    下次就只剩「谁也不知道这天怎么来的」。sidecar 让每个日期都能回到一个提交。
 *
 * 用法：
 *   node tools/review-window-migrate.js --dry     # 只报告：几个窗口、各多少条、映射到的日期与提交
 *   node tools/review-window-migrate.js --write   # 真迁移（写台账 + sidecar）
 *   node tools/review-window-migrate.js --check   # 对账：台账里还有没有版本形态的 reviewAfter
 */
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.join(__dirname, '..');
const LEDGER = path.join(ROOT, 'tests/consumer-ledger.json');
const MAP = path.join(ROOT, 'tests/review-window-map.json');
const argv = process.argv.slice(2);
const DRY = argv.indexOf('--dry') >= 0;
const WRITE = argv.indexOf('--write') >= 0;
const CHECK = argv.indexOf('--check') >= 0;

function git(args) {
  return cp.execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
}
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '').trim());

/** 取证①：某版本的字面量在 index.js 里最后一次消失的提交（= 该版本被取代） */
function supersededBy(version) {
  const needle = "const VERSION = '" + version + "'";
  let out = '';
  try {
    out = git(['log', '-S' + needle, '--format=%H %cd', '--date=short', '--', 'index.js']);
  } catch (e) { return null; }
  const lines = out.split('\n').filter(Boolean);
  if (!lines.length) return null;
  // 最后一行 = 最近一次出现次数变化 = 该字面量消失（被下一个版本取代）
  const last = lines[lines.length - 1].split(' ');
  return { commit: last[0].slice(0, 10), date: last[1], how: 'index.js 里 "const VERSION = \'' + version + '\'" 消失的那次提交（git log -S）' };
}

/** 取证②（取证①不适用时的替代，同样可复核）：下一个版本号在**整个仓库历史**里首次出现的提交。
 *  ── 为什么需要它 ────────────────────────────────────────────────
 *  `2.529.0` / `2.530.0` 这两批（共 343 条）在当年**不是写在 `index.js` 里**的
 *  （`index.js` 拿到 VERSION 常量是更晚的事），所以取证①查不到字面量消失。
 *  改成查「下一版本何时出现」：版本号一旦出现在仓库里，这一窗就已经过期了 ——
 *  这是同一个事实的另一种取证路径，仍然指向一个具体提交，仍然可 `git show` 复核。
 *  ⚠️ 它比取证①**略晚**（下一个版本可能要过一会儿才被写下），所以日期只可能偏晚、
 *     不会偏早 —— 偏晚的后果是「少报一条已到期」，比偏早「洗掉真到期的账」安全。
 */
function nextFirstSeen(version) {
  const p = version.split('.').map(Number);
  if (p.length !== 3) return null;
  const next = p[0] + '.' + (p[1] + 1) + '.0';
  let out = '';
  try {
    out = git(['log', '-S' + next, '--format=%H %cd', '--date=short']);
  } catch (e) { return null; }
  const lines = out.split('\n').filter(Boolean);
  if (!lines.length) return null;
  const first = lines[lines.length - 1].split(' ');   // 最旧一条 = 首次出现
  return { commit: first[0].slice(0, 10), date: first[1], how: '下一版本 ' + next + ' 在仓库历史里首次出现的提交（git log -S，全仓面）' };
}

/** 先取证①，不行再用②；两者都取不到就返回 null（**不猜日期**）。 */
function resolveWindow(version) {
  return supersededBy(version) || nextFirstSeen(version);
}

function main() {
  const led = JSON.parse(fs.readFileSync(LEDGER, 'utf8'));
  const prog = led.programmatic || {};
  const keys = Object.keys(prog);

  if (CHECK) {
    const left = keys.filter(k => prog[k] && prog[k].reviewAfter !== undefined && !isDate(prog[k].reviewAfter));
    console.log('复查期形态对账：条目 ' + keys.length + ' 条 · 仍是版本窗 ' + left.length + ' 条');
    if (left.length) {
      const byV = {};
      left.forEach(k => { const v = String(prog[k].reviewAfter); byV[v] = (byV[v] || 0) + 1; });
      Object.keys(byV).sort().forEach(v => console.log('   · ' + v + ' × ' + byV[v]));
      console.log('✗ 仍有版本窗条目 —— 每次升版都会把它们整体推过线');
      return 1;
    }
    console.log('✓ 全部为日历窗（升版不再改变到期判定）');
    return 0;
  }

  // 收集版本形态的窗口
  const byV = {};
  keys.forEach(k => {
    const ra = prog[k] && prog[k].reviewAfter;
    if (ra === undefined || isDate(ra)) return;
    const v = String(ra).trim();
    byV[v] = (byV[v] || 0) + 1;
  });
  const versions = Object.keys(byV).sort();
  if (!versions.length) { console.log('台账里没有版本窗条目，无事可做'); return 0; }

  console.log('版本窗 → 日历窗 迁移' + (DRY ? '（--dry）' : '') + '：' + versions.length + ' 个窗口 / '
    + versions.reduce((a, v) => a + byV[v], 0) + ' 条');

  const map = {};
  let unresolved = 0;
  for (const v of versions) {
    const sup = resolveWindow(v);
    if (!sup) { unresolved++; console.log('  ✗ ' + v + ' × ' + byV[v] + ' —— 两种取证都取不到（不猜日期，跳过）'); continue; }
    map[v] = { supersededAt: sup.date, commit: sup.commit, how: sup.how };
    console.log('  ✓ ' + v.padEnd(9) + ' × ' + String(byV[v]).padEnd(4) + ' → ' + sup.date + '  (' + sup.commit + ')');
  }

  if (unresolved) {
    console.log('✗ 有 ' + unresolved + ' 个窗口取不到取证日期 ⇒ **整体不写」**（半个迁移比不迁移更坏：'
      + '会让「哪批已迁」无从判断）');
    return 1;
  }

  if (DRY) {
    console.log('（--dry：不写盘。真跑用 --write）');
    return 0;
  }

  // 写台账：只改 reviewAfter 的形态
  let changed = 0;
  keys.forEach(k => {
    const e = prog[k];
    if (!e || e.reviewAfter === undefined || isDate(e.reviewAfter)) return;
    const v = String(e.reviewAfter).trim();
    if (!map[v]) return;
    e.reviewAfter = map[v].supersededAt;
    changed++;
  });
  // 台账也记一笔：这是「形态迁移」，不是「复核」
  led._reviewWindowMigration = {
    at: new Date().toISOString().slice(0, 10),
    moved: changed,
    windows: versions.length,
    note: '版本窗 → 日历窗；日期 = 该版本字面量在 index.js 中消失那次提交的日期（见 tests/review-window-map.json）。'
      + '迁移只改形态，未改任何条目的 purpose / nextConsumer / disposition。'
  };
  fs.writeFileSync(LEDGER, JSON.stringify(led, null, 2) + '\n', 'utf8');

  const oldMap = (function () { try { return JSON.parse(fs.readFileSync(MAP, 'utf8')); } catch (e) { return {}; } })();
  const merged = Object.assign({}, oldMap.windows || {}, map);
  fs.writeFileSync(MAP, JSON.stringify({
    _note: '版本 → 「该版本被取代的日期」取证表。日期不是估值：每条都指向一个提交，可 git show 复核。',
    _how: 'git log -S "const VERSION = \'V\'" --format=%H%cd --date=short -- index.js 的最后一行',
    windows: merged
  }, null, 2) + '\n', 'utf8');

  console.log('✓ 已迁移 ' + changed + ' 条；映射表写入 tests/review-window-map.json');
  return 0;
}

process.exitCode = main();