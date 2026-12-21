#!/usr/bin/env node
// WorldAxis tests/v11-push-api-registry.js —— 推进类 API 死面裁决锁（v2.299.0 · V11 OPV11-4）
//
// 【它治什么】
//   V11 立项读数：「49 个推进类 API 产品侧零调用」。本版现场重测得到 **11 个**真零调用点：
//   activity.settle / oneShotMod.flush / interestFace.flush / world.advance / checkpoints.tick /
//   collab.flush / liaison.advance / beatMask.due / beatFacade.run / ensemble.run / cyberUI.progress。
//   立项数字偏大在于把「仅自调」与「被 dispatch 注册表引用」也算进了零调用。
//   本锁的口径是**真零调用**：产品面里不存在 `WA.ns.method(` 或 `ns.method(` 形式的调用点。
//   v2.382.0 口径跟位：与 `v11-push-api-coverage.js` 同源，扫描前先剥掉注释与字符串字面量
//   （否则 `ui/panel.js` 里给玩家看的 `WorldAxis.clock.advance()` 说明文字、
//   `engines/bridge.js` 的 `clockNow('bridge.refresh')` 站点标签都会被读成调用点）。
//
// 【判据】
//   A1  登记表键集 == 现场真零调用集（双向：表多一条、现场多一条，都红）。
//   A2  每条有且只有一个裁决，裁决 ∈ ['drive','entry','ui','dead']。
//   A3  drive 类必须真在 roundDrivers.DRIVERS 里，method 逐字一致。
//   A4  drive 类零参调用不抛异常、不改存档。
//   A5  entry/ui/dead 不得在 DRIVERS 里。
//   A6  dead 类必须在 dead-export-ledger 里有对应 src 条目。
//   A7  reason 非空且 >=12 字；非 drive 类必须说清理由。
//   A8  派生一致性：DRIVERS 里 from==='pushApiRegistry' 的集合 == driveDrivers()。
//       ⚠ 专治「from 被统一写死成某个固定值」的假绿。
//   A9  与 l3Registry 不重叠（谁负责必须唯一）。
//   A10 stat 自洽：total == 11，byClass 之和 == total。
//
// 【两向自证】N1 摘派生 ⇒ A3 现形；N2 entry 改 drive ⇒ A5 现形；N3 原版同款判据成立。
'use strict';

const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const sync = require('./ui-gate-sync.js');
const TARGET = 'engines/round-drivers.js';
const REG = 'engines/push-api-registry.js';

const PRE = /^(tick|advance|sweep|due|settle|step|idle|drive|flush|reap|expire|pulse|turn|cycle|roll|rotate|refresh|progress|run)$/i;
const PROD_SKIP = ['tests/', 'tools/'];

function freshEnv(opts) {
  const env = opts ? sync.fresh(opts) : sync.fresh();
  try { global.localStorage.clear(); } catch (e) {}
  env.WA.store.init();
  return env.WA;
}
function productSources() {
  const pf = require('./product-files.js');
  const out = {};
  pf.productFiles(BASE).forEach(function (f) {
    if (PROD_SKIP.some(function (p) { return f.indexOf(p) === 0; })) return;
    try { out[f] = fs.readFileSync(path.join(BASE, f), 'utf8'); } catch (e) {}
  });
  return out;
}
// v2.654.0 收口：与 v11-push-api-coverage.js 共用 tests/strip-literals.js（原实现见该文件头注：
//   模板串 `${…}` 里的嵌套引号会把扫描带偏、吞掉整个文件）。
const { stripLiterals } = require('./strip-literals.js');
function liveZeroCall(WA) {
  const rawAll = productSources();
  // v2.654.0 收口：与 v11-push-api-coverage.js 同一口径 —— 排除作者面板的手动按钮（见该文件头注）。
  const raw = {};
  Object.keys(rawAll).forEach(function (f) { if (f !== 'ui/panel.js') raw[f] = rawAll[f]; });
  const srcs = {};
  Object.keys(raw).forEach(function (f) { srcs[f] = stripLiterals(raw[f]); });
  const cand = [];
  Object.keys(WA).forEach(function (ns) {
    const m = WA[ns];
    if (!m || typeof m !== 'object') return;
    Object.keys(m).forEach(function (k) {
      if (typeof m[k] !== 'function') return;
      if (!PRE.test(k)) return;
      cand.push({ api: ns + '.' + k, ns: ns, method: k });
    });
  });
  const called = {};
  cand.forEach(function (c) {
    const re1 = new RegExp('WA' + '\\.' + c.ns + '\\.' + c.method + '\\s*' + '\\(');
    const re2 = new RegExp('\\\\b' + c.ns + '\\.' + c.method + '\\s*' + '\\(');
    Object.keys(srcs).forEach(function (f) {
      if (called[c.api]) return;
      if (re1.test(srcs[f]) || re2.test(srcs[f])) called[c.api] = f;
    });
  });
  return cand.filter(function (c) { return !called[c.api]; })
    .map(function (c) { return { api: c.api, ns: c.ns, method: c.method }; });
}
function uniqSort(a) { return a.slice().sort().filter(function (v, i, x) { return x.indexOf(v) === i; }); }

function runAll(a) {
  const WA = freshEnv();
  const R = WA.pushApiRegistry;
  a(!!R, 'v11push: [A0] WA.pushApiRegistry 已装载');
  if (!R) return;
  const keys = R.ENTRIES.map(function (e) { return e.api; });
  // ⚠ 口径（自纠）：现场复算必须**扣除 l3Registry 已负责的引擎**。
  //   不扣除的话，同一台引擎（如 beatMask / events / fondness）会同时落在两张表的待裁决集里，
  //   A1 永远报「现场多出」，而 A9（不重叠）也永远红——两条判据互相矛盾。
  //   谁负责必须唯一：l3Registry 管「已登记的 L3 引擎」，本表管「其余真零调用」。
  // （续）同理：**基线七台**（roundDrivers 里 from==='baseline' 的那些）也已有归属，
  //   它们在现场也是「零调用」（只被 roundDrivers 通过数组字符串引用，这不算产品面调用点）。
  //   不排除的话，tolerance.tick 一类会永远被报「现场多出」，而它们早已在轮次里跑了一百多版。
  const __l3 = WA.l3Registry ? WA.l3Registry.ENTRIES.map(function (e) { return e.engine; }) : [];
  const __baseline = WA.roundDrivers.DRIVERS
    .filter(function (d) { return d.from === 'baseline'; })
    .map(function (d) { return d.engine; });
  const live = liveZeroCall(WA)
    .filter(function (x) { return __l3.indexOf(x.ns) < 0 && __baseline.indexOf(x.ns) < 0; })
    .map(function (x) { return x.api; });
  const drivers = WA.roundDrivers.DRIVERS;
  const driverEngines = drivers.map(function (d) { return d.engine; });

  a(uniqSort(keys).join(',') === uniqSort(live).join(','),
    'v11push: [A1] 登记表键集 == 现场真零调用集（表 ' + uniqSort(keys).length + ' / 现场 ' + uniqSort(live).length + '）\\n'
    + '        表多出: ' + (uniqSort(keys).filter(function (k) { return live.indexOf(k) < 0; }).join(',') || '无') + '\\n'
    + '        现场多出: ' + (uniqSort(live).filter(function (k) { return keys.indexOf(k) < 0; }).join(',') || '无'));

  {
    const by = {}; const dup = [];
    keys.forEach(function (k) { if (by[k]) dup.push(k); by[k] = 1; });
    a(dup.length === 0, 'v11push: [A2a] 每条只登记一次（重复: ' + (uniqSort(dup).join(',') || '无') + '）');
    const bad = R.ENTRIES.filter(function (e) { return R.CLASSES.indexOf(e.cls) < 0; });
    a(bad.length === 0, 'v11push: [A2b] 裁决值都在封闭集内（越界: ' + (bad.map(function (e) { return e.api; }).join(',') || '无') + '）');
    a(R.CLASSES.join(',') === 'drive,entry,ui,dead', 'v11push: [A2c] 裁决集合自描述且顺序稳定');
  }

  {
    const d = R.byClass('drive');
    const missing = d.filter(function (api) { return driverEngines.indexOf(api.split('.')[0]) < 0; });
    a(missing.length === 0, 'v11push: [A3a] drive 类全部真进了 DRIVERS（缺: ' + (missing.join(',') || '无') + '）');
    const bad = d.filter(function (api) {
      const e = R.entryOf(api); const ns = api.split('.')[0];
      const got = drivers.filter(function (x) { return x.engine === ns; })[0];
      return !e || !e.driver || !got || got.method !== e.driver.method;
    });
    a(bad.length === 0, 'v11push: [A3b] drive 类 method 与 DRIVERS 逐字一致（不符: ' + (bad.join(',') || '无') + '）');
  }

  {
    const bad = [];
    R.byClass('drive').forEach(function (api) {
      const e = R.entryOf(api); const ns = api.split('.')[0];
      const en = freshEnv(); const eng = en[ns];
      if (!eng || typeof eng[e.driver.method] !== 'function') { bad.push(api + '（入口缺失）'); return; }
      const before = JSON.stringify(en.store.get());
      try { eng[e.driver.method](); } catch (err) { bad.push(api + '（抛 ' + (err && err.message) + '）'); return; }
      if (before !== JSON.stringify(en.store.get())) bad.push(api + '（改了存档）');
    });
    a(bad.length === 0, 'v11push: [A4] ' + R.byClass('drive').length + ' 条 drive 零参调用全部安全（异常: '
      + (bad.join('；') || '无') + '）');
  }

  {
    const bad = [];
    // ⚠ 比对口径：**API 全名**（engine.method），不是只比命名空间。
    //   只比命名空间的话，同一引擎的边路 API（如 vitals.sweep）会被
    //   vitals.tick 的驱动误伤——那是判据过宽，不是现场违规。
    const drivenFull = drivers.map(function (d) { return d.engine + '.' + d.method; });
    ['entry', 'ui', 'dead'].forEach(function (cls) {
      R.byClass(cls).forEach(function (api) {
        if (drivenFull.indexOf(api) >= 0) bad.push(api + '(' + cls + ')');
      });
    });
    a(bad.length === 0, 'v11push: [A5] entry/ui/dead 不得进 DRIVERS（违规: ' + (bad.join(',') || '无') + '）');
  }

  {
    const deadApis = R.byClass('dead');
    const ledger = JSON.parse(fs.readFileSync(path.join(BASE, 'tests/dead-export-ledger.json'), 'utf8'));
    const known = {};
    ['dead', 'uiDead'].forEach(function (face) {
      const m = ledger[face];
      if (!m || typeof m !== 'object') return;
      Object.keys(m).forEach(function (k) { known[k] = true; const it = m[k]; if (it && it.src) known['src:' + it.src] = true; });
    });
    const made = deadApis.filter(function (api) {
      const p = api.split('.');
      const camel = p[0].replace(/([A-Z])/g, '-$1').toLowerCase();
      return !known[api] && !known['src:engines/' + camel + '.js'] && !known['src:engines/' + p[0] + '.js']
        && !known['src:ui/' + camel + '.js'] && !known['src:ui/' + p[0] + '.js'];
    });
    a(made.length === 0, 'v11push: [A6] dead 类必须是账本既有项（本表 ' + deadApis.length + ' 项；自造: ' + (made.join(',') || '无') + '）');
  }

  {
    const empty = R.ENTRIES.filter(function (e) { return !e.reason || String(e.reason).trim().length < 12; });
    a(empty.length === 0, 'v11push: [A7a] 每条 reason 非空且 >=12 字（不合格: ' + (empty.map(function (e) { return e.api; }).join(',') || '无') + '）');
    const KW = ['入参', '提供', '进入', '只能从', '需', '调用方', '页面', '业务', '引擎推进', '渲染', '边路', '读面', '不参与'];
    const weak = R.ENTRIES.filter(function (e) {
      if (e.cls === 'drive') return false;
      return !KW.some(function (k) { return String(e.reason).indexOf(k) >= 0; });
    });
    a(weak.length === 0, 'v11push: [A7b] 非 drive 类 reason 说清理由（含糊: ' + (weak.map(function (e) { return e.api; }).join(',') || '无') + '）');
  }

  {
    const derived = R.driveDrivers().map(function (d) { return d.engine + '.' + d.method; }).sort();
    const fromReg = drivers.filter(function (d) { return d.from === 'pushApiRegistry'; })
      .map(function (d) { return d.engine + '.' + d.method; }).sort();
    a(derived.join(',') === fromReg.join(','),
      'v11push: [A8] DRIVERS 里 from=pushApiRegistry 的集合 == driveDrivers()（派生 '
      + derived.join(',') + ' / 实装 ' + fromReg.join(',') + '）');
  }

  {
    const L = WA.l3Registry;
    if (L) {
      const l3Keys = L.ENTRIES.map(function (e) { return e.engine; });
      const mine = R.ENTRIES.map(function (e) { return e.api.split('.')[0]; });
      const both = uniqSort(mine).filter(function (k) { return l3Keys.indexOf(k) >= 0; });
      a(both.length === 0, 'v11push: [A9] 两表不重叠（重叠: ' + (both.join(',') || '无') + '）——谁负责必须唯一');
    } else {
      a(false, 'v11push: [A9] l3Registry 未装载（两表重叠判据无从判定）');
    }
  }

  {
    const s = R.stat();
    const sum = R.CLASSES.reduce(function (n, c) { return n + (s.byClass[c] || 0); }, 0);
    //   v2.407.0 跟位：vitals.tick / gauge.step / oneShotMod.flush / vitals.sweep 由
    //   actionDesk 路由接线，不再是真零调用 ⇒ 移出裁决表，19 → 15。
    //   v2.524.0 跟位：15 → 36。v11-push-api-coverage 的 C2 复算出 21 条老引擎推进口
    //   「真零调用且未裁决」，逐台核过证据后补进本表（2 drive / 19 entry，理由见各条目）。
    //   v2.542.8 跟位：36 → 41。v11-push-api-coverage 的 C2 复算出 5 条推进口（offstageQueue.step /
    //   consequenceSchedule.due / consequenceSchedule.settle / appointment.settle / farAccount.tick）
    //   「真零调用且未裁决」，逐台核过签名与零参行为后补进本表（5 entry，理由见各条目）。
    // v2.566.0：41 → 40。`followupGate.due` 已有真产品调用点（engines/spotlight.js:202），
    //   按本表纪律「有调用点 ⇒ 裁决过期」从 ENTRIES 移除，总数随之 -1（只许减，
    //   减少必须同步下调本常量，不许悄悄少报）。
    // v2.611.0 跟位：40 → 42（R7 偿还：arcGuideBridge.advance 裁 entry / panelFacesPage.refresh 裁 ui）。
    //   这两个数在 HEAD 上就是 42 vs 40 —— 锁用 runScript 挂载（spawn、rc 即结论），断言从未跑过，
    //   所以「现场 42」这件事只在有人手跑时现形。本批同时把挂载改成 runLock。
    // v2.620.0 跟位：42 → 39。本批把 6 条「因表单面真调用而裁决过期」的条目移出 ENTRIES
    //   （activity.settle / collab.settle / commission.advance / commission.settle /
    //   operations.settle / appointment.settle），同批补登两条新轮次引擎的导出 tick
    //   （scheduleLoop.tick / trustRepair.tick）⇒ 43 - 6 + 2 = 39。
    //   减少同样必须同步下调本常量，不许悄悄少报；玩家的五个表单入口记在 FORMS 表里
    //   （engines/entry-forms.js 的 invoke 表真调它们 ⇒ 它们本就不该留在「真零调用」表内）。
    // v2.654.0 收口跟位：42 → **41**。两笔变化都来自「现场复算看得到的调用点变了」：
//   · −2：scheduleLoop.tick / trustRepair.tick —— `ui/pages/now-page.js` 在轮次推进后真调它们
//          （那是**推演面**调用点，不是手动按钮），出表；
//   · +1：threadSettle.settle —— EXV40-16 线结算统一口，只有作者面板「线结算」按钮调它
//          （手动面不算「有人在跑它」），按本表口径补裁决。
//   判据形态不动：仍是「总数 == 现场真零调用集的大小」，A1 与 A10a 互为对照。
// v2.666.0（R368 跟位）：41 → **43**（+2）。R366 缝合批六件带进来两个推进动词出口
//   （vacancySignal.advance / resistanceLease.tick），产品面真零调用 ⇒ 各占一条 entry 裁决。
//   与 A1（表键集 == 现场真零调用集）互为对照：A1 管「有没有漏/多」，A10a 管「总数对不对」。
// v2.670.0（R388）：44 → 45，补登 uiHost.refresh（cls: 'ui'）。
    a(s.total === 45, 'v11push: [A10a] 登记总数 == 45（实 ' + s.total + '；v2.653.0 V39 增补两条、v2.654.0 收口 −2/+1；v2.666.0 R366 +2；v2.669.0 R372 +1 settleTicket.step；v2.670.0 R388 +1 uiHost.refresh）');
    a(sum === s.total, 'v11push: [A10b] 各裁决之和 == 总数（' + sum + ' vs ' + s.total + '）');
  }
}

function runNegative(a) {
  const src = fs.readFileSync(path.join(BASE, TARGET), 'utf8');
  const A_PUSH = "if (WA.pushApiRegistry && typeof WA.pushApiRegistry.driveDrivers === 'function') extra = extra.concat(WA.pushApiRegistry.driveDrivers());";
  const n = src.split(A_PUSH).length - 1;
  a(n === 1, 'v11push: [N0] 派生锚点在真源码中恰中 1 次（实 ' + n + '）');

  {
    const broken = src.replace(A_PUSH, 'void 0;');
    a(broken !== src, 'v11push: [N1a] 破坏确实发生（派生被摘掉）');
    const WA = freshEnv({ files: [REG, TARGET], srcOverride: (function(){ var m={}; m[TARGET]=broken; return m; })() });
    const R = WA.pushApiRegistry;
    const de = WA.roundDrivers.DRIVERS.map(function (d) { return d.engine; });
    const missing = R.byClass('drive').filter(function (api) { return de.indexOf(api.split('.')[0]) < 0; });
    a(missing.length > 0, 'v11push: [N1b] 破坏后 drive 类不在 DRIVERS 里（缺 ' + missing.join(',') + '）⇒ A3 不是恒真判据');
  }

  {
    // v2.620.0：锚点从 activity.settle 换成 fate.roll —— 前者本批因表单面真调用已移出
    //   ENTRIES（改记在 FORMS），继续拿它当锚点会静默打空（N2a 实 0 ⇒ N2b 也跟着假）。
    //   换成一条仍在表内、且引擎名不在 DRIVERS 里的 entry：改成 drive 后 fate 必须真进 DRIVERS。
    const srcReg = fs.readFileSync(path.join(BASE, REG), 'utf8');
    const anchor = "{ api: 'fate.roll', cls: 'entry', driver: null,";
    const nb = srcReg.split(anchor).length - 1;
    a(nb === 1, 'v11push: [N2a] entry 锚点在登记表源码中恰中 1 次（实 ' + nb + '）');
    const brokenReg = srcReg.replace(anchor, "{ api: 'fate.roll', cls: 'drive', driver: { method: 'roll' },");
    const WA = freshEnv({ files: [REG, TARGET], srcOverride: (function(){ var m={}; m[REG]=brokenReg; return m; })() });
    const de = WA.roundDrivers.DRIVERS.map(function (d) { return d.engine; });
    a(de.indexOf('fate') >= 0, 'v11push: [N2b] 把 entry 改成 drive 后 fate 真进了 DRIVERS ⇒ A5 不是恒真判据');
  }

  {
    const WA = freshEnv();
    const R = WA.pushApiRegistry;
    const de = WA.roundDrivers.DRIVERS.map(function (d) { return d.engine; });
    a(R.byClass('drive').every(function (api) { return de.indexOf(api.split('.')[0]) >= 0; }),
      'v11push: [N3] 原版上同款判据仍成立（drive ' + R.byClass('drive').join(',') + ' 全在 DRIVERS 里）');
  }
}

module.exports = {
  runAll: require('./lock-assert.js').restoring(runAll),
  runNegative: require('./lock-assert.js').restoring(runNegative)
};
