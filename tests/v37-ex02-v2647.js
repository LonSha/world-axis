#!/usr/bin/env node
// WorldAxis tests/v37-ex02-v2647.js (v2.647.0) — EXV37-02 继承事件 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「人死了以后怎么办」这条命题最容易死在三种假绿上：
//     ① **五栏只搬了三栏**：名号搬了、债丢了 —— 而丢掉的恰恰是后面要追着人跑的那几栏；
//     ② **多继承人时给不出唯一赢家**：并列 / 无人，读起来像「还在商议」，其实是**没有账**；
//     ③ **无继承人时五栏静默消失**：函数返回 ok:true，东西没了。
//   本锁对三面各咬一条，并咬**另一侧**（单继承人必须零冲突直过）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：七处接线逐处点名（与 EXV37-01 同一口径）。
//   B 单继承人：五栏整体移交、零冲突（另一侧）。
//   C 多继承人：逐栏裁定、contest 留痕、赢家唯一、五栏守恒。
//   D 无继承人：进彼方池且**能读回来**（读不回来等于没落）。
//   E 拒收：disabled / missing-fields / bad-heirs / missing-columns / no-such-order / not-heir。
//   N 负控制：删掉「遗嘱优先」那一行 ⇒ C2 必须现形。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex02-v2647: EXV37-02 继承事件 ===');

a(exists('engines/inheritance-event.js'), 'A1: engines/inheritance-event.js 在位');
a(read('index.js').indexOf("'engines/inheritance-event.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/inheritance-event.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/inheritance-event.js': 'inheritanceEvent'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'inheritanceEvent.stat'") >= 0, 'A5: ROUTES 已接');
a(read('core/store.js').indexOf('inheritanceEvent: {') >= 0, 'A6: 骨架已在 defaultWorldState 物化');
a(read('core/store.js').indexOf("'inheritanceEvent.items'") >= 0, 'A7: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'inheritanceEvent.items'") >= 0, 'A8: evict.SITES 已登记');
const src = read('engines/inheritance-event.js');
a(src.indexOf('WA.inheritanceEvent = {') >= 0, 'A9: 自述命名空间 inheritanceEvent 在位');
a(/module:\s*'inheritanceEvent'/.test(src), 'A10: 设置面登记的 module 是真实命名空间');
a(src.indexOf("const COLUMNS = ['keys', 'debts', 'feuds', 'pacts', 'estate'];") >= 0, 'A11: 五栏是单一真源（键名写死一处）');

require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.elsewhere) require('../engines/elsewhere.js');
if (!WA.inheritanceEvent) require('../engines/inheritance-event.js');
const IE = WA.inheritanceEvent;
a(!!IE && typeof IE.onDeath === 'function', 'A12: 装载后 WA.inheritanceEvent.onDeath 可用');

const COLUMNS = ['keys', 'debts', 'feuds', 'pacts', 'estate'];
function fresh() {
  WA.store.transact(function (d) {
    d.inheritanceEvent = { items: {}, _stats: { calls: 0 } };
    d.elsewhere = { rows: [] };
  }, 'v37ex02:reset');
}
const SPEC = {
  keys: ['家主印'], debts: ['欠周记三百'], feuds: ['与柳家结怨'],
  pacts: ['许过柳家一桩亲事'], estate: ['南街铺面一间']
};

// ── B 单继承人：五栏整体移交、零冲突（另一侧）────────────────────────────
fresh();
const b = IE.onDeath(Object.assign({}, SPEC, { who: '沈老爷子', heirs: ['沈砚'], day: 10 }));
a(b.ok === true && b.state === 'settled', 'B1: 单继承人 ⇒ settled（实 ' + b.state + '）');
const bid = b.id;
const brd = IE.read({ id: bid });
const bAll = COLUMNS.every(function (k) { return brd.awards[k] === '沈砚'; });
a(bAll, 'B2: 五栏**逐栏**都归了同一个人（少一栏就是丢了一栏）');
a(COLUMNS.every(function (k) { return (brd.columns[k] || []).length > 0; }), 'B3: 五栏内容都在（没有空着走）');
a((brd.contest || []).length === 0, 'B4: 单继承人 ⇒ 零冲突（contest 为空）');
const again = IE.onDeath(Object.assign({}, SPEC, { who: '沈老爷子', heirs: ['沈砚'], day: 10 }));
a(again.reason === 'already-settled', 'B5: 同一张已结的单不许重开 ⇒ already-settled');

// ── C 多继承人：逐栏裁定 + contest 留痕 + 赢家唯一 ────────────────────────
fresh();
const c = IE.onDeath(Object.assign({}, SPEC, {
  who: '柳老太太', day: 20,
  heirs: [{ who: '柳大', rank: 1 }, { who: '柳二', rank: 2, will: true }]
}));
a(c.ok === true && c.state === 'contested', 'C1: 双继承人 ⇒ contested（实 ' + c.state + '）');
const cid = c.id;
const crd = IE.read({ id: cid });
a((crd.contest || []).length === COLUMNS.length, 'C2: 五栏各一次裁定记录（实 ' + (crd.contest || []).length + ' 条）');
a((crd.contest || []).some(function (x) { return x.winner === '柳二' && x.why === 'will'; }),
  'C3: 遗嘱指名者赢（why=will）—— 亲等近但没被指名的那一位不算');
const winners = Array.from(new Set((crd.contest || []).map(function (x) { return x.winner; })));
a(winners.length === 1 && winners[0] === '柳二', 'C4: 赢家唯一（不许并列，实 ' + winners.join(',') + '）');
a(COLUMNS.every(function (k) { return (crd.columns[k] || []).length > 0 && crd.awards[k]; }),
  'C5: 五栏守恒：每栏都有内容且都有归属（无静默丢）');
// C6/C7 必须排在 D 段之前：D 段会清库（清完再认领只会拿到 no-such-order，
//   那读起来像「认领没判据」，其实是**测试自己把单子擦了**）。
a(IE.claim({ id: cid, heir: '路人', column: 'keys' }).reason === 'not-heir', 'C6: 非继承人认领 ⇒ not-heir');
a(IE.claim({ id: cid, heir: '柳大', column: 'keys' }).reason === 'already-awarded', 'C7: 抢已裁定的那一栏 ⇒ already-awarded');
a(IE.claim({ id: cid, heir: '柳二', column: 'keys' }).ok === true, 'C8: 已裁定给本人的那一栏可以认领（幂等，不重复裁）');

// ── D 无继承人：进彼方池，且能读回来 ──────────────────────────────────
fresh();
const d = IE.onDeath(Object.assign({}, SPEC, { who: '无后老匠', heirs: [], day: 30 }));
a(d.ok === true && d.state === 'orphaned', 'D1: 无继承人 ⇒ orphaned（实 ' + d.state + '）');
a(d.pooled && d.pooled.lines > 0, 'D2: 五栏**逐条**写进彼方池（实 ' + (d.pooled && d.pooled.lines) + ' 条）');
const poolName = d.pool.replace(/^elsewhere:/, '');
// 读法必须走**真读口**：`elsewhere.list()` 只回名字，`view()` 的 `recent` 是**条数**不是内容
//   （写成 `card.recent` 会拿到 3 这个数字，然后 JSON 里当然找不到「家主印」——那是判据写错，不是引擎没落）。
const poolNames = (WA.elsewhere && typeof WA.elsewhere.list === 'function') ? WA.elsewhere.list() : [];
a(Array.isArray(poolNames) && poolNames.indexOf(poolName) >= 0,
  'D3: 彼方池里真有这张卡（' + poolName + '）—— 读不回来等于没落');
const rawRows = ((WA.store.get() || {}).elsewhere || {}).rows || [];
const rawCard = rawRows.filter(function (r) { return r && r.name === poolName; })[0] || null;
// 读的是**台账**那一臂（容量 12），不是 recent（容量 3）：五栏推进 recent 会当场被挤出两条，
//   而「进池」要的是整栏留得住 —— 判据读哪一臂，决定了这条判据证明的到底是哪件事。
const ledgerText = JSON.stringify((rawCard && rawCard.ledger) || []);
a(/家主印/.test(ledgerText) && /欠周记三百/.test(ledgerText), 'D4: 池里读得回名号与债（不是只开了个空卡）');
a((rawCard && rawCard.ledger ? rawCard.ledger.length : 0) === 5, 'D5: 五栏**整栏**都在池里（实 ' +
  (rawCard && rawCard.ledger ? rawCard.ledger.length : 0) + ' 条，不是被容量挤剩三条）');
const pooledView = (WA.elsewhere && typeof WA.elsewhere.view === 'function')
  ? (WA.elsewhere.view() || []).filter(function (r) { return r && r.name === poolName; })[0] : null;
a(!!pooledView && pooledView.place === '彼方', 'D6: 池卡的「在哪」也写进去了（彼方），不是只丢了个名字');
a(d.state === 'orphaned' && IE.read({ id: d.id }).state === 'orphaned', 'D7: 移交单本身也留着（两面都留痕）');

// ── E 拒收 ──────────────────────────────────────────────────────────
a(IE.onDeath({}).reason === 'missing-fields', 'E1: 无名 ⇒ missing-fields');
a(IE.onDeath({ who: '甲', heirs: '乙', keys: ['印'] }).reason === 'bad-heirs', 'E2: heirs 不是数组 ⇒ bad-heirs');
a(IE.onDeath({ who: '甲', heirs: [] }).reason === 'missing-columns', 'E3: 五栏全空 ⇒ missing-columns');
a(IE.read({}).reason === 'missing-fields', 'E4: 读单不给 id ⇒ missing-fields');
a(IE.read({ id: 'inh:none:0' }).reason === 'no-such-order', 'E5: 不存在的单 ⇒ no-such-order');
a(IE.claim({ id: d.id, heir: '柳二', column: 'keys' }).reason === 'no-heirs', 'E6: 无人继承的单不许认领 ⇒ no-heirs');
a(IE.claim({ id: cid, heir: '柳二', column: 'land' }).reason === 'missing-columns', 'E7: 栏名不在五栏里 ⇒ missing-columns（单子已被 D 段清掉也照样先判栏名）');
IE.setSettings({ enabled: false });
a(IE.onDeath(Object.assign({}, SPEC, { who: '丙' })).reason === 'disabled', 'E9: 总开关关闭 ⇒ disabled');
IE.setSettings({ enabled: true });

// ── N 负控制（删遗嘱优先那一行 ⇒ C3 必须现形）───────────────────────────
const REL = 'engines/inheritance-event.js';
const abs = path.join(BASE, REL);
if (process.env.WA_V37_NEG === '1') {
  a(true, 'N-skip: 负控制子进程跳过 N 段（防递归）');
} else {
  const sha0 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
  const backup = fs.readFileSync(abs);
  try {
    const anchor = 'if (a.will !== b.will) return a.will ? -1 : 1;';
    const broken = String(backup).replace(anchor, '/* 负控制：遗嘱优先被删掉 */');
    a(broken !== String(backup), 'N0: 负控制锚点唯一命中（遗嘱优先那一行）');
    fs.writeFileSync(abs, broken);
    const child = require('child_process').spawnSync(process.execPath, [__filename], {
      cwd: BASE, encoding: 'utf8', timeout: 180000, env: Object.assign({}, process.env, { WA_V37_NEG: '1' }) });
    const out = String(child.stdout || '') + String(child.stderr || '');
    a(child.status !== 0 && /✗ C3/.test(out), 'N1: 删掉遗嘱优先 ⇒ C3 现形（判据不是恒真）');
  } finally {
    fs.writeFileSync(abs, backup);
    const sha1 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    a(sha0 === sha1, 'N2: 负控制后源码 sha256 复原（' + sha0.slice(0, 12) + '）');
  }
}

console.log('---\n通过: ' + pass + ' / 失败: ' + fail);
process.exit(fail ? 1 : 0);