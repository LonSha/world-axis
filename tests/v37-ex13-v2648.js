#!/usr/bin/env node
// WorldAxis tests/v37-ex13-v2648.js (v2.648.0) — EXV37-13 纪元切换后果 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   切换只判「该换了」，不判「换了之后世界怎么变」。三种假绿都能骗过读源码：
//     ① **四栏是空壳**：栏在、键在，前后都是空串或同一个值；
//     ② **方向反了**：乱世降价、复兴涨价 —— 数字有，道理反；
//     ③ **忌只写在返回体里**：`landed.ok:true` 而 `etiquette` 里根本没有这条，
//        下次有人踩上去，场面一点不变。
//   本锁对三面各咬一条，并用**真 economy + 真 recipe + 真 etiquette** 跑两轮切换。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：四栏函数 / 三个真源引用 / 导出面。
//   D 引擎行为（真引擎）：四栏非空、价方向、称前后、技逐条、忌真落地、日志、拒收。
//   E 边界：有界日志、关闭开关、无商品声明、etiquette 缺席。
//   N 负控制：方向改反 / 忌假报落地 / 去掉同纪元守卫 / 技栏不看当前禁用表。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const SHIFT_P = path.join(BASE, 'engines/era-shift.js');
const SHIFT = fs.readFileSync(SHIFT_P, 'utf8');
const ECO = fs.readFileSync(path.join(BASE, 'engines/economy.js'), 'utf8');
const ETI = fs.readFileSync(path.join(BASE, 'engines/etiquette.js'), 'utf8');
const REC = fs.readFileSync(path.join(BASE, 'engines/recipe.js'), 'utf8');
console.log('=== v37-ex13-v2648: EXV37-13 纪元切换后果 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SHIFT.indexOf('function priceColumn(') >= 0 && SHIFT.indexOf('function titleColumn(') >= 0
  && SHIFT.indexOf('function techColumn(') >= 0 && SHIFT.indexOf('function tabooColumn(') >= 0,
  'A1: 四栏各有自己的函数（价 / 称 / 技 / 忌）');
a(SHIFT.indexOf('WA.economy.economySpec(') >= 0, 'A2: 价栏读 economy.economySpec（题材声明的价目表，不自己编价）');
a(SHIFT.indexOf('WA.economy.recipeKeys(') >= 0, 'A3: 技栏读 economy.recipeKeys（配方清单只有一份）');
a(SHIFT.indexOf('WA.etiquette.register(') >= 0, 'A4: 忌栏真写进 etiquette.register（不是只写在返回体里）');
a(SHIFT.indexOf("reason: 'same-epoch'") >= 0, 'A5: 同纪元重复切换拒收（否则时间轴会刷出假标记）');
a(SHIFT.indexOf("reason: 'bad-epoch'") >= 0 && SHIFT.indexOf('allowed: Object.keys(EPOCHS)') >= 0,
  'A6: 表外纪元整次拒收，并带出可选词表');
a(SHIFT.indexOf('draft.eraShift.shifts.push(log)') >= 0 && SHIFT.indexOf('while (draft.eraShift.shifts.length > cap)') >= 0,
  'A7: 切换日志落盘且有界（时间轴页按日志画标记）');

// ── 夹具（真引擎）───────────────────────────────────────────────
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
  const WA = {
    store: mkStore(o.mem || { people: {} }),
    clock: { now: function () { return 700; } },
    inputGuard: {
      text: function (v, m) { return String(v == null ? '' : v).slice(0, m || 60); },
      list: function (arr, m) { return Array.isArray(arr) ? arr.slice(0, m || 8) : []; }
    },
    // 设置总线：真存真读（假 saveOrThrow 会让 setSettings 静默失效，
    //   而「关掉开关」与「日志有界」两条判据都会因此变成假绿）。
    settingsBus: (function () {
      const saved = {};
      return {
        read: function (reg) {
          const k = reg && reg.key;
          if (k && saved[k]) return JSON.parse(JSON.stringify(saved[k]));
          return (reg && reg.module === 'recipe') ? { name: (o.recipeName === undefined ? 'history' : o.recipeName) } : {};
        },
        normalize: function (reg, def) { return def; },
        saveOrThrow: function (reg, v) { saved[reg.key] = JSON.parse(JSON.stringify(v)); return { ok: true, value: v }; }
      };
    })()
  };
  return WA;
}
function load(src, WA, name) { vm.runInNewContext(src, { window: { WorldAxis: WA } }, { filename: name }); return WA; }
function scene(opt) {
  const o = opt || {};
  const WA = mkWA(o);
  load(REC, WA, 'recipe.js');
  load(ECO, WA, 'economy.js');
  if (o.noEtiquette !== true) load(ETI, WA, 'etiquette.js');
  load(o.shiftSrc || SHIFT, WA, 'era-shift.js');
  return WA;
}
// 四栏非空（每一栏都要有可读的前后对照）
function fourCols(WA, to) {
  const r = WA.eraShift.shift(to);
  if (!r || r.ok !== true) return false;
  const c = r.columns || {};
  if (!c.price || !c.title || !c.tech || !c.taboo) return false;
  const priceOk = typeof c.price.index.before === 'number' && typeof c.price.index.after === 'number';
  const titleOk = String(c.title.before || '') !== '' && String(c.title.after || '') !== '';
  const techOk = Array.isArray(c.tech.rows) && c.tech.rows.length > 0
    && c.tech.rows.every(function (x) { return typeof x.before === 'boolean' && typeof x.after === 'boolean'; });
  const tabooOk = String(c.taboo.after || '') !== '';
  return priceOk && titleOk && techOk && tabooOk;
}
// 方向：乱世涨 / 复兴落（与纪元类型一致）
function directionOk(to) {
  const WA = scene();
  const r = WA.eraShift.shift(to);
  if (!r || r.ok !== true) return false;
  const x = r.columns.price.index;
  const up = ['anarchy_fracture', 'dark_plague_age', 'warlord_collapse'].indexOf(to) >= 0;
  if (up) return x.after > x.before && x.ratio > 1;
  return x.after < x.before && x.ratio < 1;
}
// 忌真的落地（下次有人踩上去，场面会变）
function tabooLands() {
  const WA = scene();
  const r = WA.eraShift.shift('anarchy_fracture');
  if (!r || r.ok !== true) return false;
  const landed = r.columns.taboo.landed;
  if (!landed || landed.ok !== true) return false;
  const b = WA.etiquette.breach({ who: '甲', act: '私藏兵器', scope: '军中' });
  return b && b.ok === true && b.hit === true && String(b.taboo || '').indexOf('私藏兵器') >= 0;
}
// 技：链式前后（第一次切换禁掉「铁器」后，再切到不禁的纪元，「前」必须是 false）
function techChainOk() {
  const WA = scene();
  WA.eraShift.shift('anarchy_fracture');
  const r = WA.eraShift.shift('renaissance_reconstruction');
  if (!r || r.ok !== true) return false;
  const row = r.columns.tech.rows.filter(function (x) { return x.name === '铁器'; })[0];
  return !!row && row.before === false && row.after === true;
}
// 同纪元守卫
function sameEpochGuard() {
  const WA = scene();
  WA.eraShift.shift('anarchy_fracture');
  const r = WA.eraShift.shift('anarchy_fracture');
  const rd = WA.eraShift.read();
  return r && r.ok === false && r.reason === 'same-epoch' && rd.count === 1;
}

// ── D 引擎行为（真引擎）─────────────────────────────────────────
console.log('D 引擎行为（真 recipe + 真 economy + 真 etiquette）');
a(fourCols(scene(), 'anarchy_fracture') === true, 'D1: 一次切换产出四栏，且每栏都有可读的前后对照');
a(directionOk('anarchy_fracture') === true && directionOk('warlord_collapse') === true,
  'D2: 乱世两类（割据 / 瓦解）价都是**涨**（index 与 ratio 同时 >1）');
a(directionOk('renaissance_reconstruction') === true, 'D3: 复兴一类价是**落**（index 与 ratio 同时 <1）');
{
  const WA = scene();
  const r = WA.eraShift.shift('anarchy_fracture');
  const items = r.columns.price.items;
  const allUp = items.length > 0 && items.every(function (x) { return x.after > x.before; });
  a(allUp && items.some(function (x) { return x.resource === '米'; }),
    'D4: 逐件商品前后都给出，且方向一致（真 recipe 的 history 价目表：' + items.length + ' 件）');
}
{
  const WA = scene();
  const r1 = WA.eraShift.shift('anarchy_fracture');
  const r2 = WA.eraShift.shift('renaissance_reconstruction');
  a(r1.columns.title.after === '头领' && r2.columns.title.before === '头领' && r2.columns.title.after === '工匠',
    'D5: 称是**链**不是常量：前值取自上一轮写下的（头领 → 工匠）');
}
a(techChainOk() === true, 'D6: 技栏逐条前后：第一次禁掉的「铁器」，第二次切换的「前」是 false、「后」是 true');
a(tabooLands() === true, 'D7: 忌真的落地 —— 真 etiquette 里踩上去会 hit，且归因到那一条');
a(sameEpochGuard() === true, 'D8: 同纪元重复切换拒收，日志不增（不刷假标记）');
{
  const WA = scene();
  WA.eraShift.shift('anarchy_fracture');
  const rd = WA.eraShift.read();
  a(rd.ok === true && rd.current && rd.current.epoch === 'anarchy_fracture' && rd.count === 1
    && rd.shifts[0].to === 'anarchy_fracture' && typeof rd.shifts[0].at === 'number',
    'D9: read() 给出当前态 + 日志（含 at 与 toLabel，时间轴页要用）');
}
{
  const WA = scene();
  const r = WA.eraShift.shift('not-an-epoch');
  a(r.ok === false && r.reason === 'bad-epoch' && Array.isArray(r.allowed) && r.allowed.length === 4,
    'D10: 表外纪元拒收并带出四个可选');
}
{
  const WA = scene({ recipeName: '' });
  const r = WA.eraShift.shift('anarchy_fracture');
  a(r.ok === true && r.columns.price.items.length === 0 && r.columns.price.note !== ''
    && typeof r.columns.price.index.after === 'number',
    'D11: 没声明价目表 ⇒ 商品逐条为空**并明写一句 note**，指数照样给前后（不编商品价）');
}
{
  const WA = scene({ noEtiquette: true });
  const r = WA.eraShift.shift('anarchy_fracture');
  a(r.ok === true && r.columns.taboo.landed.ok === false && r.columns.taboo.landed.reason === 'etiquette-absent',
    'D12: etiquette 缺席 ⇒ 四栏照样产出，但忌栏如实报「没落地」，不假称立了');
}

// ── E 边界 ──────────────────────────────────────────────────────
console.log('E 边界');
{
  const WA = scene();
  WA.eraShift.setSettings({ maxShifts: 2 });
  WA.eraShift.shift('anarchy_fracture');
  WA.eraShift.shift('dark_plague_age');
  WA.eraShift.shift('renaissance_reconstruction');
  a(WA.eraShift.read().count === 2, 'E1: 日志有界（maxShifts=2 ⇒ 连切三次只留两条，按最旧挤出）');
}
{
  const WA = scene();
  WA.eraShift.setSettings({ enabled: false });
  const r = WA.eraShift.shift('anarchy_fracture');
  a(r.ok === false && r.reason === 'disabled' && WA.eraShift.read().count === 0,
    'E2: 关掉开关 ⇒ 不切换、不写日志（四栏一个也不产出）');
}
{
  const WA = scene();
  a(WA.eraShift.epochKeys().length === 4 && WA.eraShift.EPOCHS.anarchy_fracture.label === '群雄割据',
    'E3: 导出面给出词表（四个纪元 + 中文标签），页面不必自己抄一份');
}

// ── N 负控制（每处破坏都让**同一个**判据变红）────────────────────
console.log('N 负控制');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  const s1 = cut(SHIFT, "renaissance_reconstruction: { label: '浴火重建', priceX: 0.7,",
    "renaissance_reconstruction: { label: '浴火重建', priceX: 3.0,", 'dir');
  const WA = scene({ shiftSrc: s1 });
  const r = WA.eraShift.shift('renaissance_reconstruction');
  a(!(r.columns.price.index.after < r.columns.price.index.before), 'N1: 把复兴的系数改成 3.0 ⇒「复兴落」变红（方向真在按词表算）');
}
{
  const s2 = cut(SHIFT, "        landed = { ok: false, reason: 'etiquette-absent' };",
    "        landed = { ok: true, created: true, scope: t.scope, act: t.act };", 'taboo-fake');
  const WA = scene({ shiftSrc: s2, noEtiquette: true });
  const r = WA.eraShift.shift('anarchy_fracture');
  a(!(r.columns.taboo.landed.ok === false && r.columns.taboo.landed.reason === 'etiquette-absent'),
    'N2: 把 landed 写死成功 ⇒「忌缺席必须如实报」变红（假落地会被当场逮住）');
}
{
  const s3 = cut(SHIFT, "    if (cur && cur.epoch === key) { noteFault('same-epoch'); return { ok: false, reason: 'same-epoch', epoch: key }; }", '', 'same');
  const WA = scene({ shiftSrc: s3 });
  WA.eraShift.shift('anarchy_fracture');
  const r = WA.eraShift.shift('anarchy_fracture');
  a(!(r.ok === false && WA.eraShift.read().count === 1), 'N3: 拿掉同纪元守卫 ⇒「不刷假标记」变红（日志真的会涨）');
}
{
  const s4 = cut(SHIFT, "    const nowBan = (cur && Array.isArray(cur.techBan)) ? cur.techBan.slice() : [];",
    "    const nowBan = [];", 'tech');
  const WA = scene({ shiftSrc: s4 });
  WA.eraShift.shift('anarchy_fracture');
  const r = WA.eraShift.shift('renaissance_reconstruction');
  const row = r.columns.tech.rows.filter(function (x) { return x.name === '铁器'; })[0];
  a(!(row && row.before === false), 'N4: 技栏不看当前禁用表 ⇒「前」永远 true ⇒ 链式对照变红');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);