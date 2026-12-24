'use strict';
/**
 * V40 读数对账（v2.654.0）· 第 39 期「全量回归 + 读数对账」
 *
 * ── 它治什么 ────────────────────────────────────────────────────
 *   交付记录里最容易被写坏的不是代码，是**读数**：一句「账本 778 / 786 / 764 / 1195」
 *   抄错一位、或改完代码忘了重生成，计划书就成了不可复算的文学。
 *
 *   这一把锁只做一件事：**把计划书里写的读数，与现场重算的读数逐项对账。**
 *   计划书是**唯一真源**（人读的那份），现场是**可复算**的那份；不一致就红，并打印两边。
 *
 * ── 对账三组 ────────────────────────────────────────────────────
 *   R1 账本（`tests/module-registry-ledger.json`）—— 文件 / ns / 装载边 / 调用引用
 *   R2 契约串（`tests/export_contract.txt`）—— 字符数 / ns 数 / 读口数
 *   R3 拒收码（跑 `tests/reject-code-gate.js`）—— 产品文件 / 内联码 / 见证 / 死表 / 基线
 *   R4 锁面：V40 锁逐把复跑（**这就是「全量」里 V40 那一半**），项数相加必须等于计划书写的那一数
 *   R5 计划书自身：把上面四组与计划书尾部「累计读数」逐字比
 *
 *   为什么 R4 要真跑而不是数文件：文件数会骗人（一把锁能只剩 3 项还叫「在」）。
 *   项数相加是唯一能证明「24 把锁 1200 项」不是抄来的方式。
 */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function runNode(args, timeout) {
  try {
    return { ok: true, out: cp.execSync('node ' + args, { cwd: BASE, encoding: 'utf8', timeout: timeout || 240000, stdio: ['ignore', 'pipe', 'pipe'] }) };
  } catch (e) { return { ok: false, out: String((e.stdout || '') + (e.stderr || '')) }; }
}
function num(re, text) { const m = re.exec(text); return m ? Number(String(m[1]).replace(/,/g, '')) : NaN; }
/** 取**最后一条**：计划书尾部会同时出现旧批次的读数，取第一条会拿到上一批的数（批 25 首跑就咬了这一口）。 */
function lastNum(re, text) {
  const g = new RegExp(re.source, 'g');
  let m, hit = null;
  while ((m = g.exec(text)) !== null) hit = m;
  return hit ? Number(String(hit[1]).replace(/,/g, '')) : NaN;
}

// ===== 现场重算 =====
const ledger = JSON.parse(read('tests/module-registry-ledger.json'));
const meas = {
  files: ledger.loadedCount,
  ns: ledger.nsCount,
  edges: ledger.totals && ledger.totals.loadEdges,
  refs: ledger.totals && ledger.totals.callRefs
};

const contract = read('tests/export_contract.txt');
let cNs = 0, cMem = 0;
contract.split('|').forEach(function (seg) {
  const i = seg.indexOf(':');
  if (i < 0) return;
  cNs++;
  cMem += seg.slice(i + 1).trim().split(/\s+/).filter(Boolean).length;
});
meas.chars = contract.length;
meas.cNs = cNs;
meas.cMem = cMem;

const rej = runNode('tests/reject-code-gate.js', 180000).out;
meas.prodFiles = num(/产品文件 (\d+) 个/, rej);
meas.codes = num(/内联拒收码 (\d+) 个/, rej);
meas.witness = num(/见证 (\d+)/, rej);
meas.dead = num(/死表 (\d+)/, rej);
meas.base = num(/基线 (\d+)/, rej);

// ===== 锁面复跑（V40 那一半的「全量」）=====
// 注意：本文件故意**不叫** v40-*.js —— 否则它会被自己扫进来并递归跑一遍（且会改变它自己要数的那个数）。
//  对账器不进 V40 锁账：它数的是「那 24 把业务锁」。
const lockFiles = fs.readdirSync(path.join(BASE, 'tests')).filter(function (f) { return /^v40-.*\.js$/.test(f); }).sort();
let lockItems = 0;
const lockRed = [];
const lockDetail = [];
lockFiles.forEach(function (f) {
  const r = runNode('tests/' + f, 240000);
  let n = NaN;
  const pairs = [];
  const rex = /(\d+)\s*[\/／]\s*(\d+)\s*$/gm;
  let m;
  while ((m = rex.exec(r.out)) !== null) pairs.push(m);
  if (pairs.length) n = Number(pairs[pairs.length - 1][2]);
  if (isNaN(n)) {
    const q = r.out.match(/（(\d+) 项）/g);
    if (q) n = Number(q[q.length - 1].replace(/\D/g, ''));
  }
  if (!r.ok || isNaN(n)) { lockRed.push(f); return; }
  lockItems += n;
  lockDetail.push(f.replace('v40-', '').replace('-v2654.js', '') + '=' + n);
});
meas.locks = lockFiles.length;
meas.lockItems = lockItems;

// ===== 计划书声称的读数（唯一真源）=====
const plan = read('plans/V40_MASTER_PLAN.md');
const tail = plan.slice(-6000);
const _lockRe = /(\d+) 项 \/ (\d+) 把锁/g;
let _lm, mLockLine = [];
while ((_lm = _lockRe.exec(tail)) !== null) mLockLine = _lm;   // 同样只认最后一条
const claim = {
  items: mLockLine[1] ? Number(mLockLine[1]) : NaN,
  locks: mLockLine[2] ? Number(mLockLine[2]) : NaN,
  files: lastNum(/文件 (\d+) \/ ns (\d+) \/ 装载边 (\d+) \/ 调用引用 (\d+)/, tail),
  ns: lastNum(/文件 \d+ \/ ns (\d+) \//, tail),
  edges: lastNum(/装载边 (\d+) \/ 调用引用/, tail),
  refs: lastNum(/调用引用 (\d+)/, tail),
  // 契约串字符数：**同一行**、且至少四位数（避免抓成下一句里的「24 把锁」这类小数——批 25 二跑咬的）
  chars: lastNum(/FROZEN2800[^\n]{0,40}?([\d][\d,]{3,})/, tail),
  prodFiles: lastNum(/产品文件 (\d+) \/ 内联码/, tail),
  codes: lastNum(/内联码 (\d+) \/ 见证/, tail),
  witness: lastNum(/见证 (\d+) \/ 死表/, tail),
  dead: lastNum(/死表 (\d+) \/ 基线/, tail),
  base: lastNum(/基线 (\d+)/, tail)
};

// ===== 对账 =====
function eq(name, measured, claimed) {
  a(measured === claimed, '对账 ' + name + '：现场 ' + measured + ' / 计划书 ' + claimed);
  return [name, measured, claimed, measured === claimed];
}
const rows = [];
rows.push(eq('账本·文件', meas.files, claim.files));
rows.push(eq('账本·ns', meas.ns, claim.ns));
rows.push(eq('账本·装载边', meas.edges, claim.edges));
rows.push(eq('账本·调用引用', meas.refs, claim.refs));
rows.push(eq('契约·字符数', meas.chars, claim.chars));
rows.push(eq('拒收·产品文件', meas.prodFiles, claim.prodFiles));
rows.push(eq('拒收·内联码', meas.codes, claim.codes));
rows.push(eq('拒收·见证', meas.witness, claim.witness));
rows.push(eq('拒收·死表', meas.dead, claim.dead));
rows.push(eq('拒收·基线', meas.base, claim.base));
rows.push(eq('锁数', meas.locks, claim.locks));
rows.push(eq('锁项数相加', meas.lockItems, claim.items));

// 内部自洽（不需要计划书参与的三条：防止两边一起错）
//   v2.656.0（V42 跟位）：712/3922 → **713/3924**。多出的一个命名空间是 `epistemicMask`（认知图：
  //     `engines/epistemic-mask.js` 的读口与遮罩读数被跨文件消费），成员 +2。判据形态一字未改：
  //     仍是「生成器口径」，写死的数字跟着现场走，不靠放宽取数范围来平账。
  //   v2.666.0（R368 跟位）：713/3924 → **719/3945**。六个命名空间与二十一个成员是 R366 缝合批的
  //     六台脚手架引擎（vacancySignal / protocolRepair / quoteEvidence / themeCycleDedupe /
  //     resistanceLease / prefixReplayCache）——契约串现场 ns 719 / members 3945 / 46,281 字符。
  //     判据形态一字未改：仍是「生成器口径」，写死的数字跟着现场走。
  //   v2.670.0（R392 跟位）：727/3960 → **727/3962**。多出的两个成员是 R389 的 `workflow.lateFail`
  //     与 R390 的 `store.persistedState`（都是新导出接真消费方后进契约面）——命名空间数不变。
  //     契约串现场 727 / 3962 / 46,515 字符。判据形态一字未改：仍是「生成器口径」，数字跟着现场走。
  a(cNs === 727 && cMem === 3962, '契约内部：ns 727 / 读口 3962（生成器口径；v2.670.0 跟位 3960 → 3962 = lateFail + persistedState）');
a(lockRed.length === 0, 'V40 锁逐把复跑全绿（红: ' + (lockRed.join(',') || '无') + '）');
a(meas.lockItems > 0 && meas.locks >= 24, '锁面未收缩：' + meas.locks + ' 把 / ' + meas.lockItems + ' 项');

// ===== 打印对账表 =====
console.log('');
console.log('项 | 现场 | 计划书 | 一致');
rows.forEach(function (r) { console.log(r[0] + ' | ' + r[1] + ' | ' + r[2] + ' | ' + (r[3] ? '✓' : '✗')); });
console.log('');
console.log('锁明细: ' + lockDetail.join(' · '));
console.log('');
console.log('V40-RECONCILE: ' + (fail ? 'FAIL ' + fail + ' / ' + (pass + fail) : 'pass（' + pass + ' 项）'));
process.exit(fail ? 1 : 0);