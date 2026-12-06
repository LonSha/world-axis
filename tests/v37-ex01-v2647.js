#!/usr/bin/env node
// WorldAxis tests/v37-ex01-v2647.js (v2.647.0) — EXV37-01 好感衰减与修复 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「好感会随时间凉下去」这条命题最容易死在三种假绿上：
//     ① **只在第一次算对**：tick 一次掉一档，tick 两次还掉一档（没累加）——「一直不见面」
//        与「只见了一次」在读数上同形；
//     ② **没有下限**：掉到负档、或掉穿五档表——读数变成一个不存在的档名；
//     ③ **修复无上界**：repair 一路加到「倾心」，把没发生过的热度修出来。
//   本锁对三面各咬一条，并且**两侧都咬**（该掉的必须掉、不该掉的必须不动）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：文件在位、七处接线（index LOAD_ORDER / run.js LOAD / MODULE_EXPORTS /
//     ROUTES / 骨架物化 / __BOUNDED_CAPS / evict.SITES）逐处点名。
//   B 机制：30 天掉一档 · 60 天掉两档 · 90 天仍是两档（下限）· 0 天零变化（另一侧）。
//   C 事件：cut 掉一档且留痕 · repair 回一档且留痕 · repair 不超过基准档（上界）。
//   D 速率：同一 30 天，热的性子与冷的性子结果**不同**（速率真的读 temperament）。
//   E 拒收：disabled / missing-fields / missing / bad-tier / bad-days / bad-cause 逐条。
//   F 玩家面：`ui/pages/people-page.js` 真读 `WA.affectionDecay`（读数器口径：不可见 → 可见）。
//   N 负控制：把 STEP_DAYS 改成 1 ⇒ B1 必须现形（判据不是恒真）。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex01-v2647: EXV37-01 好感衰减与修复 ===');

// ── A 装载面 ────────────────────────────────────────────────────────────
a(exists('engines/affection-decay.js'), 'A1: engines/affection-decay.js 在位');
a(read('index.js').indexOf("'engines/affection-decay.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/affection-decay.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/affection-decay.js': 'affectionDecay'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'affectionDecay.stat'") >= 0, 'A5: ROUTES 已接');
a(read('core/store.js').indexOf('affectionDecay: {') >= 0, 'A6: 骨架已在 defaultWorldState 物化');
a(read('core/store.js').indexOf("'affectionDecay.items'") >= 0, 'A7: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'affectionDecay.items'") >= 0, 'A8: evict.SITES 已登记');
const src = read('engines/affection-decay.js');
a(src.indexOf('WA.affectionDecay = {') >= 0, 'A9: 自述命名空间 affectionDecay 在位');
a(/module:\s*'affectionDecay'/.test(src), 'A10: 设置面登记的 module 是真实命名空间（不是 core）');

// ── 宿主装配：只装必需的三个真模块（mock 宿主壳 + 真 store + 真 temperament）──
require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.temperament) require('../engines/temperament.js');
if (!WA.affectionDecay) require('../engines/affection-decay.js');
const AD = WA.affectionDecay;
a(!!AD && typeof AD.tick === 'function', 'A11: 装载后 WA.affectionDecay.tick 可用');
a(!!WA.store && typeof WA.store.transact === 'function', 'A12: 宿主 store 可用');

// ── B 机制（两侧都咬）──────────────────────────────────────────────────
const fresh = function () {
  const d = WA.store.get();
  d.affectionDecay = { items: {}, _stats: { calls: 0 } };
  WA.store.transact(function (draft) { draft.affectionDecay = { items: {}, _stats: { calls: 0 } }; }, 'v37ex01:reset');
};
fresh();
const t0 = AD.track({ who: '沈砚', inner: '倾心', outer: '亲昵', day: 0 });
a(t0.ok === true && t0.inner === '倾心' && t0.outer === '亲昵', 'B0: 登记成功且档名原样返回（' + t0.inner + '/' + t0.outer + '）');
const tk30 = AD.tick({ days: 30, day: 30 });
const r30 = tk30.rows[0];
a(tk30.ok === true && r30.inner === '在意' && r30.outer === '熟络', 'B1: 30 天不见 ⇒ 双轴各掉一档（' + r30.inner + '/' + r30.outer + '）');
const tk60 = AD.tick({ days: 30, day: 60 });
const r60 = tk60.rows[0];
a(r60.inner === '平常' && r60.outer === '如常', 'B2: 再 30 天（累计 60）⇒ 再掉一档（' + r60.inner + '/' + r60.outer + '）');
const tk90 = AD.tick({ days: 30, day: 90 });
const r90 = tk90.rows[0];
a(r90.inner === '平常' && r90.outer === '如常', 'B3: 再 30 天（累计 90）⇒ **不再掉**（硬下限两档，实 ' + r90.inner + '/' + r90.outer + '）');
a(r90.floor === true && r90.drop === AD.MAX_DROP, 'B4: 下限档位如实报出（drop=' + r90.drop + ' = MAX_DROP）');
fresh();
AD.track({ who: '苏栖', inner: '平常', outer: '如常', day: 0 });
const tk0 = AD.tick({ days: 0, day: 0 });
a(tk0.rows[0].inner === '平常' && tk0.rows[0].outer === '如常' && tk0.rows[0].moved === false, 'B5: 0 天 ⇒ 零变化（另一侧：不该掉的一档都不许掉）');
const rv = AD.read({ who: '苏栖' });
a(rv.ok === true && rv.inner === '平常' && rv.gone === 0, 'B6: read 读回现场（gone=0）');
a(rv.tiers === undefined && Array.isArray(rv.log), 'B7: read 带留痕（log 是数组）');

// ── C 事件（cut / repair 两侧）──────────────────────────────────────────
fresh();
AD.track({ who: '陆昀', inner: '在意', outer: '熟络', day: 0 });
const c1 = AD.cut({ who: '陆昀', why: '背约', day: 5 });
a(c1.ok === true && c1.inner === '平常' && c1.outer === '如常', 'C1: cut ⇒ 双轴各掉一档（' + c1.inner + '/' + c1.outer + '）');
const after = AD.read({ who: '陆昀' });
a(after.log.some(function (x) { return x.kind === 'cut' && x.why === '背约'; }), 'C2: cut 留痕且带原因（背约）');
const rp = AD.repair({ who: '陆昀', how: '当面赔礼', day: 6 });
a(rp.ok === true && rp.inner === '在意' && rp.outer === '熟络', 'C3: repair ⇒ 双轴各回一档（' + rp.inner + '/' + rp.outer + '）');
const rp2 = AD.repair({ who: '陆昀', how: '再赔一次', day: 7 });
a(rp2.inner === '在意' && rp2.outer === '熟络' && rp2.capped === true, 'C4: 再修一次 ⇒ **不超过基准档**（上界：修不出没发生过的热度）');
const after2 = AD.read({ who: '陆昀' });
a(after2.log.some(function (x) { return x.kind === 'repair' && x.how === '再赔一次'; }), 'C5: repair 留痕且带做法');

// ── D 速率（真读 temperament，不是写死）────────────────────────────────
//   注意 `temperament.setTemperament` 有一条**自己的**拒收：底色与习惯同层 ⇒ `same-layer`。
//   所以这里必须给两层**不同的**用字（第一次写成 `'急躁','急躁'` 就被它当场拒收，
//   而拒收之后 `read` 只会回 `missing` —— 本锁的 D 段正是靠这条读数抓到的）。
fresh();
const tset1 = WA.temperament.setTemperament('热性子', '急躁', '热络', []);
const tset2 = WA.temperament.setTemperament('冷性子', '冷淡', '疏远', []);
a(tset1.ok === true && tset2.ok === true, 'D0: 两个人的性情都登记成功（ok=' + tset1.ok + '/' + tset2.ok + '）');
AD.track({ who: '热性子', inner: '倾心', outer: '亲昵', day: 0 });
AD.track({ who: '冷性子', inner: '倾心', outer: '亲昵', day: 0 });
const tkD = AD.tick({ days: 20, day: 20 });
const hot = tkD.rows.filter(function (r) { return r.who === '热性子'; })[0];
const cold = tkD.rows.filter(function (r) { return r.who === '冷性子'; })[0];
a(hot.drop === 1, 'D1: 热性子 20 天就掉一档（速率 1.5，实 drop=' + hot.drop + '）');
a(cold.drop === 0, 'D2: 冷性子 20 天还不掉（速率 0.5，实 drop=' + cold.drop + '）');
a(hot.drop !== cold.drop, 'D3: 同一 20 天、两种性子结果**不同**（速率确实读到了 temperament）');
const rr = AD.read({ who: '热性子' });
a(rr.rate && rr.rate.mult === 1.5 && String(rr.rate.from).indexOf('fast:') === 0, 'D4: read 把速率来源如实报出（' + (rr.rate && rr.rate.from) + '）');

// ── E 拒收（逐条）──────────────────────────────────────────────────────
a(AD.track({}).reason === 'missing-fields', 'E1: 无名 ⇒ missing-fields');
a(AD.track({ who: '某人', inner: 9 }).reason === 'bad-tier', 'E2: 档位越界 ⇒ bad-tier');
a(AD.track({ who: '某人2' }).reason === 'missing-fields', 'E3: 两轴全空 ⇒ missing-fields');
a(AD.tick({ days: -1 }).reason === 'bad-days', 'E4: 负天数 ⇒ bad-days');
a(AD.tick({}).reason === 'bad-days', 'E5: 缺天数 ⇒ bad-days');
a(AD.cut({ who: '不在册', why: '背约' }).reason === 'missing', 'E6: 未登记的人 ⇒ missing（不凭空建行）');
a(AD.cut({ who: '热性子' }).reason === 'bad-cause', 'E7: 断关系无原因 ⇒ bad-cause');
a(AD.repair({ who: '热性子' }).reason === 'bad-cause', 'E8: 修复无做法 ⇒ bad-cause');
AD.setSettings({ enabled: false });
a(AD.tick({ days: 30 }).reason === 'disabled', 'E9: 总开关关闭 ⇒ disabled');
AD.setSettings({ enabled: true });

// ── F 玩家面（读数器口径：不可见 → 可见）───────────────────────────────
const people = read('ui/pages/people-page.js');
a(people.indexOf('WA.affectionDecay') >= 0, 'F1: ui/pages/people-page.js 真读 WA.affectionDecay（读数器口径：可见）');
const fc = require('child_process').spawnSync(process.execPath, ['tools/face-coverage.js', '--grep', 'affection-decay'], { cwd: BASE, encoding: 'utf8', timeout: 120000 });
a(fc.status === 0 && String(fc.stdout).indexOf('affection-decay.js') < 0, 'F2: 读数器不再把 affection-decay 列进「玩家面不可见」');

// ── N 负控制（打在真源码的临时副本上，try/finally + sha256 双兜）─────────
//   子进程用环境变量 WA_V37_NEG=1 短路 N 段本身 —— 否则负控制会**递归调用自己**，
//   那不是「判据被咬」，那是脚本自己把自己跑死（本仓点名的同族病：判据自带回环）。
const REL = 'engines/affection-decay.js';
const abs = path.join(BASE, REL);
if (process.env.WA_V37_NEG === '1') {
  a(true, 'N-skip: 负控制子进程跳过 N 段（防递归）');
} else {
  const sha0 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
  const backup = fs.readFileSync(abs);
  try {
    const broken = String(backup).replace('const STEP_DAYS = 30;', 'const STEP_DAYS = 1;');
    a(broken !== String(backup), 'N0: 负控制锚点唯一命中（STEP_DAYS = 30 只出现一次）');
    fs.writeFileSync(abs, broken);
    const child = require('child_process').spawnSync(process.execPath, [__filename], {
      cwd: BASE, encoding: 'utf8', timeout: 180000, env: Object.assign({}, process.env, { WA_V37_NEG: '1' }) });
    const out = String(child.stdout || '') + String(child.stderr || '');
    a(child.status !== 0 && /✗ B1/.test(out), 'N1: 把 STEP_DAYS 改成 1 ⇒ B1 现形（判据不是恒真）');
  } finally {
    fs.writeFileSync(abs, backup);
    const sha1 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    a(sha0 === sha1, 'N2: 负控制后源码 sha256 复原（' + sha0.slice(0, 12) + '）');
  }
}

console.log('---\n通过: ' + pass + ' / 失败: ' + fail);
process.exit(fail ? 1 : 0);
