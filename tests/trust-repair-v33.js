'use strict';
// V33 EX2：信任修复轴（engines/trust-repair.js）。
//   停火不等于信任：停火后双方守约三次，信任才恢复；中途失约或新结恩怨 ⇒ 又破了，守约清零。
//   每步依据在存档（trustRepair.items）和人物页（panelPeoplePage.render）都能读回。
//   负向：立账前的旧约不算数；彻底释怀不立账；迟到不加不减；第三人的约不算；关闭时零写入。
const assert = require('node:assert/strict');
require('./mock');
const W = require('./ui-gate-sync').fresh().WA;
W.store.init();
const T = W.trustRepair, A = W.appointment, H = W.humanRealism;
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.equal(a, b, m); n++; };

const at = r => W.store.transact(d => { d.evolution.round = r; return true; }, 'test:round');
function reset() {
  W.store.transact(d => {
    d.actors = {}; d.evolution.round = 0;
    d.humanRealism = { actors: {}, grudges: [], log: [] };
    d.trustRepair = { items: {}, _stats: { calls: 0 } };
    return true;
  }, 'test:reset');
}
let rnd = 0;
// 立一条约并按指定结果结算（只走 appointment 的公开写口）。
//   约期 [rnd, rnd+3]，宽限 lateGrace=1 ⇒ rnd 到场 / rnd+2 迟到 / rnd+4 未现身 ⇒ 失约。
function meet(a, b, result) {
  rnd += 10;
  const ap = A.make({ who: a, withWhom: b, place: '东市', from: rnd, to: rnd + 3 });
  assert.ok(ap.ok, 'make ' + JSON.stringify(ap));
  const s = result === '失约' ? A.settle({ id: ap.id, showUp: false, atRound: rnd + 4 })
    : result === '迟到' ? A.settle({ id: ap.id, showUp: true, atRound: rnd + 2 })
    : A.settle({ id: ap.id, showUp: true, atRound: rnd });
  assert.ok(s.ok && s.result === result, 'settle ' + result + ' 实 ' + JSON.stringify(s));
  at(rnd + 5);
  return ap.id;
}
function grudge(who, target, response) {
  const g = H.recordGrudge({ who, target, reason: '当众失信', kind: 'breach_trust', intensity: 40 });
  assert.ok(g.ok, 'recordGrudge ' + JSON.stringify(g));
  if (response) {
    const s = H.settleGrudge(g.grudge.id, { resolution: '登门赔礼', evidence: '当着街坊的面道歉', response });
    assert.ok(s.ok, 'settleGrudge ' + JSON.stringify(s));
  }
  return g.grudge.id;
}
const item = id => ((W.store.get().trustRepair || {}).items || {})[id];
const statusOf = id => (item(id) || {}).status;

// A. 停火 ≠ 信任：守约三次才恢复
reset(); rnd = 0;
const oldAp = meet('纸商', '船工', '到场');           // 立账前的旧约
const g1 = grudge('船工', '纸商', 'truce');
T.tick();
eq(statusOf(g1), 'repairing', 'A1 停火后立账：在修复中');
eq(item(g1).kept, 0, 'A1 立账前的旧约不算守约');
ok(item(g1).base.includes(oldAp), 'A1 旧约记为基线');
meet('纸商', '船工', '到场'); T.tick();
eq(item(g1).kept, 1, 'A2 守约一次');
eq(statusOf(g1), 'repairing', 'A2 一次不够');
meet('船工', '纸商', '到场'); T.tick();          // 约的发起方反过来也算（无序配对）
eq(item(g1).kept, 2, 'A3 反向发起的约同样计入');
meet('纸商', '船工', '到场'); T.tick();
eq(statusOf(g1), 'restored', 'A4 守约三次 ⇒ 已恢复');
T.tick(); T.tick();
eq(item(g1).kept, 3, 'A5 重复 tick 不重复计数');
ok(item(g1).evidence.some(e => e.kind === 'restored'), 'A5 恢复依据写入');

// B. 回落：失约 ⇒ 又破了，守约清零，再守约可重新修复
reset(); rnd = 0;
const g2 = grudge('船工', '纸商', 'accept-repair');
T.tick();
eq(statusOf(g2), 'repairing', 'B0 收下赔偿也立账');
meet('纸商', '船工', '到场'); meet('纸商', '船工', '到场'); T.tick();
eq(item(g2).kept, 2, 'B1 一轮里结了两条约，各计一次');
meet('纸商', '船工', '失约'); T.tick();
eq(statusOf(g2), 'broken', 'B2 失约 ⇒ 又破了');
eq(item(g2).kept, 0, 'B2 守约清零');
meet('纸商', '船工', '到场'); T.tick();
eq(statusOf(g2), 'repairing', 'B3 再守约 ⇒ 重新在修复中');
eq(item(g2).kept, 1, 'B3 从零重新数');

// C. 迟到不加不减；第三人的约不算
reset(); rnd = 0;
const g3 = grudge('船工', '纸商', 'truce');
T.tick();
meet('纸商', '船工', '到场'); T.tick();
meet('纸商', '船工', '迟到'); T.tick();
eq(item(g3).kept, 1, 'C1 迟到不加');
eq(statusOf(g3), 'repairing', 'C1 迟到不破');
ok(item(g3).evidence.some(e => e.kind === 'late'), 'C1 迟到留下依据');
meet('纸商', '过客', '到场'); meet('纸商', '过客', '失约'); T.tick();
eq(item(g3).kept, 1, 'C2 与第三人的约不计入');
eq(statusOf(g3), 'repairing', 'C2 与第三人失约不破');

// D. 新结恩怨 ⇒ 又破了；立账前已有的恩怨不算新
reset(); rnd = 0;
grudge('纸商', '船工');                                  // 立账前已有的另一笔恩怨
const g4 = grudge('船工', '纸商', 'truce');
T.tick();
eq(statusOf(g4), 'repairing', 'D1 立账前已有的恩怨不算新破');
meet('纸商', '船工', '到场'); T.tick();
grudge('纸商', '船工'); T.tick();
eq(statusOf(g4), 'broken', 'D2 立账后新结恩怨 ⇒ 又破了');
eq(item(g4).kept, 0, 'D2 守约清零');

// E. 彻底释怀 / 只是记恨（无回应）不立账
reset(); rnd = 0;
const g5 = grudge('船工', '纸商', 'forgive');
const g6 = grudge('渔娘', '纸商');
T.tick();
ok(!item(g5), 'E1 彻底释怀不立账');
ok(!item(g6), 'E2 没有化解行为的恩怨不立账');
const before = JSON.stringify(H.listGrudges());
T.tick();
eq(JSON.stringify(H.listGrudges()), before, 'E3 tick 不改 humanRealism 的字段');

// F. 读口是快照；关闭时零写入；无事可做时不开事务
reset(); rnd = 0;
const g7 = grudge('船工', '纸商', 'truce');
T.tick();
const v = T.view('纸商');
eq(v.rows.length, 1, 'F1 view 按人读回');
v.rows[0].evidence.push({ text: '篡改' }); v.rows[0].status = 'restored';
eq(statusOf(g7), 'repairing', 'F1 改 view 结果不污染存档');
const calls = W.store.get().trustRepair._stats.calls;
T.tick();
eq(W.store.get().trustRepair._stats.calls, calls, 'F2 无事可做时不写存档');
const REG = W.__settingsRegs.find(x => x.key === 'worldaxis_trust_repair_settings_v1');
const setOn = on => W.settingsBus.saveOrThrow(REG, W.settingsBus.normalize(REG, Object.assign({}, T.getSettings(), { enabled: on })));
setOn(false);
meet('纸商', '船工', '到场');
eq(T.tick().reason, 'disabled', 'F3 关闭时 tick 直接返回');
eq(item(g7).kept, 0, 'F3 关闭时不计数');
setOn(true);

// G. 玩家面：人物页读回状态与依据
reset(); rnd = 0;
W.store.transact(d => { d.people = { p1: { name: '纸商', trust: 30 } }; return true; }, 'test:people');
const g8 = grudge('船工', '纸商', 'truce');
T.tick();
meet('纸商', '船工', '到场'); T.tick();
let html = W.panelPeoplePage.render();
ok(html.includes('与船工的信任：在修复中') && html.includes('守约 1/3'), 'G1 人物页显示「在修复中」与守约进度');
ok(html.includes('守约（1/3）'), 'G1 人物页列出依据事件');
meet('纸商', '船工', '失约'); T.tick();
html = W.panelPeoplePage.render();
ok(html.includes('与船工的信任：又破了') && html.includes('失约，信任又破了'), 'G2 人物页显示「又破了」与依据');
W.store.transact(d => { d.trustRepair.items[g8].target = '<img src=x>'; d.trustRepair.items[g8].who = '纸商'; return true; }, 'test:xss');
ok(!W.panelPeoplePage.render().includes('<img src=x>'), 'G3 名字经转义');
setOn(false);
ok(!W.panelPeoplePage.render().includes('的信任：'), 'G4 关闭后人物页不出信任段');
setOn(true);

// H. 接线：after 链登记、晚于 scheduleLoop.tick；守候按钮补推
const nodes = W.workflow.list ? W.workflow.list() : null;
if (nodes) {
  const me = nodes.find(x => x.id === 'trustRepair.tick'), sl = nodes.find(x => x.id === 'scheduleLoop.tick');
  ok(me && me.chain === 'after' && sl && me.order > sl.order, 'H1 after 链登记且晚于 scheduleLoop.tick');
} else ok(true, 'H1 workflow.list 缺席（跳过）');
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'ui/pages/now-page.js'), 'utf8');
const wait = src.slice(src.indexOf("if (action === 'wait') {"), src.indexOf("if (action === 'seal')"));
ok(wait.indexOf('WA.trustRepair.tick()') > wait.indexOf('WA.scheduleLoop.tick()'), 'H2 守候按钮在日程之后补推信任修复');

// V34 EX4：信任依据按事件全量展开（旧事件与新状态可区分：状态在行首，依据在折叠里）。
reset(); rnd = 0;
W.store.transact(d => { d.people = { p1: { name: '纸商', trust: 30 } }; return true; }, 'test:people-v34');
const e4 = grudge('船工', '纸商', 'truce');
T.tick();
meet('纸商', '船工', '到场'); T.tick();
meet('纸商', '船工', '到场'); T.tick();
meet('纸商', '船工', '到场'); T.tick();
const ev4 = (W.store.get().trustRepair.items[e4] || { evidence: [] }).evidence;
ok(ev4.length >= 3, 'EX4 存档里记下了多轮依据（' + ev4.length + ' 条）');
const ppl4 = W.panelPeoplePage.render();
ok(ppl4.includes('查看信任依据'), 'EX4 人物页给依据一个折叠入口');
const trustFold = ppl4.split('查看信任依据')[1] || '';
eq((trustFold.match(/第 \d+ 轮：/g) || []).length, Math.min(ev4.length, 6), 'EX4 依据按轮次全量列出（不再只留最近 2 条）');
ok(ppl4.includes('与船工的信任：'), 'EX4 状态与依据分处两行（旧事件不冒充本轮状态）');

// V34 OP6：信任容器超限走统一回收（WA.evict.object），保留最近变化者并登记淘汰。
reset();
W.store.transact(d => {
  d.trustRepair = { items: {}, _stats: { calls: 0 } };
  for (let i = 0; i < 205; i += 1) {
    const k = 't' + String(i).padStart(3, '0');
    d.trustRepair.items[k] = { id: k, who: 'w' + i, target: 'x', at: i, status: 'repairing', evidence: [], base: [], prior: [], after: [], seen: [] };
  }
  return true;
}, 'test:seed-trust-cap');
const before6 = (W.evict.evictStat().bySite['trustRepair.items'] || {}).dropped || 0;
grudge('船工', '纸商', 'truce');
T.tick();
const items6 = W.store.get().trustRepair.items;
eq(Object.keys(items6).length, 200, 'OP6 信任容器压回 200');
ok(!items6.t000 && !items6.t004 && !!items6.t204, 'OP6 挤掉的是最旧的 5 条，最近变化者留着');
const st6 = W.evict.evictStat().bySite['trustRepair.items'] || {};
ok((st6.dropped || 0) - before6 >= 5, 'OP6 淘汰记进 WA.evict 的站点账');
ok(Array.isArray(st6.lastWhat) && st6.lastWhat.length > 0, 'OP6 诊断面能读出被挤掉的是哪几条');

console.log('TRUST-REPAIR-V33: pass（' + n + ' 项）');
