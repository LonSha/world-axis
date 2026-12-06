#!/usr/bin/env node
// WorldAxis tests/regional-pack-v2645.js —— 区域事件的具体语料 + 契约枚举联动（缝合 GM 调度引擎 · v2.645.0/R334）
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

  // ★ 池表 ↔ 语料（v2.645.0/R335 渲染层）：**每个题材都必须有池表条目**。
  //   没有它，`theme` 就只是一个没人读内容的字符串（渲染层拿不到来路 / 基调 / 落地）——
  //   而语料一加第五个题材，这里就是最先断的地方。池表不对外导出，判据取**源码原文**。
  const srcText = src('engines/regional.js');
  const pi = srcText.indexOf('const INCIDENT_POOLS = {');
  const pj = pi < 0 ? -1 : srcText.indexOf('\n  };', pi);
  const poolSrc = (pi >= 0 && pj > pi) ? srcText.slice(pi, pj) : '';
  a(poolSrc.length > 0, 'A9: 池表 INCIDENT_POOLS 在源码里解析得出（' + poolSrc.length + ' 字符）');
  const noPool = themeKeys.filter(function (k) { return poolSrc.indexOf("'" + k + "': {") < 0; });
  a(noPool.length === 0,
    'A10: 每个题材都有池表条目（缺池：' + (noPool.join('、') || '无') + '）——否则渲染层拿不到来路/基调/落地');
  const landBad = themeKeys.filter(function (k) {
    const at = poolSrc.indexOf("'" + k + "': {");
    if (at < 0) return true;
    const seg = poolSrc.slice(at, poolSrc.indexOf('}', at) + 1);
    const m = seg.match(/land:\s*(\d+)/);
    return !m || Number(m[1]) < 1 || Number(m[1]) > 20;
  });
  a(landBad.length === 0, 'A11: 每个池的落地轮数是 1..20 的整数（坏：' + (landBad.join('、') || '无') + '）');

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
  // v2.645.0（R335）：从「两段用词」升级为**六段式渲染层**判据。
  //   旧判据只验两个词，而两个词拼一句也能过 —— 它验不出「基调没进去」与「占位没归一」。
  const SEGS = ['【题材来路】', '【写作基调】', '【尺度】', '【本次梗概】', '【收束余韵】', '【持续】'];
  const missSeg = SEGS.filter(function (m) { return r1.prompt.indexOf(m) < 0; });
  a(!!row1 && missSeg.length === 0, 'C2: 提示词带六段（缺：' + (missSeg.join(' ') || '无') + '）');
  //   占位归一分两半验：① [char] **永不残留**（无条件）；
  //   ② 当该条目原本含 [char] 时，{{char}} 必须出现（抽到这类条目为止，不抽到就不评）。
  //   旧写法要求任意样本都带 {{char}}，而 20 条里只有 11 条带 [char] —— 那是一条会随抽样票度变色的假判据。
  // v2.645.0（R338）：占位归一的**位置**改了，判据跟着改，但守的事更硬了。
  //   原判据是「含 [char] 的条目渲染后变成 {{char}}」—— 它守的是「渲染层做替换」。
  //   而渲染层做替换会撞 `ns-adjudication-v2568` 的 C3（产品面零 `{{` 值替换实现）：
  //   宏替换是宿主的事，产品面自己替换等于在替宿主猜名字。
  //   改法：归一挪到**进仓那一刻**，语料直接写宿主宏 ⇒ 渲染层一个字符都不换。
  //   于是判据变成两条更窄的：① 语料面本身就零 `[char]`；② 宿主宏渲染后**原样保留**。
  const packsAll = WA.regional.incidentPack();
  const rawChar = packsAll.filter(function (x) { return x.t.indexOf('[char]') >= 0; });
  a(rawChar.length === 0,
    'C2b0: 语料面零 [char]（归一发生在进仓那一刻，不在渲染期）实 ' + rawChar.length + ' 条');
  a(!!row1 && r1.prompt.indexOf('[char]') < 0,
    'C2b: 提示词里不残留 [char]（宿主不认这个记号）');
  const withMacroIds = packsAll
    .filter(function (x) { return x.t.indexOf('{{char}}') >= 0; }).map(function (x) { return x.id; });
  a(withMacroIds.length > 0, 'C2b2: 语料里确实有条目写了宿主宏 {{char}}（否则下面那条是恒真）实 '
    + withMacroIds.length + ' 条');
  const WA_C = fresh();
  idleIncident(WA_C);
  WA_C.regional.setSettings({ enabled: true, chancePercent: 100 });
  let charProbe = null;
  for (let i = 0; i < 200 && !charProbe; i++) {
    WA_C.store.transact(function (d) { d.evolution.regionalIncident = null; d.evolution.regionalSeenAt = {}; });
    const rr = WA_C.regional.roll();
    if (rr && withMacroIds.indexOf(rr.packId) >= 0) charProbe = rr.prompt;
  }
  a(!!charProbe && charProbe.indexOf('{{char}}') >= 0,
    'C2c: 含宿主宏的条目渲染后 {{char}} 原样保留（我们读不到玩家名，替换掉就是自造名字）实 '
    + (charProbe ? 'ok' : '未抽到'));
  a(!!row1 && r1.prompt.indexOf('【持续】约 ') > 0, 'C2d: 六段里有「持续」并写出具体轮数');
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
  // v2.645.0（R335）：语料自带长度（落地）与用户上限的组合——三条判据各管一层。
  const durCase = function (packId, type, cap) {
    const W = fresh();
    W.regional.setSettings({ enabled: true, chancePercent: 100, durationRounds: cap });
    roundTo(W, 5);
    W.store.transact(function (d) {
      d.evolution.regionalIncident = null;
      W.regional.applyIncident(d, { active: true, type: type, packId: packId, title: 'x', scope: 's', impact: 'i' });
    });
    return (W.store.get().evolution.regionalIncident || {}).duration;
  };
  a(durCase('jy_adv_03', 'plague', 3) === 2,
    'C9b: 奇遇（落地 2）不再被拉到 durationRounds=3（实 ' + durCase('jy_adv_03', 'plague', 3) + '）');
  a(durCase('jy_dark_01', 'faction_clash', 1) === 1,
    'C9c: 用户上限低于落地时取用户值 —— durationRounds 旋钮仍是活的（实 ' + durCase('jy_dark_01', 'faction_clash', 1) + '）');
  a(durCase('jy_dark_01', 'faction_clash', 6) === 3,
    'C9d: 用户上限高于落地时由落地封顶（实 ' + durCase('jy_dark_01', 'faction_clash', 6) + '）');
  // 同源：**块里写的轮数 = 实际落地的轮数**。
  //   两处各算一遍就是「块里说 3 轮、实际跑 2 轮」这种默不做声的不一致。
  const WA_R = fresh();
  idleIncident(WA_R);
  WA_R.regional.setSettings({ enabled: true, chancePercent: 100, durationRounds: 3 });
  let sameSrc = '';
  for (let i = 0; i < 120 && !sameSrc; i++) {
    WA_R.store.transact(function (d) { d.evolution.regionalIncident = null; d.evolution.regionalSeenAt = {}; });
    const r = WA_R.regional.roll();
    if (!r || !r.packId) continue;
    const m2 = r.prompt.match(/【持续】约 (\d+) 轮/);
    if (!m2) continue;
    const inBlock = Number(m2[1]);
    const rowX = WA_R.regional.incidentPack().filter(function (x) { return x.id === r.packId; })[0];
    const persisted = durCase(r.packId, rowX.type, 3);
    sameSrc = (persisted === inBlock) ? 'ok' : ('不等 ' + persisted + ' vs ' + inBlock + ' @' + r.packId);
  }
  a(sameSrc === 'ok', 'C9e: 块内轮数 ≡ 落地轮数（同一真源）：' + sameSrc);

  // v2.645.0（R336）：**把类型抽签固定住**，不再「反复掷，希望掷到 daily」。
  //   原写法是「最多 60 次，掷到为止」—— daily 权重 6 / 全表权重和，本就不保证掷得到；
  //   不中就报红，而红的理由不是「冷却没生效」，是「这一轮运气不好」—— 判据的输入面窄于它想守的事。
  //   这里把 `weightedDraw.draw` 临时替成「只返回 daily 那一项」：pickIncident（冷却与回退的作者）
  //   仍是**产品真实现**，只把骰子换成一颗确定的；用完必须原样还回。
  const pinDaily = function (W) {
    const wd = W.weightedDraw;
    const orig = (wd && typeof wd.draw === 'function') ? wd.draw : null;
    if (!orig) return function () {};
    wd.draw = function (items) {
      const hit = (items || []).filter(function (x) { return x.type === 'daily'; })[0];
      return hit ? { ok: true, item: hit } : { ok: false };
    };
    return function () { wd.draw = orig; };
  };
  // 冷却真生效：把某类型下唯一可用条目钉住，其余全进冷却 ⇒ 只能抽到它
  const WA3 = fresh();
  idleIncident(WA3);
  WA3.regional.setSettings({ enabled: true, chancePercent: 100 });
  const dailyIds = WA3.regional.incidentPack().filter(function (x) { return x.type === 'daily'; }).map(function (x) { return x.id; });
  WA3.store.transact(function (d) {
    d.evolution.regionalSeenAt = {};
    dailyIds.forEach(function (id, i) { if (i > 0) d.evolution.regionalSeenAt[id] = 0; });  // 除第一条外全在冷却
  });
  const unpin3 = pinDaily(WA3);
  const r3 = WA3.regional.roll();
  unpin3();
  const hitDaily = (r3 && r3.picked && r3.picked.type === 'daily') ? r3.packId : null;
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
  const unpin4 = pinDaily(WA4);
  const r4 = WA4.regional.roll();
  unpin4();
  const allCooled = (r4 && r4.picked && r4.picked.type === 'daily') ? r4.packId : null;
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