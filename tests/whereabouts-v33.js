'use strict';
// V33 EX3：地图三账合一（engines/whereabouts.js + 地图页「人在哪」+ 人物卡所在地）。
//   同一人在地图、人物页、此刻页（今日行程）三处位置一致：三处都读 whereabouts，措辞只有一份。
//   负向：读口零写入；位置不明不猜；世界钟没有 ISO 时刻时不编到站时间；名字经转义。
const assert = require('node:assert/strict');
require('./mock');
const W = require('./ui-gate-sync').fresh().WA;
W.store.init();
const X = W.whereabouts;
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.equal(a, b, m); n++; };

for (const p of ['北埠', '东市', '南巷']) ok(W.world.addPlace({ name: p }).ok, 'addPlace ' + p);
ok(W.world.addRoad('北埠', '东市', 30).ok, 'addRoad');
W.store.transact(d => {
  d.people = { a: { name: '纸商' }, b: { name: '船工' }, c: { name: '过客' } };
  d.world.journeys = d.world.journeys || [];
  d.world.journeys.push({ person: '船工', from: '南巷', to: '南巷', status: 'arrived', left: 0, total: 0 });
  d.world.journeys.push({ person: '纸商', from: '北埠', to: '北埠', status: 'arrived', left: 0, total: 0 });
  d.clock = Object.assign({}, d.clock || {}, { label: '第一日 辰时', iso: '2026-03-01T08:00' });
  return true;
}, 'test:seed');
const plan = W.travelDesk.plan({ from: '北埠', to: '东市' });
ok(plan.ok && W.travelDesk.commit('depart', { person: '纸商', from: '北埠', to: '东市', stamp: plan.stamp }).ok, 'seed 纸商动身');

// A. 单人读口
const a = X.of('纸商');
ok(a.ok && a.inTransit && a.from === '北埠' && a.to === '东市', 'A1 在途起止');
eq(a.text, W.world.where('纸商').inTransit ? '在路上（北埠 → 东市，还剩 ' + W.world.where('纸商').left + ' 分钟）' : '', 'A1 措辞与 world.where 同源');
eq(a.eta, '2026-03-01 08:' + String(W.world.where('纸商').left).padStart(2, '0'), 'A2 到站时间 = 世界钟 + 剩余分钟');
ok(a.sources.includes('world.where') && a.sources.includes('calendar'), 'A2 来源标出 world.where + calendar');
eq(X.of('船工').text, '在南巷', 'A3 已抵达 ⇒ 在某地');
eq(X.of('过客').text, '位置没有登记', 'A4 没有行程 ⇒ 不猜');
eq(X.of('过客').place, null, 'A4 place 为空');
eq(X.of('').ok, false, 'A5 空名拒收');

// B. 按地点分组
const b = X.board();
const g = name => b.places.find(x => x.place === name);
ok(g('南巷') && g('南巷').here.some(r => r.name === '船工'), 'B1 南巷在此：船工');
ok(g('东市') && g('东市').coming.some(r => r.name === '纸商'), 'B2 东市在来的路上：纸商');
ok(!g('北埠') || !g('北埠').here.some(r => r.name === '纸商'), 'B3 动身后不再算在出发地');
ok(b.unknown.some(r => r.name === '过客'), 'B4 位置不明单列');
eq(b.total, 3, 'B5 人数');

// C. 读口零写入
const snap = JSON.stringify(W.store.get());
X.board(); X.of('纸商'); W.panelMapPage.render(); W.panelPeoplePage.render();
eq(JSON.stringify(W.store.get()), snap, 'C1 读口与两页渲染不写存档');

// D. 三处一致：地图页 / 人物页 / 今日行程
const ap = W.appointment.make({ who: '纸商', withWhom: '船工', place: '东市', from: 0, to: 3 });
ok(ap.ok, 'D0 立约');
const map = W.panelMapPage.render();
const ppl = W.panelPeoplePage.render();
const today = W.scheduleLoop.today().rows.find(x => x.id === ap.id);
const inToday = today.parties.find(p => p.name === '纸商').where;
eq(inToday, a.text, 'D1 今日行程的位置 = whereabouts.text');
ok(ppl.includes(a.text), 'D2 人物卡的位置 = whereabouts.text');
ok(map.includes('人在哪') && map.includes('从北埠来，还剩 ' + a.left + ' 分钟'), 'D3 地图页列出在途与剩余分钟');
ok(map.includes('约 ' + a.eta + ' 到'), 'D3 地图页列出到站时间');
ok(map.includes('在南巷'), 'D4 地图页列出在此处的人');

// E. 世界钟没有 ISO ⇒ 不编到站时间
W.store.transact(d => { delete d.clock.iso; return true; }, 'test:no-iso');
eq(X.of('纸商').eta, null, 'E1 无 ISO 不给到站时间');
ok(!X.of('纸商').sources.includes('calendar'), 'E1 来源不标 calendar');

// F. 转义
W.store.transact(d => { d.people.x = { name: '<img src=x>' }; d.world.journeys.push({ person: '<img src=x>', from: '东市', to: '东市', status: 'arrived', left: 0, total: 0 }); return true; }, 'test:xss');
ok(!W.panelMapPage.render().includes('<img src=x>'), 'F1 地图页名字经转义');
ok(!W.panelPeoplePage.render().includes('<img src=x>'), 'F2 人物页名字经转义');

// G. 缺席：模块不在时地图页如实报缺口
const keep = W.whereabouts; delete W.whereabouts;
ok(W.panelMapPage.render().includes('data-wa-whereabouts="absent"'), 'G1 模块缺席 ⇒ 报读数缺口');
W.whereabouts = keep;

// V34 EX1 / OP1：不同目的地共用一条到站队列，不改原地点列表的分组、顺序。
const realWhere = W.world.where;
try {
  W.world.where = name => {
    if (name === '纸商') return { ok: true, inTransit: true, from: '北埠', to: '东市', left: 30 };
    if (name === '过客') return { ok: true, inTransit: true, from: '北埠', to: '南巷', left: 5 };
    if (name === '<img src=x>') return { ok: true, inTransit: true, from: '北埠', to: '南巷', left: null };
    return realWhere(name);
  };
  const board = X.board();
  eq(board.arrivals.map(r => r.name).join(','), '过客,纸商', 'V34 实际在途、剩余时间有效者按分钟排列');
  eq(board.places.map(g => g.place).join(','), '东市,南巷', 'V34 地点按登记顺序，与到站先后无关');
  const html = W.panelMapPage.render().split('<details data-wa-arrivals>')[1].split('</details>')[0];
  ok(html.includes('即将到站（2）') && html.indexOf('过客 → 南巷') >= 0 && html.indexOf('纸商 → 东市') > html.indexOf('过客 → 南巷'), 'V34 地图展示引擎次序和目的地');
} finally { W.world.where = realWhere; }

// V34 OP2：同一次地图构建共用一个世界钟快照；跨日按世界钟进位，缺钟不推测。
W.store.transact(d => { d.clock = Object.assign({}, d.clock || {}, { iso: '2026-03-01T23:30', label: '第一日 子时' }); return true; }, 'test:clock-v34');
try {
  W.world.where = name => name === '纸商' ? { ok: true, inTransit: true, from: '北埠', to: '东市', left: 90 } : realWhere(name);
  eq(X.of('纸商').eta, '2026-03-02 01:00', 'OP2 到站时间跨日按世界钟进位');
  const cross = X.board();
  const coming = cross.places.filter(g => g.place === '东市')[0].coming[0];
  eq(coming.eta, '2026-03-02 01:00', 'OP2 同一次构建里每个人用同一个世界钟');
  W.store.transact(d => { delete d.clock.iso; return true; }, 'test:no-iso-v34');
  eq(X.of('纸商').eta, null, 'OP2 世界钟没有 ISO 时刻 ⇒ 不编到站时间');
  eq(X.board().places.filter(g => g.place === '东市')[0].coming[0].eta, null, 'OP2 地图也不猜时刻');
  W.store.transact(d => { d.clock.iso = '2026-03-01T23:30'; return true; }, 'test:clock-back');
} finally { W.world.where = realWhere; }

// V34 OP3：人物表 ∪ 行程名单按名字去重、保序。
W.store.transact(d => { d.world.journeys.push({ person: '夜行人', from: '南巷', to: '南巷', status: 'arrived', left: 0, total: 0 }); return true; }, 'test:journey-only');
const dd = X.board();
const flat = dd.places.reduce((acc, g) => acc.concat(g.here.map(r => r.name), g.coming.map(r => r.name)), []).concat(dd.unknown.map(r => r.name));
eq(flat.filter(x => x === '船工').length, 1, 'OP3 同名（人物表 + 行程名单）只出现一次');
eq(flat.filter(x => x === '夜行人').length, 1, 'OP3 只在行程里的名字也只出现一次');
eq(dd.total, flat.length, 'OP3 总数 = 实际列出的条目数（无重复计数）');
const nan = dd.places.filter(g => g.place === '南巷')[0].here.map(r => r.name);
ok(nan.indexOf('船工') >= 0 && nan.indexOf('夜行人') > nan.indexOf('船工'), 'OP3 仅在行程里的名字排在人物表之后（保序）');

// V34 OP4：下一站读口区分「路线未知」与「超出读数范围」。
const realBuild = W.dayRoute && W.dayRoute.build;
try {
  W.store.transact(d => { for (let i = 0; i < 10; i += 1) d.people['z' + i] = { name: '路' + i }; return true; }, 'test:route-cap');
  W.dayRoute.build = function (o) {
    return { rows: ((o && o.who) || []).slice(0, 8).map(function (n, i) {
      return { who: n, segs: { next: i === 0 ? { state: 'unknown', text: '' } : { state: 'known', text: '去东市' } } };
    }) };
  };
  const cap = X.board();
  const all = cap.places.reduce((acc, g) => acc.concat(g.here, g.coming), []).concat(cap.unknown);
  const by = name => all.filter(r => r.name === name)[0];
  eq(by('纸商').nextState, 'unknown', 'OP4 读过但没有下一站 ⇒ 路线未知');
  eq(by('路1').nextState, 'known', 'OP4 读到下一站 ⇒ known');
  eq(by('路8').nextState, 'outside-limit', 'OP4 超出 8 人读数上限 ⇒ outside-limit');
  eq(by('路8').next, null, 'OP4 没读到的就是 null，不编路线');
  const capHtml = W.panelMapPage.render();
  ok(capHtml.includes('下一站未读取（人数上限）'), 'OP4 地图把「未读取」与「未知」分开写');
  ok(capHtml.includes('下一站未知') && !/路8[^<]*下一站未知/.test(capHtml), 'OP4 超出上限的人不被写成「没有行程」');
} finally { if (realBuild) W.dayRoute.build = realBuild; }

// V34 EX2：人物页同地名单 —— 只列真正在同一地点的人，不含在途者与本人。
try {
  W.world.where = name => name === '船工' ? { ok: true, place: '南巷' }
    : name === '纸商' ? { ok: true, place: '南巷' }
      : name === '过客' ? { ok: true, inTransit: true, from: '北埠', to: '南巷', left: 5 } : realWhere(name);
  const pplHtml = W.panelPeoplePage.render();
  ok(pplHtml.includes('同地：纸商'), 'EX2 人物卡列出同地的人');
  ok(!pplHtml.includes('同地：纸商、船工') && !pplHtml.includes('同地：船工、纸商'), 'EX2 同地名单不含本人（自己那张卡只列对方）');
  ok(!/同地：[^<]*过客/.test(pplHtml), 'EX2 目的地相同但尚未到达的人不算同地');
} finally { W.world.where = realWhere; }

console.log('WHEREABOUTS-V33: pass（' + n + ' 项）');