#!/usr/bin/env node
// WorldAxis tests/v38-ex16-v2651.js (v2.651.0) — EXV38-16 纪元迁移读数专锁
//   咬四件事：① 四段读数各自取真源（不自己算第二套/不自己数纪元）；
//   ② 不点名就如实缺席（era-cycle 要周期名、phase-transition 要地区、路径逐条问）；
//   ③ nextAt 恒 null（周期表的倒计时不是绝对时刻，不给它编时间戳）；
//   ④ 负控制：东家缺席 / 关着时必须拒，且不拿空表冒充「什么都没变」。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/era-read.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
console.log('=== v38-ex16-v2651: EXV38-16 纪元迁移读数 ===');

// ── A 源码面：四处真源 + 零写 ──
a(SRC.indexOf('WA.eraRead = {') >= 0, 'A1: 导出面 WA.eraRead');
a(SRC.indexOf('WA.eraShift') >= 0 && SRC.indexOf('ES.read()') >= 0, 'A2: 字面读点 eraShift.read（「现在哪个纪元」唯一真源）');
a(SRC.indexOf('WA.eraCycle') >= 0 && SRC.indexOf('EC.read(name)') >= 0, 'A3: 字面读点 eraCycle.read(name)（要周期名，不无参取）');
a(SRC.indexOf('WA.phaseTransition') >= 0 && SRC.indexOf('PT.history(regionId)') >= 0, 'A4: 字面读点 phaseTransition.history(regionId)');
a(SRC.indexOf('WA.geophysicalReshaping') >= 0 && SRC.indexOf('GR.isPathPassable(id)') >= 0, 'A5: 逐条问 geophysicalReshaping.isPathPassable(id)');
// 判「零世界写」必须先剥注释：头注释里就写着「零 store.transact、零 draft.」这句纪律，
// 直接 indexOf 会把讲纪律的注释判成违规（v2.651.0 B5 三把引擎锁实测踩过同一条）。
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
a(CODE.indexOf('store.transact') < 0 && CODE.indexOf('draft.') < 0, 'A6: 零世界写（剥注释后无 store.transact、无 draft.）');
// 同一类坑：头注释里写着「无 localStorage」这句纪律，所以「不存在」型断言一律判 CODE，不判 SRC。
a(CODE.indexOf('localStorage') < 0, 'A7: 零落盘（剥注释后无 localStorage）');
a(SRC.indexOf("reason: 'missing'") < 0, 'A8: 不复述 owner 的 reason（缺席理由一律转述成一句话，不冒充自己的判据）');

// ── 夹具 ──
function mkWA(o) {
  o = o || {};
  const WA = { registerModule: function () {}, __settingsRegs: [] };
  if (!o.noShift) {
    WA.eraShift = { read: function () {
      if (o.shiftThrows) throw new Error('boom');
      if (o.noCurrent) return { ok: false, reason: 'empty' };
      return { ok: true, current: { key: 'bronze', since: 120 }, labels: { bronze: '青铜' }, count: (o.count === undefined ? 3 : o.count) };
    } };
  }
  if (!o.noCycle) {
    WA.eraCycle = { read: function (name) {
      if (!name) return { ok: false, reason: 'missing' };
      if (name !== 'flood') return { ok: false, reason: 'missing' };
      return { ok: true, name: 'flood', stage: 'eruption', stageLabel: '爆发', countdown: (o.countdown === undefined ? 7 : o.countdown), event: '大洪水' };
    } };
  }
  if (!o.noPhase) {
    WA.phaseTransition = { history: function (regionId) {
      if (!regionId) return { ok: false, reason: 'missing-region' };
      return { ok: true, regionId: regionId, count: 2, transitions: [
        { from: 'peace', to: 'famine', at: 100 }, { from: 'famine', to: 'riot', at: 200 }] };
    } };
  }
  if (!o.noGeo) {
    WA.geophysicalReshaping = { isPathPassable: function (id) {
      if (id === 'p1') return { ok: true, pathId: id, passable: false, rupture: { at: 150 } };
      if (id === 'p9') return { ok: false, reason: 'no-such-path' };
      return { ok: true, pathId: id, passable: true };
    } };
  }
  return WA;
}
function load(o) {
  const WA = mkWA(o);
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array,
    Math: Math, String: String, Number: Number, JSON: JSON, isFinite: isFinite, Date: Date, Error: Error };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: WA, T: WA.eraRead };
}

// ── D 功能面 ──
{
  const h = load({});
  const r = h.T.read({ cycle: 'flood', region: 'north', paths: ['p1', 'p2'] });
  a(r.ok === true, 'D1: 四台齐全时读得成');
  a(r.era && r.era.key === 'bronze' && r.era.label === '青铜', 'D2: 纪元取 eraShift.current + labels 合成');
  a(r.era.shifts === 3, 'D3: 换档次数取 owner 的 count（不自己数）');
  a(r.stage && r.stage.label === '爆发' && r.stage.nextIn === 7, 'D4: 换档档位与「还剩几天」取自 era-cycle.read(name)');
  a(r.nextIn === 7, 'D5: nextIn 就是 countdown（不换算成别的单位）');
  a(r.nextAt === null, 'D6: nextAt 恒 null —— 周期倒计时不是绝对时刻，不编时间戳');
  a(r.changed.length === 3, 'D7: 两处相变 + 一条断路 = 3 条变更');
  a(r.changed[0].at === 200 && r.changed[1].at === 100, 'D8: 相变按 at 倒序（最近在前）');
  a(r.changed.filter(function (c) { return c.what === '通路'; }).length === 1, 'D9: 只把 passable:false 的路记成变更（p2 通 ⇒ 不进）');
  a(r.sources.indexOf('eraShift.read') >= 0 && r.sources.indexOf('geophysical-reshaping.isPathPassable') >= 0, 'D10: sources 逐条记下来源');
  a(r.absent.join('|').indexOf('只核了你点名的 2 条通路') >= 0, 'D11: 缺口里写明「只核了点名的 N 条」（不冒充其余都通）');
  a(typeof r.text === 'string' && r.text.indexOf('青铜') >= 0, 'D12: 一句话读数带纪元名');
}
{
  const h = load({});
  const r = h.T.read({ region: 'north' });
  a(r.stage === null, 'D13: 不给周期名 ⇒ stage 为 null（不取第一行凑数）');
  a(r.absent.join('|').indexOf('没给周期名') >= 0, 'D14: 缺口里点名「没给周期名」');
  a(r.nextIn === null, 'D15: 没换档读数时 nextIn 为 null（不填 0）');
}
{
  const h = load({});
  const r = h.T.read({ cycle: 'flood' });
  a(r.changed.length === 0, 'D16: 不给地区与路径 ⇒ 零变更（也不去猜别处）');
  a(r.absent.join('|').indexOf('没给地区 id') >= 0, 'D17: 缺口里点名「没给地区 id」');
  a(r.absent.join('|').indexOf('没给通路 id') >= 0, 'D18: 缺口里点名「没给通路 id」并说明不造全表');
}
{
  const h = load({});
  const r = h.T.read({ paths: ['p1', 'p9'] });
  a(r.changed.length === 1, 'D19: 越界/不存在的通路 id 不计入变更（owner 拒读就跳过）');
  a(r.absent.join('|').indexOf('只核了你点名的 1 条通路') >= 0, 'D20: asked 只数真读到的（拒读那条不算「核过」）');
}

// ── N 负控制 ──
{
  const h = load({ noShift: true });
  const r = h.T.read({ cycle: 'flood' });
  a(r.ok === true && r.era === null, 'N1: 负控制 —— era-shift 缺席 ⇒ era 为 null（不是「第 0 纪元」）');
  a(r.absent.join('|').indexOf('era-shift：未装载') >= 0, 'N2: 负控制 —— 缺席被点名为缺口');
}
{
  const h = load({ noCurrent: true });
  const r = h.T.read({});
  a(r.era === null && r.absent.join('|').indexOf('没给出 current') >= 0, 'N3: 负控制 —— owner 没给 current ⇒ 如实报缺，不当成读到');
}
{
  const h = load({ shiftThrows: true });
  const r = h.T.read({});
  a(r.ok === true && h.T.stat().faults['era-shift-read'] === 1, 'N4: 负控制 —— owner 抛错记进 faults（不静默吞掉）');
}
{
  const h = load({});
  h.T.setSettings({ enabled: false });
  const r = h.T.read({ cycle: 'flood' });
  a(r.ok === false && r.reason === 'disabled', 'N5: 负控制 —— 关着时 read 拒收（reason=disabled）');
  a(h.T.stat().refusals === 1, 'N6: 负控制 —— 拒收进 refusals 计数');
}
{
  const h = load({});
  const cfg = h.T.getSettings();
  a(cfg.enabled === true && cfg.maxChanged === 12 && cfg.maxPaths === 8, 'N7: 默认设置项三项都在');
  // 负控制：`settingsBus` 缺席时设置落在**进程内影子**（不落盘）。这里咬的是「影子真的生效、且没有
  // 任何持久化通道」—— 不假装它被 bounds 夹过（没有 bus 就没有 normalize，如实承认这一层缺失）。
  const w = h.T.setSettings({ maxChanged: 5 });
  a((!w || w.ok === true) && h.T.getSettings().maxChanged === 5, 'N8: 负控制 —— 无 bus 时设置落进程内影子并生效');
  a(SRC.indexOf('localStorage.setItem') < 0, 'N9: 负控制 —— 影子不落盘（无 localStorage.setItem）');
}

console.log('V38-EX16: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);