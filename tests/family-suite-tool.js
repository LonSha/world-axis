#!/usr/bin/env node
/**
 * WorldAxis tests/family-suite-tool.js — 族套件（`tools/family-suite.js`）的锁（v2.666.0+2 / R360+R361）
 *
 * ── 为什么要锁一个「跑测试的工具」───────────────────────────────
 * R355 的世界线套件第一版把读数搞错两次，两次都**看起来像正常**：只认半角括号、
 * 复用带 `/g` 的正则取捕获组。本文件是同一模式的复制件，所以同样的坑必须同样咬住：
 * 一个报读数的工具报错了数，比测试本身红更危险 —— 它会让红的看起来绿、绿的看起来红。
 *
 * 已踩过并各自钉成常守的三种坏法（都有现场读数）：
 *   ① `PASS 15 / 15` 的第二格是**总数**，被当成失败数 ⇒ 2 条全绿的锁被报 `fail（失败 15）`（A5）
 *   ② R355 的纯脚本体锁用 `runLock` 挂 ⇒ run.js 里恒红、单跑恒绿（已改 `runScript`，见 run.js 注释）
 *   ③ 样本（`sample`）不许编：编出来的样本只是把解析器自己再念一遍 —— C6 用**真跑出来的那一行**判
 *
 * ── 断言分组 ─────────────────────────────────────────────────
 *  A 汇总解析：本仓十二种汇总形态逐一咬住；拿不到汇总必须是 `null`（不是 0，也不是 NaN）
 *  B 分类：pass / fail / timeout / unparsed / 读数不一致 五类，纯函数直接喂假输入
 *  C 名单：唯一真源、文件真实存在、**读不出汇总的锁不许混进来**、每条 sample 必须解析得出读数
 *  D 端到端：三族真跑 + 未知族名 rc=2（不静默跑全族）+ `--json` 机器可读
 *
 * ── 结构上的一处坑（留档）────────────────────────────────────
 *  D3 要真 `await` 一次 `runFamily`；而本仓测试是 CommonJS，**顶层 await 与 require 并存**
 *  会直接 `ERR_AMBIGUOUS_MODULE_SYNTAX`（实测）。所以 D 段整段包进 async 体，
 *  汇总行与退出码留在**同一个 async 体末尾** —— 否则汇总会比最后几条断言先打印。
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
console.log('\nA. 十二种汇总形态（少一种就可能把绿的读成红的）');
A(eq('通过 48 / 失败 0', 48, 0), 'A1 `通过 48 / 失败 0`（round-cost-ui）');
A(eq('ECO-AUDIT-V2154: pass 44 / fail 0', 44, 0), 'A2 `X: pass 44 / fail 0`（eco-audit）');
A(eq('exv529 悬空成员收口: 全部通过（64 项）', 64, 0), 'A3 `全部通过（64 项）`（costguard-timeledger）');
A(eq('PASS 15 / 15', 15, 0), 'A4 `PASS 15 / 15` —— 全绿时第二格不许被读成 15 个失败');
const partial = sum('PASS 3 / 15');
A(!!partial && partial.pass === 3 && partial.fail === 12,
  'A5 `PASS 3 / 15` ⇒ 失败 12 = 总数 − 通过（第二格是总数，不是失败数）', JSON.stringify(partial));
A(eq('V38-EX18: pass（76 项）', 76, 0) && eq('X pass (76) 项', 76, 0), 'A6 `pass（76 项）` 半角与全角括号都认');
A(eq('s3: pass=9 fail=1', 9, 1), 'A7 `pass=9 fail=1`');
A(eq('X: pass 44 / fail 3', 44, 3), 'A8 `X: pass 44 / fail 3` 带失败数时两个数都要对上');
A(eq('OPT6-V2231: 59 / 失败 0', 59, 0), 'A9 `59 / 失败 0`（不带「通过」二字）');
A(eq('伏笔注入名额专锁 v2.555.0：20 通过 / 0 失败', 20, 0), 'A10 `20 通过 / 0 失败`（数字在「通过」前面）');
const tot = sum('合计：31 / 40');
A(eq('合计：31 / 31', 31, 0) && tot && tot.pass === 31 && tot.fail === 9,
  'A11 `合计：N / M` ⇒ 失败 = 总数 − 通过', JSON.stringify(tot));
A(eq('WORLDTIME-COUPLING-V2568: pass（5 组 · 断言 24 条）', 24, 0), 'A12 `pass（N 组 · 断言 M 条）` ⇒ 读的是断言条数');
A(eq('PASS 80/80 (finale-batch3-v2524)', 80, 0), 'A13 `PASS 80/80`（不带空格）');
// 负控制：说不清就是说不清 —— 不许返回 0（那会把「没说话」读成「零失败」）
A(sum('一切正常') === null && sum('') === null && sum(null) === null,
  'A14 没有汇总 ⇒ 返回 null（「没说话」不许读成「零失败」）');
A(!!sum('pass（50 项）') && !isNaN(sum('pass（50 项）').pass),
  'A15 解析结果不许是 NaN（NaN 比 null 更坏：它看起来像读数）');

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
console.log('\nC. 名单（唯一真源，四族一起验）');
const F = S.FAMILIES;
const KEYS = Object.keys(F);
const WANT = { economy: 6, relationship: 4, timeline: 5, offstage: 5 };
A(KEYS.length === 4 && KEYS.every(function (k) { return WANT[k] === F[k].locks.length; }),
  'C1 四族条数对上：economy 6 / relationship 4 / timeline 5 / offstage 5（实 '
  + KEYS.map(function (k) { return k + '=' + F[k].locks.length; }).join(' / ') + '）');
A(KEYS.every(function (k) {
  const f = F[k];
  return !!f && String(f.title || '').length > 2 && String(f.when || '').length > 8 &&
    Array.isArray(f.locks) && f.locks.length > 0;
}), 'C2 每个族都带 title / when / 非空 locks（写不清来历的族不许进名单）');
const ALL = KEYS.reduce(function (acc, k) { return acc.concat(F[k].locks); }, []);
A(new Set(ALL.map(function (x) { return x.file; })).size === ALL.length,
  'C3 全库名单无重复（同一条锁不许挂在两个族里：跑两遍 = 判据数虚高）');
const missing = ALL.filter(function (x) { return !fs.existsSync(path.join(BASE, x.file)); });
A(missing.length === 0, 'C4 名单里的文件全部真实存在（缺 ' + missing.length + '）',
  missing.map(function (x) { return x.file; }).join(', '));
A(ALL.every(function (x) { return /^tests\/[\w.-]+\.js$/.test(x.file) && String(x.why || '').length > 6; }),
  'C5 每条都带路径形态与「守这一族哪一面」的说明');
// 样本必须真跑出来的：写错形态 / 抄成旧形态，这里当场红（不许靠「跑一遍再说」）
const badSample = ALL.filter(function (x) {
  const r = sum(x.sample);
  return !r || !(r.pass > 0) || r.fail !== 0;
});
A(ALL.length > 0 && badSample.length === 0,
  'C6 每条都带 sample，且 sample 解析得出「通过>0 / 失败 0」（实坏 ' + badSample.length + ' 条）',
  badSample.map(function (x) { return x.file; }).join(', '));
// 负控制：读不出汇总的锁塞进来会让整族**永远 unparsed**（假红永动机）⇒ 名单必须显式排除
const noSummary = [
  'tests/cost-v2880.js',                        // runAll 形态，没有汇总行
  'tests/round-cost-v2269.js',                  // 只打「全部通过」不带数
  'tests/relation-temp-v2267.js',               // 只打「全部通过」不带数
  'tests/action-duration-clock.js',             // 只打 PASS + 一句话
  'tests/cascade-elapsed-time.js'               // 只打 PASS + 一句话
];
A(noSummary.every(function (f) { return ALL.every(function (x) { return x.file !== f; }); }),
  'C7 仍读不出汇总的 5 条锁不在任何族里（否则整族永远 unparsed，等于自己造一把永红的锁）');
A(noSummary.every(function (f) { return fs.existsSync(path.join(BASE, f)); }),
  'C8 被排除的 5 条确实存在（排除是**决定**，不是名字写错）');

// ══════════ D. 端到端 ══════════
(async function () {
  console.log('\nD. 端到端：逐族真跑（关系 / 时间轴 / 退场）+ 未知族名 + JSON');
  const lst = cp.spawnSync(process.execPath, [TOOL, '--list'], { cwd: BASE, encoding: 'utf8', timeout: 60000 });
  const lstOut = (lst.stdout || '') + (lst.stderr || '');
  A(lst.status === 0 && (lstOut.match(/tests\/[\w.-]+\.js/g) || []).length === 20,
    'D1 `--list` rc=0 且列出 20 条锁（实 ' + (lstOut.match(/tests\/[\w.-]+\.js/g) || []).length + '）');
  const unk = cp.spawnSync(process.execPath, [TOOL, 'nosuchfamily'], { cwd: BASE, encoding: 'utf8', timeout: 60000 });
  const unkOut = (unk.stdout || '') + (unk.stderr || '');
  A(unk.status === 2 && !/条锁通过/.test(unkOut),
    'D2 未知族名 rc=2 且没有跑任何锁（不静默跑全族：猜错的绿比红更坏）', 'rc=' + unk.status);
  const rUnknown = await S.runFamily('nosuchfamily', { quiet: true });
  A(!!rUnknown && rUnknown.ok === false && rUnknown.reason === 'unknown-family' && rUnknown.known.indexOf('timeline') >= 0,
    'D3 runFamily 未知族名返回 { ok:false, reason:unknown-family, known:[...] }（不返回空族当成功）',
    JSON.stringify(rUnknown));

  const rel = cp.spawnSync(process.execPath, [TOOL, 'relationship', '--jobs', '3'], { cwd: BASE, encoding: 'utf8', timeout: 600000 });
  const relOut = (rel.stdout || '') + (rel.stderr || '');
  A(rel.status === 0 && /套件合计：4 \/ 4/.test(relOut),
    'D4 关系族真跑 rc=0 且汇总「4 / 4 条锁通过」（rc=' + rel.status + '）',
    relOut.split('\n').slice(-6).join(' ⏎ '));
  A(/关系面（好感 \/ 关系网 \/ 关系温度）全绿/.test(relOut), 'D5 关系族末行给出结论（全绿 / 不干净），不是只有明细');
  const relJudge = Number((relOut.match(/判据\s+(\d+)\s*项/) || [])[1]);

  const tl = cp.spawnSync(process.execPath, [TOOL, 'timeline', '--jobs', '3'], { cwd: BASE, encoding: 'utf8', timeout: 600000 });
  const tlOut = (tl.stdout || '') + (tl.stderr || '');
  A(tl.status === 0 && /套件合计：5 \/ 5/.test(tlOut),
    'D6 时间轴族真跑 rc=0 且汇总「5 / 5 条锁通过」（rc=' + tl.status + '）',
    tlOut.split('\n').slice(-6).join(' ⏎ '));
  A(/时间轴面（世界钟 \/ 时长 \/ 时间桥）全绿/.test(tlOut), 'D7 时间轴族末行给出结论（全绿 / 不干净）');
  const tlJudge = Number((tlOut.match(/判据\s+(\d+)\s*项/) || [])[1]);

  const js = cp.spawnSync(process.execPath, [TOOL, 'economy', '--json', '--jobs', '3'], { cwd: BASE, encoding: 'utf8', timeout: 600000 });
  let J = null;
  try { J = JSON.parse((js.stdout || '').trim()); } catch (e) { J = null; }
  A(!!J && J.ok === true && Array.isArray(J.rows) && J.rows.length === 6 &&
    J.rows.every(function (x) { return x.state === 'pass' && x.pass > 0; }),
    'D8 `--json`：ok / 6 行 / 每行 state=pass 且带读数（给门禁与别的工具用的口径）',
    J ? ('rows=' + J.rows.length) : 'JSON.parse 失败');
  // 判据总数是三族「真的跑了那么多」的下界；它们各自的门槛按各自规模写死，防「跑了但每条只跑一项」
  A(!!J && J.totalPass > 200 && relJudge > 120 && tlJudge > 110,
    'D9 三族判据总数：economy ' + (J ? J.totalPass : '?') + ' / relationship ' + relJudge
    + ' / timeline ' + tlJudge + '（各自门槛 200 / 120 / 110）');

  const off = cp.spawnSync(process.execPath, [TOOL, 'offstage', '--jobs', '3'], { cwd: BASE, encoding: 'utf8', timeout: 600000 });
  const offOut = (off.stdout || '') + (off.stderr || '');
  A(off.status === 0 && /套件合计：5 \/ 5/.test(offOut),
    'D10 退场族真跑 rc=0 且汇总「5 / 5 条锁通过」（rc=' + off.status + '）',
    offOut.split('\n').slice(-6).join(' ⏎ '));
  const offJudge = Number((offOut.match(/判据\s+(\d+)\s*项/) || [])[1]);
  A(/退场面（退场[^）]*）全绿/.test(offOut) && offJudge > 250,
    'D11 退场族末行全绿且判据 > 250（实 ' + offJudge + '）');

  console.log('\nFAMILY-SUITE-TOOL: ' + (fail ? 'FAIL ' + fail + '/' + (pass + fail) : 'pass (' + pass + ')'));
  process.exitCode = fail ? 1 : 0;
})();