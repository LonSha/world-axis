'use strict';
// V33 EX1：人物日程闭环（engines/schedule-loop.js）。
//   一条人物之间的约：确认 → 动身 → 抵达 → 结算 → 后果，每一步在存档（scheduleLoop.items）
//   和手札「此刻 → 今日行程」（panelNowPage.render）都能读回。
//   负向：玩家的约只读不写；所在地不明不动身；关闭时零写入；等候方的信不冒充「事先捎话」。
const assert = require('node:assert/strict');
require('./mock');
const W = require('./ui-gate-sync').fresh().WA;
W.store.init();
const L = W.scheduleLoop, A = W.appointment;
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.equal(a, b, m); n++; };

const at = r => W.store.transact(d => { d.evolution.round = r; return true; }, 'test:round');
function reset() {
  W.store.transact(d => {
    d.actors = {}; d.chronicle = []; d.evolution.round = 0;
    d.world = d.world || {}; d.world.journeys = [];
    d.scheduleLoop = { items: {}, _stats: { calls: 0 } };
    return true;
  }, 'test:reset');
}
let mapped = false;
function map() {
  if (mapped) return;
  for (const p of ['北埠', '东市', '南巷']) ok(W.world.addPlace({ name: p }).ok, 'addPlace ' + p);
  ok(W.world.addRoad('北埠', '东市', 10).ok && W.world.addRoad('南巷', '东市', 10).ok, 'addRoad');
  mapped = true;
}
// world 只认行程：登记一条已抵达的行程作为所在地
function placeAt(who, place) {
  W.store.transact(d => { d.world.journeys.push({ person: who, from: place, to: place, status: 'arrived', left: 0, total: 0 }); return true; }, 'test:place');
}
const walk = (people) => W.world.advance(10, { channel: 'person', people });
const steps = id => (((W.store.get().scheduleLoop || {}).items || {})[id] || { steps: [] }).steps.map(s => s.step);
const row = (who, id) => A.view({ who }).appointments.find(x => x.id === id);

// A. 双方赴约：确认 → 动身 → 抵达 → 到场
reset(); map();
placeAt('纸商', '北埠'); placeAt('船工', '南巷');
const a = A.make({ who: '纸商', withWhom: '船工', place: '东市', from: 2, to: 3 });
ok(a.ok, 'A0 立约');
at(0); L.tick();
eq(steps(a.id).join(','), 'confirmed', 'A1 第一次看到只记确认，不提前动身');
eq(W.world.where('纸商').place, '北埠', 'A1 约期前 lead 轮之外不动身');
at(1); L.tick();
ok(W.world.where('纸商').inTransit && W.world.where('船工').inTransit, 'A2 约期前一轮双方动身');
ok(steps(a.id).filter(s => s === 'departed').length === 2, 'A2 两条动身各记一次');
walk(['纸商', '船工']);
at(2); L.tick();
eq(row('纸商', a.id).result, '到场', 'A3 同在约定地点 ⇒ 到场');
ok(steps(a.id).filter(s => s === 'arrived').length === 2, 'A3 两人抵达各记一次');
ok(steps(a.id).includes('settled'), 'A3 结算记入');
at(3); L.tick(); at(4); L.tick();
ok(steps(a.id).filter(s => s === 'departed').length === 2, 'A4 结算后不再重复动身');
eq(L.today().rows.find(x => x.id === a.id).result, '到场', 'A5 today() 读回结算结果');

// B. 一方没出门（出发地没登记）⇒ 失约 + 等的人捎信 + 痕迹
reset();
placeAt('纸商', '北埠');
const b = A.make({ who: '纸商', withWhom: '过客', place: '东市', from: 2, to: 3 });
at(1); L.tick();
ok(steps(b.id).includes('no-origin'), 'B1 所在地没登记 ⇒ 记「没法动身」，不猜出发地');
eq(W.world.where('过客').inTransit, false, 'B1 位置不明的一方没有被派上路');
walk(['纸商']);
at(2); L.tick(); at(3); L.tick();
eq(row('纸商', b.id).result, '未到', 'B2 约期内没碰上不提前判失约');
at(4); L.tick();
eq(row('纸商', b.id).result, '失约', 'B3 过了约期 ⇒ 失约');
const letter = (W.store.get().chronicle || []).find(x => x && x.kind === 'letter' && x.about === 'schedule:' + b.id);
ok(letter && letter.from === '纸商' && letter.to === '过客', 'B4 等过的一方给缺席的一方捎信');
ok(steps(b.id).includes('letter'), 'B4 捎信记入步骤');
ok(!(W.store.get().chronicle || []).some(x => x && x.kind === 'letter' && x.about === b.id),
  'B5 信的 about 不借用约定 id（否则 absence 会读成「事先捎过话」）');
ok(A.buildBlock('过客').includes('双方之间没有捎过话'), 'B5 缺席方的知情面仍是「没有捎过话」（appointment.buildBlock 落空段）');
at(5); L.tick();
eq((W.store.get().chronicle || []).filter(x => x && x.kind === 'letter' && x.about === 'schedule:' + b.id).length, 1, 'B6 信只寄一次');

// C. 玩家的约只读：不替玩家动身、不替玩家结算
reset();
placeAt('你', '北埠'); placeAt('船工', '南巷');
const c = A.make({ who: '船工', withWhom: '你', place: '东市', from: 1, to: 2 });
for (let r = 0; r <= 4; r++) { at(r); L.tick(); }
eq(row('船工', c.id).result, '未到', 'C1 玩家参与的约不被结算');
eq(W.world.where('你').place, '北埠', 'C2 不替玩家动身');
eq(W.world.where('船工').place, '南巷', 'C2 对方也不被派上路（约的另一半是玩家）');
eq(steps(c.id).join(','), 'confirmed', 'C3 只记确认');
ok(L.today().rows.find(x => x.id === c.id).player === true, 'C4 today() 标出玩家的约');

// D. 关闭：零写入
reset();
placeAt('纸商', '北埠'); placeAt('船工', '南巷');
const dd = A.make({ who: '纸商', withWhom: '船工', place: '东市', from: 1, to: 2 });
const REG = W.__settingsRegs.find(x => x.key === 'worldaxis_schedule_loop_settings_v1');
const setOn = on => W.settingsBus.saveOrThrow(REG, W.settingsBus.normalize(REG, Object.assign({}, L.getSettings(), { enabled: on })));
setOn(false);
at(1); eq(L.tick().reason, 'disabled', 'D1 关闭时 tick 直接返回');
eq(steps(dd.id).length, 0, 'D2 关闭时不记步骤');
eq(W.world.where('纸商').place, '北埠', 'D2 关闭时不动身');
setOn(true);

// E. 玩家面：此刻页「今日行程」读回步骤
reset();
placeAt('纸商', '北埠'); placeAt('船工', '南巷');
const e = A.make({ who: '纸商', withWhom: '船工', place: '东市', from: 2, to: 3 });
at(1); L.tick();
W.store.transact(d => { d.clock = Object.assign({}, d.clock || {}, { label: '第一日 辰时' }); return true; }, 'test:clock');
const html = W.panelNowPage.render();
ok(html.includes('今日行程'), 'E1 此刻页有「今日行程」');
ok(html.includes('纸商与船工约在东市') && html.includes('纸商从北埠动身去东市'), 'E2 行程卡列出约定与动身步骤');
ok(!html.includes('<script'), 'E3 行程卡不出未转义标签');
W.store.transact(d => { d.actors['纸商'].appointments[0].place = '<b>东市</b>'; return true; }, 'test:xss');
ok(!W.panelNowPage.render().includes('<b>东市</b>'), 'E4 地点名经转义');
setOn(false);
ok(!W.panelNowPage.render().includes('今日行程'), 'E5 关闭后此刻页不出行程卡');
setOn(true);

// G. 此刻页「守候一轮」带动人物日程（守候只推轮次、不跑 after 链）
reset();
placeAt('纸商', '北埠'); placeAt('船工', '南巷');
const g = A.make({ who: '纸商', withWhom: '船工', place: '东市', from: 1, to: 2 });
at(0);
W.evolution.tick();
ok(steps(g.id).length === 0, 'G0 只推 evolution 轮次时日程不动（这正是缺口）');
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'ui/pages/now-page.js'), 'utf8');
const wait = src.slice(src.indexOf("if (action === 'wait') {"), src.indexOf("if (action === 'seal')"));
ok(wait.includes('WA.scheduleLoop.tick()'), 'G1 守候按钮在推轮次之后补推一次日程');
W.scheduleLoop.tick();
ok(W.world.where('纸商').inTransit, 'G2 补推后约期内的人物动身');

// F. 接线：after 链登记、晚于 evolution.tick
const nodes = W.workflow.list ? W.workflow.list() : null;
if (nodes) {
  const me = nodes.find(x => x.id === 'scheduleLoop.tick'), evo = nodes.find(x => x.id === 'evolution.tick');
  ok(me && me.chain === 'after' && evo && me.order > evo.order, 'F1 after 链登记且晚于 evolution.tick');
} else ok(true, 'F1 workflow.list 缺席（跳过）');

// V34 EX3：今日行程按约定展开履约步骤（不再只留最近 4 条）。
reset();
placeAt('纸商', '北埠'); placeAt('船工', '南巷');
const x3 = A.make({ who: '纸商', withWhom: '船工', place: '东市', from: 0, to: 3 });
ok(x3.ok, 'EX3 立约');
at(0); L.tick();
for (let i = 1; i <= 5; i += 1) { at(i); L.tick(); }
const nowHtml = W.panelNowPage.render();
ok(nowHtml.includes('约定复盘'), 'EX3 行程卡把履约步骤收进「约定复盘」');
const fold = nowHtml.split('约定复盘')[1] || '';
ok(fold.includes('第 0 轮：') && fold.includes('第 4 轮：'), 'EX3 步骤全量展开（从立约到结算都在，不截成最近 4 条）');
const stepCount = (W.store.get().scheduleLoop.items[x3.id] || { steps: [] }).steps.length;
eq((fold.match(/第 \d+ 轮：/g) || []).length, stepCount, 'EX3 页面上列出的步骤数 = 存档里的步骤数');

// V34 OP5：日程容器超限走统一回收（WA.evict.object），诊断面可查丢了哪几条。
reset();
W.store.transact(d => {
  d.scheduleLoop = { items: {}, _stats: { calls: 0 } };
  for (let i = 0; i < 205; i += 1) {
    const k = 'k' + String(i).padStart(3, '0');
    d.scheduleLoop.items[k] = { id: k, at: i, steps: [], flags: {} };
  }
  return true;
}, 'test:seed-schedule-cap');
const before5 = (W.evict.evictStat().bySite['scheduleLoop.items'] || {}).dropped || 0;
placeAt('纸商', '北埠'); placeAt('船工', '南巷');
A.make({ who: '纸商', withWhom: '船工', place: '东市', from: 0, to: 0 });
at(0); L.tick();
const items5 = W.store.get().scheduleLoop.items;
eq(Object.keys(items5).length, 200, 'OP5 日程容器压回 200');
ok(!items5.k000 && !items5.k004 && !!items5.k204, 'OP5 挤掉的是最旧的 5 条，最新的留着');
const st5 = W.evict.evictStat().bySite['scheduleLoop.items'] || {};
ok((st5.dropped || 0) - before5 >= 5, 'OP5 淘汰记进 WA.evict 的站点账（不再静默丢弃）');
ok(Array.isArray(st5.lastWhat) && st5.lastWhat.length > 0, 'OP5 诊断面能读出被挤掉的是哪几条');

console.log('SCHEDULE-LOOP-V33: pass（' + n + ' 项）');