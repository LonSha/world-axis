#!/usr/bin/env node
// WorldAxis tests/regional-pack-v2645.js —— 区域事件的具体语料 + 契约枚举联动（缝合 GM 调度引擎 · v2.646.0/R334）
//
// 【它治的病】
//   `engines/regional.js` 原先只有 9 类「类型 + guide」：掷到 bandit 就告诉模型
//   「道路被劫、治安恶化」，具体发生什么**每次现编**。长局里同一类会反复吐出同类桥段，
//   读者感到的不是「世界在运转」，而是「又抽到同一张牌」。
//   GM 调度引擎（ST 侧）用 306 条事件语料 + 每条的 cd/尺度/余韵解决过这件事。
//   本轮把武侠库 20 条缝进来（试点），并把「契约枚举 ↔ 引擎实现」那组检查**真正跑一次**。
//
// 【为什么单独锁契约联动】
//   `engines/regional.js` 里那段注记写着：contract-audit 的跨模块比对
//   `regional.incidentTypes || regional.INCIDENT_TYPES` 两个名字都取不到，
//   于是那组检查**自建立起从未真正执行过一次**，而报告上它和其它组长得一样。
//   本锁为此加两条：①源必须取得到（missingSources 为空）；②`compared` 必须 ≥1
//   （「跳过」与「比过且一致」在报告里长得一样，只能靠这个数分开）。
//
// 【口径（五条否定式）】
//   ① 每条语料的 type 必须 ∈ incidentTypes —— 否则模型产出该 type 时引擎落默认分支。
//   ② 每个类型都必须有语料 —— 否则那一类永远只剩 guide（等于没缝）。
//   ③ 冷却按轮且**不许空抽**：全在冷却里就退回全集。
//   ④ 只读：`roll()` 绝不写存档（写只发生在 `applyIncident`）。
//   ⑤ 低尺度只占 1 轮：微澜不该按 durationRounds（默认 3）延续成灾。
'use strict';

const path = require('path');
const fs = require('fs');
const BASE = path.join(__dirname, '..');

let PASS = 0, FAIL = 0;
function a(cond, msg) { if (cond) PASS++; else { FAIL++; console.log('  ✗ ' + msg); } }

// ── 净场 ──
//   本仓 localStorage 壳是 tests/mock.js 一份、**跨用例共享**，而 store.init() 会把旧档
//   补齐进内存 ⇒ 直接连调两次 fresh() 时，前一段写的 regionalSeenAt / 设置会活到后一段。
//   口径同 tests/audit-vol-v2121.js 的 scrubStateKeys：fresh 之前先净场。
function scrub() {
  let ls = null;
  try { ls = global.localStorage || null; } catch (e) { ls = null; }
  if (!ls) return 0;
  let n = 0;
  try {
    const dump = (typeof ls._dump === 'function') ? ls._dump() : {};
    Object.keys(dump).forEach(function (k) { try { ls.removeItem(k); n += 1; } catch (e) {} });
  } catch (e) {}
  return n;
}
function fresh(opts) { scrub(); return require('./ui-gate-sync.js').fresh(opts || {}).WA; }

function src(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function roundTo(WA, n) { WA.store.transact(function (d) { d.evolution = d.evolution || {}; d.evolution.round = n; }); }
function idleIncident(WA) { WA.store.transact(function (d) { d.evolution.regionalIncident = null; }); }

/** 联动判据本体（抽成函数：负控制要拿它去算「破坏后的副本」） */
function linkBroken(pack, types) {
  return pack.filter(function (x) { return types.indexOf(x.type) < 0; }).map(function (x) { return x.id + ':' + x.type; });
}

function runAll(a) {
  // ───────── A 结构面 ─────────
  const WA0 = fresh();
  const reg = WA0.regional;
  a(!!reg && typeof reg.incidentPack === 'function', 'A0: WA.regional.incidentPack 读口在位');

  const pack = reg.incidentPack();
  a(Array.isArray(pack) && pack.length === 20, 'A1: 语料 20 条（实 ' + (pack.length || 0) + '）');

  const ids = pack.map(function (x) { return x.id; });
  const uniq = Array.from(new Set(ids));
  a(uniq.length === ids.length && ids.every(function (x) { return typeof x === 'string' && x.length > 0; }),
    'A2: id 唯一且非空（' + uniq.length + '/' + ids.length + '）');

  const types = reg.incidentTypes;
  a(Array.isArray(types) && types.length === 9 && types.indexOf('daily') >= 0,
    'A3: 类型表 9 类且含新增 daily（实 ' + (types || []).join(',') + '）');

  // ★ 联动核心：语料里的每个 type 都必须是引擎认得的类型 id
  const badType = linkBroken(pack, types);
  a(badType.length === 0,
    'A4: 每条语料的 type 都在 incidentTypes 里（越界：' + (badType.join('、') || '无') + '）——否则引擎落默认分支');

  // 反向：每个类型都得有语料，否则那类永远只剩 guide
  const noPack = types.filter(function (t) { return pack.filter(function (x) { return x.type === t; }).length === 0; });
  a(noPack.length === 0, 'A5: 每个类型都有语料（空手类型：' + (noPack.join('、') || '无') + '）');

  const badField = pack.filter(function (x) {
    return typeof x.t !== 'string' || x.t.length < 20 ||
      typeof x.after !== 'string' || x.after.length < 4 ||
      ['low', 'mid', 'high'].indexOf(x.scale) < 0 ||
      !Number.isSafeInteger(x.cd) || x.cd < 1 || x.cd > 100 ||
      typeof x.theme !== 'string' || x.theme.length < 2;
  }).map(function (x) { return x.id; });
  a(badField.length === 0, 'A6: 字段齐且合法（t≥20 字 / after≥4 字 / scale∈low,mid,high / cd 1..100；坏：' + (badField.join('、') || '无') + '）');

  const themes = {};
  pack.forEach(function (x) { themes[x.theme] = (themes[x.theme] || 0) + 1; });
  const themeKeys = Object.keys(themes);
  a(themeKeys.length === 4 && themeKeys.every(function (k) { return themes[k] >= 4; }),
    'A7: 4 个题材齐且各 ≥4 条（实 ' + JSON.stringify(themes) + '）');

  // 读面必须是拷贝：改它不许改到内部表
  pack[0].type = '__probe__';
  a(reg.incidentPack()[0].type !== '__probe__', 'A8: incidentPack() 回的是拷贝（改不动内部表）');

  // ───────── B 契约枚举 ↔ 引擎实现：这组检查必须**真的比过一次** ─────────
  const rep = WA0.contractAudit.audit({ applyFn: function (d, r, x) { return WA0.backstage.applyResult(d, r, x); } });
  const grp = (rep.crossModule || []).filter(function (c) { return c.name === 'regional.incidentTypes'; })[0];
  a(!!grp, 'B0: 跨模块检查组里存在 regional.incidentTypes');
  a(grp && grp.missingSources.length === 0,
    'B1: 源取得到（缺失：' + (grp ? grp.missingSources.join('、') : '组缺失') + '）——源取不到时「无漂移」不成立');
  a(grp && grp.compared === 1,
    'B2: 真比过 1 个源（实 ' + (grp ? grp.compared : -1) + '）——「跳过」与「比过且一致」只能靠这个数分开');
  a(grp && Object.keys(grp.diffs).length === 0,
    'B3: 两侧集合一致（漂移：' + (grp ? JSON.stringify(grp.diffs) : '') + '）');
  a(src('engines/contract-audit.js').indexOf("'daily'") > 0,
    'B4: 契约侧（contract-audit 源码）也写了 daily —— 只改引擎不改契约就是漂移');

  // ───────── C 运行时：语料真被用上 ─────────
  const WA = fresh();
  idleIncident(WA);
  WA.regional.setSettings({ enabled: true, chancePercent: 100 });
  const r1 = WA.regional.roll();
  a(r1 && r1.ongoing === false && typeof r1.packId === 'string' && r1.packId.length > 0,
    'C0: 几率 100% 时抽到具体条目（packId=' + (r1 && r1.packId) + '）');
  const row1 = WA.regional.incidentPack().filter(function (x) { return x.id === (r1 && r1.packId); })[0];
  a(!!row1, 'C1: packId 真在语料里（' + (r1 && r1.packId) + '）');
  a(!!row1 && r1.prompt.indexOf('可用梗概') > 0 && r1.prompt.indexOf('收束余韵') > 0,
    'C2: 提示词带梗概与余韵两段');
  a(!!row1 && r1.prompt.indexOf(row1.t.slice(0, 12)) > 0,
    'C3: 提示词里真有该条正文（不是只写类型）');
  a(!!row1 && r1.picked && row1.type === r1.picked.type,
    'C4: 条目类型与抽到的类型一致（' + (row1 && row1.type) + ' vs ' + (r1 && r1.picked && r1.picked.type) + '）');

  // 只读性：roll 不得写存档
  const before = JSON.stringify(WA.store.get().evolution.regionalSeenAt || {});
  WA.regional.roll();
  a(JSON.stringify(WA.store.get().evolution.regionalSeenAt || {}) === before,
    'C5: roll() 只读（再掷一次，冷却表逐字不变）');

  // 结算写冷却
  roundTo(WA, 7);
  WA.store.transact(function (d) {
    WA.regional.applyIncident(d, { active: true, type: 'daily', packId: 'jy_life_03', title: '溪边分食', scope: '荒野', impact: '人情' });
  });
  const seenAt = WA.store.get().evolution.regionalSeenAt || {};
  a(seenAt['jy_life_03'] === 7, 'C6: applyIncident 记下 条目 id → 轮（实 ' + JSON.stringify(seenAt['jy_life_03']) + '）');
  const inc7 = WA.store.get().evolution.regionalIncident;
  a(inc7 && inc7.packId === 'jy_life_03', 'C7: 落地行带 packId（' + (inc7 && inc7.packId) + '）');
  a(inc7 && inc7.duration === 1, 'C8: 低尺度（微澜）只占 1 轮（实 ' + (inc7 && inc7.duration) + '）');

  const WA2 = fresh();
  idleIncident(WA2);
  roundTo(WA2, 3);
  WA2.store.transact(function (d) {
    WA2.regional.applyIncident(d, { active: true, type: 'faction_clash', packId: 'jy_dark_01', title: '鸿门宴', scope: '门派', impact: '立场' });
  });
  const incH = WA2.store.get().evolution.regionalIncident;
  a(incH && incH.duration === WA2.regional.getSettings().durationRounds && incH.duration > 1,
    'C9: 高尺度按 durationRounds 延续（实 ' + (incH && incH.duration) + '）');

  // 冷却真生效：把某类型下唯一可用条目钉住，其余全进冷却 ⇒ 只能抽到它
  const WA3 = fresh();
  idleIncident(WA3);
  WA3.regional.setSettings({ enabled: true, chancePercent: 100 });
  const dailyIds = WA3.regional.incidentPack().filter(function (x) { return x.type === 'daily'; }).map(function (x) { return x.id; });
  WA3.store.transact(function (d) {
    d.evolution.regionalSeenAt = {};
    dailyIds.forEach(function (id, i) { if (i > 0) d.evolution.regionalSeenAt[id] = 0; });  // 除第一条外全在冷却
  });
  let hitDaily = null;
  for (let k = 0; k < 60 && !hitDaily; k++) {
    const r = WA3.regional.roll();
    WA3.store.transact(function (d) { d.evolution.regionalIncident = null; });
    if (r && r.picked && r.picked.type === 'daily') hitDaily = r.packId;
  }
  a(hitDaily === dailyIds[0],
    'C10: 冷却期内只有未冷却的那条能抽到（实 ' + hitDaily + ' / 期望 ' + dailyIds[0] + '）');

  // 不许空抽：该类型全部进冷却 ⇒ 退回全集，仍能抽到
  const WA4 = fresh();
  idleIncident(WA4);
  WA4.regional.setSettings({ enabled: true, chancePercent: 100 });
  WA4.store.transact(function (d) {
    d.evolution.regionalSeenAt = {};
    dailyIds.forEach(function (id) { d.evolution.regionalSeenAt[id] = 0; });
  });
  let allCooled = null;
  for (let k = 0; k < 60 && !allCooled; k++) {
    const r = WA4.regional.roll();
    WA4.store.transact(function (d) { d.evolution.regionalIncident = null; });
    if (r && r.picked && r.picked.type === 'daily') allCooled = r.packId;
  }
  a(dailyIds.indexOf(allCooled) >= 0,
    'C11: 全在冷却里也**不空抽**（退回全集，实 ' + allCooled + '）');

  // ───────── D 负控制（破坏只发生在内存副本上） ─────────
  const sReg = src('engines/regional.js');

  // D0 关闭态：roll 必须 null（否则「默认启用」就是假的）
  const WA5 = fresh();
  WA5.regional.setSettings({ enabled: false });
  idleIncident(WA5);
  a(WA5.regional.roll() === null, 'D0: 关闭态 roll() 返回 null');

  // D1 破坏一条语料的 type ⇒ A4 判据必须现形
  const brokenType = sReg.replace("id: 'jy_life_03', type: 'daily'", "id: 'jy_life_03', type: 'bogus_type'");
  a(brokenType !== sReg, 'D1a: 破坏锚点在真源码里命中（否则负控制是空转）');
  const WX = fresh({ srcOverride: { 'engines/regional.js': brokenType } });
  const badX = linkBroken(WX.regional.incidentPack(), WX.regional.incidentTypes);
  a(badX.length === 1 && badX[0] === 'jy_life_03:bogus_type',
    'D1b: 破坏后 A4 真的红（越界：' + JSON.stringify(badX) + '）——联判据非恒真');

  // D2 从类型表摘掉 daily（语料不动）⇒ A4 必须红
  const brokenEnum = sReg.replace("    { type: 'daily', label: '市井日常', weight: 6, guide: '人间烟火微澜（不升温为冲突，只留人情底色）' }\n", '');
  a(brokenEnum !== sReg, 'D2a: 摘除锚点命中');
  const WY = fresh({ srcOverride: { 'engines/regional.js': brokenEnum } });
  const badY = linkBroken(WY.regional.incidentPack(), WY.regional.incidentTypes);
  a(badY.length === 2 && badY.indexOf('jy_life_03:daily') >= 0,
    'D2b: 摘掉类型表里的 daily ⇒ 两条语料当场越界（实 ' + JSON.stringify(badY) + '）——证明 A5/A4 是双向的');

  // D3 契约侧退回 8 项 ⇒ 跨模块比对必须报漂移（证明这组检查真在比）
  const sCon = src('engines/contract-audit.js');
  const brokenCon = sCon.replace(
    "contract: ['bandit', 'plague', 'market', 'faction_clash', 'official', 'sect', 'infrastructure', 'ominous', 'daily'],",
    "contract: ['bandit', 'plague', 'market', 'faction_clash', 'official', 'sect', 'infrastructure', 'ominous'],");
  a(brokenCon !== sCon, 'D3a: 契约侧锚点命中');
  const WZ = fresh({ srcOverride: { 'engines/contract-audit.js': brokenCon } });
  const repZ = WZ.contractAudit.audit({ applyFn: function (d, r, x) { return WZ.backstage.applyResult(d, r, x); } });
  const gz = (repZ.crossModule || []).filter(function (c) { return c.name === 'regional.incidentTypes'; })[0];
  a(gz && gz.compared === 1 && (gz.diffs.regional || []).indexOf('daily') >= 0,
    'D3b: 契约少写 daily ⇒ 报漂移（实 ' + (gz ? JSON.stringify(gz.diffs) : '组缺失') + '）——这组检查确实在比');
}

if (require.main === module) {
  const a2 = function (cond, name) {
    if (cond) { PASS++; } else { FAIL++; console.log('  ✗ ' + name); }
  };
  try { runAll(a2); }
  catch (e) { FAIL++; console.log('  ✗ 判据失效：' + (e && e.stack)); }
  console.log('\nREGIONAL-PACK-V2645: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' + (PASS + FAIL) : 'pass（' + PASS + ' 项）'));
  process.exitCode = FAIL ? 1 : 0;
}
module.exports = { runAll: runAll };