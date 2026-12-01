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

console.log('WHEREABOUTS-V33: pass（' + n + ' 项）');