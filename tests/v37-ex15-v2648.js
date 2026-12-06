#!/usr/bin/env node
// WorldAxis tests/v37-ex15-v2648.js (v2.648.0) — EXV37-15 并行事件裁决 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   同一时段有几件事在跑，但**没有一处回答「先演哪件」**。三种假绿都能骗过读源码：
//     ① **裁决会并列**：`order` 里两行 `at` 相同 —— 页面并排显示，读者不知道谁先；
//     ② **同参不同果**：同一对事件裁两次冠军换人（随机 / 依赖调用次数）；
//     ③ **败方没有留痕**：`winner` 有了，被挤掉的那件静悄悄消失，`interrupt-cost` 里一笔没有。
//   本锁对三面各咬一条，并用**真 temporal-lock + 真 floor-order + 真 interrupt-cost** 跑裁决。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：三层各有真源 / 不许并列 / 留痕外置 / 有界。
//   D 引擎行为：锁层、人层、名层、全序、幂等、留痕、缺席、日志有界。
//   E 边界：关卡着不参与、抢话引擎缺席、重名合并、无锁不罚。
//   N 负控制：去掉 id 兜底 / 改成随机 / 不落地 / 无锁当优先 / 不去重。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const EC_P = path.join(BASE, 'engines/event-collision.js');
const EC = fs.readFileSync(EC_P, 'utf8');
const TEMP = fs.readFileSync(path.join(BASE, 'engines/temporal-lock.js'), 'utf8');
const FLOOR = fs.readFileSync(path.join(BASE, 'engines/floor-order.js'), 'utf8');
const INTER = fs.readFileSync(path.join(BASE, 'engines/interrupt-cost.js'), 'utf8');
console.log('=== v37-ex15-v2648: EXV37-15 并行事件裁决 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(EC.indexOf('WA.temporalLock.check(') >= 0, 'A1: 锁这一层问 temporal-lock.check（跨度上限只有一份真源）');
a(EC.indexOf('WA.floorOrder.rank(') >= 0, 'A2: 人这一层问 floor-order.rank（在场者优先级只有一份真源）');
a(EC.indexOf('WA.interruptCost.cut(') >= 0, 'A3: 败方留痕交给 interrupt-cost.cut（不另记一份）');
a(EC.indexOf("return 'id';") >= 0 && EC.indexOf('x.id < y.id ? -1') >= 0,
  'A4: 末层用事件 id 兜底 ⇒ 全序，永不并列');
a(EC.indexOf('Math.random') < 0 && EC.indexOf('Date.now()') >= 0,
  'A5: 裁决里没有随机数（只让时钟进日志，不进裁决）');
a(EC.indexOf('while (rows.length > CAP) rows.shift()') >= 0 && EC.indexOf('arr.slice(0, MAX_EVENTS)') >= 0,
  'A6: 裁决日志与入参都有界（CAP / MAX_EVENTS）');

// ── 夹具（三个真引擎）───────────────────────────────────────────
function mkStore(mem) {
  const th = { mem: mem || {} };
  th.get = function () { return th.mem; };
  th.transact = function (fn) {
    const draft = JSON.parse(JSON.stringify(th.mem));
    const keep = fn(draft);
    if (keep !== false) {
      Object.keys(th.mem).forEach(function (k) { delete th.mem[k]; });
      Object.assign(th.mem, draft);
    }
    return keep !== false;
  };
  return th;
}
function mkWA(opt) {
  const o = opt || {};
  return {
    store: mkStore(o.mem || { people: {} }),
    clock: { now: function () { return 700; } },
    inputGuard: {
      text: function (v, m) { return String(v == null ? '' : v).slice(0, m || 60); },
      list: function (arr, m) { return Array.isArray(arr) ? arr.slice(0, m || 8) : []; }
    },
    // 设置总线：真存真读（假 saveOrThrow 会让「关卡着」变成假绿）。
    settingsBus: (function () {
      const saved = JSON.parse(JSON.stringify(o.regs || {}));
      return {
        read: function (reg) {
          const k = reg && reg.key;
          return (k && saved[k]) ? JSON.parse(JSON.stringify(saved[k])) : {};
        },
        normalize: function (reg, def) { return def; },
        saveOrThrow: function (reg, v) { saved[reg.key] = JSON.parse(JSON.stringify(v)); return { ok: true, value: v }; }
      };
    })()
  };
}
function load(src, WA, name) { vm.runInNewContext(src, { window: { WorldAxis: WA } }, { filename: name }); return WA; }
function scene(opt) {
  const o = opt || {};
  const WA = mkWA(o);
  load(TEMP, WA, 'temporal-lock.js');
  if (o.noFloor !== true) load(FLOOR, WA, 'floor-order.js');
  if (o.noInterrupt !== true) load(INTER, WA, 'interrupt-cost.js');
  load(o.src || EC, WA, 'event-collision.js');
  return WA;
}

// ── 判据函数（负控制共用同一份）─────────────────────────────────
// 名层兜底：都无锁无在场者 ⇒ 按 id 定序，且换参数顺序冠军不变
function idTiebreak(src) {
  const WA = scene({ src: src });
  const r1 = WA.eventCollision.collide({ a: { id: 'zb' }, b: { id: 'za' } });
  const r2 = WA.eventCollision.collide({ a: { id: 'za' }, b: { id: 'zb' } });
  return !!r1 && !!r2 && r1.ok === true && r2.ok === true
    && r1.reason === 'id' && r1.winner.id === 'za' && r2.winner.id === 'za';
}
// 幂等：同一对事件连裁 24 次，reason / winner / order 必须逐字相同
//   （只比两次挡不住 50/50 的随机底 —— 随机在两次里蒙对是常事）
function idempotent(src) {
  const WA = scene({ src: src });
  const pair = { a: { id: 'ee2', persons: [{ who: '甲', status: 1 }] },
    b: { id: 'ee1', persons: [{ who: '乙', status: 1 }] } };
  let base = null;
  for (let i = 0; i < 24; i++) {
    const r = WA.eventCollision.collide(pair);
    if (!r || r.ok !== true) return false;
    const k = r.reason + '|' + r.winner.id + '|' + r.order.map(function (x) { return x.id; }).join(',');
    if (base === null) base = k;
    else if (k !== base) return false;
  }
  return base !== null;
}
// 留痕：败方在 interrupt-cost 里看得见，且日志有一条
function traceLands(src) {
  const WA = scene({ src: src });
  const r = WA.eventCollision.collide({
    a: { id: 'A', persons: [{ who: '甲', status: 3 }] },
    b: { id: 'B', persons: [{ who: '乙', status: 0 }] }
  });
  if (!r || r.ok !== true || !r.landed || r.landed.ok !== true) return false;
  if (!(r.landed.resent >= 1)) return false;
  const st = WA.interruptCost.state({ who: '乙' });
  return !!st && st.ok === true && (st.resent || 0) >= 1 && WA.eventCollision.read().count >= 1;
}
// 全序：三件事按 id 定序，at 严格 1..n
function totalOrder(src) {
  const WA = scene({ src: src });
  const r = WA.eventCollision.order([{ id: 'e3' }, { id: 'e1' }, { id: 'e2' }]);
  if (!r || r.ok !== true || r.count !== 3) return false;
  return r.rows.map(function (x) { return x.id; }).join(',') === 'e1,e2,e3'
    && r.rows[0].at === 1 && r.rows[1].at === 2 && r.rows[2].at === 3;
}
// 无锁不罚：没上锁时跨度再长也不被贬（锁不参与）
function unlockedNeutral(src) {
  const WA = scene({ src: src });
  const r = WA.eventCollision.collide({ a: { id: 'a', span: 100 }, b: { id: 'b', span: 100 } });
  if (!r || r.ok !== true) return false;
  return r.order[0].fit === 0 && r.order[1].fit === 0 && r.reason === 'id';
}
// 重名合并（同一件事不许占两个位）
function dedupeOk(src) {
  const WA = scene({ src: src });
  const r = WA.eventCollision.order([{ id: 'x' }, { id: 'x' }, { id: 'y' }]);
  return !!r && r.ok === true && r.count === 2;
}

// ── D 引擎行为 ──────────────────────────────────────────────────
console.log('D 引擎行为（真 temporal-lock + 真 floor-order + 真 interrupt-cost）');
{
  const WA = scene();
  WA.temporalLock.lock('对峙第三分钟');
  const r = WA.eventCollision.collide({
    a: { id: 'fast', span: 3, persons: [{ who: '甲', status: 0 }] },
    b: { id: 'long', span: 30, persons: [{ who: '乙', status: 3 }] }
  });
  a(r.ok === true && r.reason === 'lock-span' && r.winner.id === 'fast'
    && r.order[1].fit === -1,
    'D1: 锁层先裁 —— 装不进锁的那件先让（哪怕它的人地位更高）');
}
{
  const WA = scene();
  const r = WA.eventCollision.collide({
    a: { id: 'low', persons: [{ who: '乙', status: 0 }] },
    b: { id: 'high', persons: [{ who: '甲', status: 3 }] }
  });
  a(r.ok === true && r.reason === 'rank' && r.winner.id === 'high' && r.order[0].score === 9,
    'D2: 人层次裁 —— 在场者最高分 9 压过 0（分数来自 floor-order 的同一把尺）');
}
a(idTiebreak() === true, 'D3: 名层兜底 —— 都无锁无在场者时按 id 定序，换参数顺序冠军不变');
a(totalOrder() === true, 'D4: order() 必产出全序：at 严格 1..n，无并列');
a(idempotent() === true, 'D5: 同一对事件裁两次，reason / winner / order 逐字相同（幂等）');
a(traceLands() === true, 'D6: 败方在 interrupt-cost 里真的留了痕（记恨 +1 以上），日志也有一条');
{
  const WA = scene({ noInterrupt: true });
  const r = WA.eventCollision.collide({
    a: { id: 'A', persons: [{ who: '甲', status: 2 }] },
    b: { id: 'B', persons: [{ who: '乙', status: 0 }] }
  });
  a(r.ok === true && r.landed.ok === false && r.landed.reason === 'interrupt-absent',
    'D7: 抢话引擎缺席 ⇒ 裁决照出，留痕如实 ok:false（不假装记了）');
}
{
  const WA = scene();
  const r = WA.eventCollision.collide({ a: { id: 'a' }, b: { id: 'b' } });
  a(r.ok === true && r.landed.ok === false && r.landed.reason === 'no-persons',
    'D8: 没有在场者 ⇒ 裁决成立、留痕说清「没人可记」（不编个人名）');
}
{
  const WA = scene();
  WA.temporalLock.lock('对峙');
  const r = WA.eventCollision.order([
    { id: 'slow', span: 30, persons: [{ who: '甲', status: 3 }] },
    { id: 'fast', span: 2, persons: [{ who: '乙', status: 0 }] },
    { id: 'nice', span: 4, persons: [{ who: '丙', status: 1 }] }
  ]);
  a(r.ok === true && r.rows.map(function (x) { return x.id; }).join(',') === 'nice,fast,slow',
    'D9: order() 三层依次生效：锁里装得下的在前，同层按分，装不下的最后');
}
{
  const WA = scene();
  const r = WA.eventCollision.order([
    { id: 'p1', persons: [{ who: '甲', status: 2 }] },
    { id: 'p2', persons: [{ who: '乙', status: 0 }] },
    { id: 'p3', persons: [{ who: '丙', status: 0 }] }
  ], { trace: true });
  a(r.ok === true && r.interrupted.length === 2
    && r.interrupted.every(function (x) { return x.landed && x.landed.ok === true; })
    && WA.eventCollision.read().count === 2,
    'D10: order(trace:true) 对「第一名 vs 其余」各落一笔留痕（被打断项可见）');
}
{
  const WA = scene();
  for (let i = 0; i < 30; i++) {
    WA.eventCollision.collide({ a: { id: 'L' + i }, b: { id: 'R' + i } });
  }
  a(WA.eventCollision.read().count === 24, 'D11: 裁决日志有界（30 次裁决 ⇒ 只留 24 条）');
}
{
  const WA = scene();
  const r = WA.eventCollision.collide({ a: { id: 'same' }, b: { id: 'same' } });
  a(r.ok === false && r.reason === 'same-event',
    'D12: 拿同一件事跟自己裁 ⇒ 拒收（否则会自己挤自己一次）');
}
{
  const WA = scene();
  const r = WA.eventCollision.collide({ a: { title: '没 id' }, b: { id: 'b' } });
  a(r.ok === false && r.reason === 'missing-fields' && r.missing.indexOf('a.id') >= 0,
    'D13: 事件缺 id 整笔拒收（不拿标题当身份）');
}
a(unlockedNeutral() === true, 'D14: 没上锁时锁不参与 —— 跨度 100 分钟也不被贬（fit 都是 0）');

// ── E 边界 ──────────────────────────────────────────────────────
console.log('E 边界');
{
  const WA = scene({ regs: { worldaxis_temporal_settings_v1: { enabled: false, maxMinutes: 10 } } });
  WA.temporalLock.lock('对峙');
  const r = WA.eventCollision.collide({ a: { id: 'a', span: 3 }, b: { id: 'b', span: 3 } });
  a(r.ok === true && r.order[0].fit === 0 && r.order[1].fit === 0 && r.reason === 'id',
    'E1: 时间锁关卡着（disabled）⇒ 锁整层不参与，不是「都装不下」');
}
{
  const WA = scene({ noFloor: true });
  const r = WA.eventCollision.collide({
    a: { id: 'a', persons: [{ who: '甲', status: 3 }] },
    b: { id: 'b' }
  });
  a(r.ok === true && r.reason === 'id' && r.order[0].score === null,
    'E2: 发言秩序引擎缺席 ⇒ 人层不参与（score 为 null），退回名层，不崩');
}
a(dedupeOk() === true, 'E3: 重名事件在 order() 里合并（同一件事不占两个位）');
{
  const WA = scene();
  const r = WA.eventCollision.order([{ id: 'only' }]);
  a(r.ok === true && r.count === 1 && r.winner.id === 'only' && r.interrupted.length === 0,
    'E4: 只有一件事 ⇒ 它先，且没有「被打断」项（不编第二件）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  const s1 = cut(EC, "    return x.id < y.id ? -1 : (x.id > y.id ? 1 : 0);", '    return 0;', 'id');
  a(idTiebreak(s1) === false && totalOrder(s1) === false,
    'N1: 去掉 id 兜底 ⇒「永不并列 / 按名定序」一起变红');
}
{
  const s2 = cut(EC, "    return x.id < y.id ? -1 : (x.id > y.id ? 1 : 0);",
    '    return Math.random() < 0.5 ? -1 : 1;', 'rand');
  a(idempotent(s2) === false, 'N2: 末层改成随机 ⇒「同参同果」变红');
}
{
  const s3 = cut(EC, "    if (!WA.interruptCost || typeof WA.interruptCost.cut !== 'function') {",
    "    if (true) {", 'land');
  a(traceLands(s3) === false, 'N3: 不落地留痕 ⇒「败方有痕」变红');
}
{
  const s4 = cut(EC, "      return { ok: true, reason: String(c.reason || ''), fit: inLock ? 1 : 0 };",
    "      return { ok: true, reason: String(c.reason || ''), fit: 1 };", 'unlocked');
  a(unlockedNeutral(s4) === false, 'N4: 把「没锁」也当成装得下（fit=1）⇒「锁不参与」变红');
}
{
  const s5 = cut(EC, '    evs.forEach(function (e) { if (seen[e.id]) return; seen[e.id] = true; uniq.push(e); });',
    '    evs.forEach(function (e) { uniq.push(e); });', 'dedupe');
  a(dedupeOk(s5) === false, 'N5: order() 不去重 ⇒ 重名事件占两个位，「合并」变红');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);