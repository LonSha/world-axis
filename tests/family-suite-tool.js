#!/usr/bin/env node
/**
 * WorldAxis tests/family-suite-tool.js — 族套件（`tools/family-suite.js`）的锁（v2.666.0 / R360）
 *
 * ── 为什么要锁一个「跑测试的工具」───────────────────────────────
 * R355 的世界线套件第一版把读数搞错两次，两次都**看起来像正常**：只认半角括号、
 * 复用带 `/g` 的正则取捕获组。本文件是同一模式的复制件，所以同样的坑必须同样咬住：
 * 一个报读数的工具报错了数，比测试本身红更危险 —— 它会让红的看起来绿、绿的看起来红。
 *
 * 本轮实测又踩到第三种形态（现场读数直接留在日志里）：
 *   `PASS 15 / 15` 的第二格是**总数**，被当成失败数 ⇒ 2 条全绿的锁被报 `fail（失败 15）`。
 *   所以 A5 单独立一条，专咬「第二格语义」；这条不是洁癖，是把「自己刚犯过的错」钉成判据。
 *
 * ── 断言分组 ─────────────────────────────────────────────────
 *  A 汇总解析：本族六种形态逐一咬住；拿不到汇总必须是 `null`（不是 0，也不是 NaN）
 *  B 分类：pass / fail / timeout / unparsed / 读数不一致 五类，纯函数直接喂假输入
 *  C 名单：唯一真源、文件真实存在、**读不出汇总的锁不许混进来**
 *  D 端到端：真跑一族 + 未知族名 rc=2（不静默跑全族）+ `--json` 机器可读
 *
 * ── 结构上的一处坑（留档）────────────────────────────────────
 *  D3 要真 `await` 一次 `runFamily`；而本仓测试是 CommonJS，**顶层 await 与 require 并存**
 *  会直接 `ERR_AMBIGUOUS_MODULE_SYNTAX`（实测）。所以 D 段整段包进 async 体，
 *  汇总行与退出码留在**同一个 async 体末尾** —— 否则汇总会比最后几条断言先打印，
 *  出现「pass (26) 念完了还有 6 条没跑」的假收官。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const BASE = path.join(__dirname, '..');
const TOOL = path.join(BASE, 'tools/family-suite.js');
const S = require(TOOL);

let pass = 0, fail = 0;
function A(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' —— ' + extra : '')); }
}
const sum = function (s) { return S.parseSummary(s); };
const eq = function (s, p, f) { const r = sum(s); return !!(r && r.pass === p && r.fail === f); };

// ══════════ A. 汇总解析 ══════════
console.log('\nA. 六种汇总形态（少一种就可能把绿的读成红的）');
A(eq('通过 48 / 失败 0', 48, 0), 'A1 `通过 48 / 失败 0`（round-cost-ui 的形态）');
A(eq('ECO-AUDIT-V2154: pass 44 / fail 0', 44, 0), 'A2 `X: pass 44 / fail 0`（eco-audit 的形态）');
A(eq('exv529 悬空成员收口: 全部通过（64 项）', 64, 0), 'A3 `全部通过（64 项）`（costguard-timeledger 的形态）');
A(eq('PASS 15 / 15', 15, 0), 'A4 `PASS 15 / 15` —— 全绿时第二格不许被读成 15 个失败');
const partial = sum('PASS 3 / 15');
A(!!partial && partial.pass === 3 && partial.fail === 12,
  'A5 `PASS 3 / 15` ⇒ 失败 12 = 总数 − 通过（第二格是总数，不是失败数）', JSON.stringify(partial));
A(eq('V38-EX18: pass（76 项）', 76, 0) && eq('X pass (76) 项', 76, 0), 'A6 `pass（76 项）` 半角与全角括号都认');
A(eq('s3: pass=9 fail=1', 9, 1), 'A7 `pass=9 fail=1`');
A(eq('X: pass 44 / fail 3', 44, 3), 'A8 `X: pass 44 / fail 3` 带失败数时两个数都要对上');
// 负控制：说不清就是说不清 —— 不许返回 0（那会把「没说话」读成「零失败」）
A(sum('一切正常') === null && sum('') === null && sum(null) === null,
  'A9 没有汇总 ⇒ 返回 null（「没说话」不许读成「零失败」）');
A(!!sum('pass（50 项）') && !isNaN(sum('pass（50 项）').pass),
  'A10 解析结果不许是 NaN（NaN 比 null 更坏：它看起来像读数）');

// ══════════ B. 分类（纯函数，不跑进程） ══════════
console.log('\nB. 五类结果（纯函数：直接喂假输入）');
const c1 = S.classify({ out: 'PASS 15 / 15', code: 0 });
A(c1.state === 'pass' && c1.pass === 15, 'B1 全绿 ⇒ pass', JSON.stringify(c1));
const c2 = S.classify({ out: '通过 3 / 失败 2', code: 1 });
A(c2.state === 'fail' && c2.fail === 2, 'B2 有失败 ⇒ fail（不当 pass）', JSON.stringify(c2));
const c3 = S.classify({ out: 'PASS 15 / 15', code: 0, timeout: true });
A(c3.state === 'timeout' && c3.pass === null,
  'B3 超时 ⇒ timeout 且**不给读数**（不混进 pass，也不混进 fail：两种坏法处置不同）', JSON.stringify(c3));
const c4 = S.classify({ out: '一切正常，无汇总', code: 0 });
A(c4.state === 'unparsed', 'B4 rc=0 但输出里没有汇总 ⇒ unparsed 并判红', JSON.stringify(c4));
const c5 = S.classify({ out: 'PASS 15 / 15', code: 3 });
A(c5.state === 'fail' && /不一致/.test(c5.detail),
  'B5 rc≠0 但汇总说零失败 ⇒ fail（读数不一致：两处说法必须对上，不挑好听的）', JSON.stringify(c5));
const c6 = S.classify({});
A(c6.state === 'unparsed', 'B6 空输入不抛异常、落 unparsed', JSON.stringify(c6));
A(S.classify({ out: 'PASS 7 / 7', code: 0 }).pass === 7 && S.classify({ out: 'PASS 7 / 7', code: 0 }).state === 'pass',
  'B7 classify 是纯函数：同一输入两次同结果（不读文件、不读写数）');

// ══════════ C. 名单 ══════════
console.log('\nC. 名单（唯一真源）');
const F = S.FAMILIES;
A(!!F.economy && Array.isArray(F.economy.locks) && F.economy.locks.length === 6,
  'C1 economy 族 6 条锁（实 ' + (F.economy && F.economy.locks ? F.economy.locks.length : 'n/a') + '）');
A(Object.keys(F).every(function (k) {
  const f = F[k];
  return !!f && String(f.title || '').length > 2 && String(f.when || '').length > 8 &&
    Array.isArray(f.locks) && f.locks.length > 0;
}), 'C2 每个族都带 title / when / 非空 locks（写不清来历的族不许进名单）');
const L = F.economy.locks;
A(new Set(L.map(function (x) { return x.file; })).size === L.length, 'C3 economy 名单无重复');
const missing = L.filter(function (x) { return !fs.existsSync(path.join(BASE, x.file)); });
A(missing.length === 0, 'C4 名单里的文件全部真实存在（缺 ' + missing.length + '）',
  missing.map(function (x) { return x.file; }).join(', '));
A(L.every(function (x) { return /^tests\/[\w.-]+\.js$/.test(x.file) && String(x.why || '').length > 6; }),
  'C5 每条都带路径形态与「守这一族哪一面」的说明');
// 负控制：读不出汇总的锁塞进来会让整族**永远 unparsed**（假红永动机）⇒ 名单必须显式排除
const noSummary = ['tests/cost-v2880.js', 'tests/round-cost-v2269.js'];
A(noSummary.every(function (f) { return L.every(function (x) { return x.file !== f; }); }),
  'C6 读不出汇总的锁不在名单里（否则整族永远 unparsed，等于自己造一把永红的锁）');
A(noSummary.every(function (f) { return fs.existsSync(path.join(BASE, f)); }),
  'C7 被排除的两条确实存在（排除是**决定**，不是名字写错）');

// ══════════ D. 端到端 ══════════
(async function () {
  console.log('\nD. 端到端：真跑（经济族 6 条）');
  const lst = cp.spawnSync(process.execPath, [TOOL, '--list'], { cwd: BASE, encoding: 'utf8', timeout: 60000 });
  const lstOut = (lst.stdout || '') + (lst.stderr || '');
  A(lst.status === 0 && /economy/.test(lstOut) && (lstOut.match(/tests\/[\w.-]+\.js/g) || []).length === 6,
    'D1 `--list` rc=0 且列出 6 条锁（实 ' + (lstOut.match(/tests\/[\w.-]+\.js/g) || []).length + '）');
  const unk = cp.spawnSync(process.execPath, [TOOL, 'nosuchfamily'], { cwd: BASE, encoding: 'utf8', timeout: 60000 });
  const unkOut = (unk.stdout || '') + (unk.stderr || '');
  A(unk.status === 2 && !/条锁通过/.test(unkOut),
    'D2 未知族名 rc=2 且没有跑任何锁（不静默跑全族：猜错的绿比红更坏）', 'rc=' + unk.status);
  const rUnknown = await S.runFamily('nosuchfamily', { quiet: true });
  A(!!rUnknown && rUnknown.ok === false && rUnknown.reason === 'unknown-family' && rUnknown.known.indexOf('economy') >= 0,
    'D3 runFamily 未知族名返回 { ok:false, reason:unknown-family, known:[...] }（不返回空族当成功）',
    JSON.stringify(rUnknown));
  const r = cp.spawnSync(process.execPath, [TOOL, 'economy', '--jobs', '3'], { cwd: BASE, encoding: 'utf8', timeout: 600000 });
  const out = (r.stdout || '') + (r.stderr || '');
  A(r.status === 0, 'D4 经济族退出码 0（rc=' + r.status + '）', out.split('\n').slice(-6).join(' ⏎ '));
  A(/套件合计：6 \/ 6/.test(out), 'D5 汇总行是「6 / 6 条锁通过」');
  const judge = Number((out.match(/判据\s+(\d+)\s*项/) || [])[1]);
  A(judge > 200, 'D6 判据总数 > 200（实 ' + judge + '）—— 防「6 条都跑了但每条只跑一项」');
  A(/经济面（钱 \/ 成本 \/ 债）全绿/.test(out), 'D7 末行给出结论（全绿 / 不干净），不是只有明细');
  const js = cp.spawnSync(process.execPath, [TOOL, 'economy', '--json', '--jobs', '3'], { cwd: BASE, encoding: 'utf8', timeout: 600000 });
  let J = null;
  try { J = JSON.parse((js.stdout || '').trim()); } catch (e) { J = null; }
  A(!!J && J.ok === true && Array.isArray(J.rows) && J.rows.length === 6 &&
    J.rows.every(function (x) { return x.state === 'pass' && x.pass > 0; }),
    'D8 `--json` 可解析：ok / 6 行 / 每行 state=pass 且带读数（给门禁与别的工具用的口径）',
    J ? ('rows=' + J.rows.length) : 'JSON.parse 失败');

  console.log('\nFAMILY-SUITE-TOOL: ' + (fail ? 'FAIL ' + fail + '/' + (pass + fail) : 'pass (' + pass + ')'));
  process.exitCode = fail ? 1 : 0;
})();