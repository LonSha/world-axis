#!/usr/bin/env node
// WorldAxis tests/v37-ex16-v2648.js (v2.648.0) — EXV37-16 伏笔到期催收 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   `foreshadow-germination` 只判「该萌芽了」，`foreshadow-tree` 只维护四态。
//   没有一处判「**到期未回收**」：伏笔可以埋一辈子。三种假绿能骗过读源码：
//     ① **到期不判**：定了期限，overdue() 永远返回空（判据在，阈值没接上）；
//     ② **没定过期限的当成已还清**：unmeasured 被吞进「合格」，表看着干净；
//     ③ **还了不离场**：pay() 记了账，overdue() 仍把同一条列出来。
//   本锁对三面各咬一条，且每条负控制都「恰中 1 次」。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：三个函数 / 种子面单一真源 / 四态表不复制 / 零 localStorage / 走 store.transact。
//   D 引擎行为：期限、批量、幂等、到期/未到期、回收离场、早还、源头已离场、排序、unmeasured。
//   E 边界：坏天数回 allowed、无种子、未知种子、缺 id、disabled、store 不可用。
//   N 负控制：不过滤已回收 / unmeasured 吞空 / 回收不查重 / 不跳已离场 / 天数取整错 / 排序拿掉。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const SRC = fs.readFileSync(path.join(BASE, 'engines/payoff-deadline.js'), 'utf8');
const DAY = 24 * 60 * 60 * 1000;
const T0 = 1700000000000;
console.log('=== v37-ex16-v2648: EXV37-16 伏笔到期催收 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('function deadline(') >= 0 && SRC.indexOf('function overdue(') >= 0
  && SRC.indexOf('function pay(') >= 0,
  'A1: 三个函数各有自己的口（deadline / overdue / pay）');
a(SRC.indexOf('s.foreshadowTree') >= 0 && SRC.indexOf('bag.trees') >= 0,
  'A2: 种子面直接读 foreshadow-tree 的 trees（不另造一份种子表）');
a(SRC.indexOf("const DONE = { harvested: true, decayed: true };") >= 0,
  'A3: 四态语义只引用「已离场」两项，不复制整张状态机');
a(SRC.indexOf('localStorage') < 0,
  'A4: 本模块零 localStorage —— 期限与回收都进 store');
a(SRC.indexOf('WA.store.transact(') >= 0,
  'A5: 写路径走 store.transact（不绕过事务）');

// ── 夹具 ────────────────────────────────────────────────────────
function mkWA(opt) {
  const o = opt || {};
  const data = { foreshadowTree: { trees: o.trees || defaultTrees() } };
  if (o.due) data.payoffDeadline = { due: o.due, paid: {} };
  const WA = {
    clock: { now: function () { return o.now == null ? T0 : o.now; } },
    store: {
      get: function () { return data; },
      transact: function (fn) {
        const draft = JSON.parse(JSON.stringify(data));
        const r = fn(draft);
        if (r === false) return false;
        data.__draft = draft;
        Object.keys(data).forEach(function (k) { if (k !== '__draft' && k !== 'foreshadowTree' && k !== 'payoffDeadline') delete data[k]; });
        data.foreshadowTree = draft.foreshadowTree;
        if (draft.payoffDeadline) data.payoffDeadline = draft.payoffDeadline;
        delete data.__draft;
        return true;
      }
    }
  };
  return WA;
}
function defaultTrees() {
  return [
    { id: 't_ring', title: '指环的来路', status: 'planted' },
    { id: 't_letter', title: '那封没寄出的信', status: 'dormant' },
    { id: 't_bridge', title: '断桥那晚', status: 'dormant' }
  ];
}
function load(src, WA) { vm.runInNewContext(src, { window: { WorldAxis: WA } }, { filename: 'payoff-deadline.js' }); return WA; }
function scene(opt) { return load(SRC, mkWA(opt)); }

// ── D 引擎行为 ──────────────────────────────────────────────────
{
  const WA = scene({});
  const r = WA.payoffDeadline.deadline({ id: 't_ring', days: 10, at: T0 });
  a(r.ok === true && r.set.length === 1 && r.set[0].dueAt === T0 + 10 * DAY,
    'D1: deadline 给出到期时刻（10 天 ⇒ at + 10×DAY，毫秒整数）');
}
{
  const WA = scene({});
  const r = WA.payoffDeadline.deadline({ all: true, days: 7, at: T0 });
  a(r.ok === true && r.set.length === 3 && r.skipped.length === 0,
    'D2: all:true 给每一条种子各定一份期限（3 条）');
}
{
  const WA = scene({});
  WA.payoffDeadline.deadline({ id: 't_ring', days: 10, at: T0 });
  const r2 = WA.payoffDeadline.deadline({ id: 't_ring', days: 10, at: T0 + 5 * DAY });
  a(r2.ok === true && r2.set.length === 0 && r2.skipped[0].reason === 'unchanged'
    && r2.skipped[0].dueAt === T0 + 10 * DAY,
    'D3: 同一条种子同天数再定 ⇒ unchanged，且 dueAt 不被推后（幂等：不许靠重设续命）');
}
{
  const WA = scene({});
  WA.payoffDeadline.deadline({ id: 't_ring', days: 10, at: T0 });
  const early = WA.payoffDeadline.overdue({ at: T0 + 9 * DAY });
  const late = WA.payoffDeadline.overdue({ at: T0 + 10 * DAY });
  a(early.count === 0 && late.count === 1 && late.rows[0].id === 't_ring' && late.rows[0].daysOver === 0,
    'D4: 到期日当天才算超期（差一天不列），daysOver 从 0 起');
}
{
  const WA = scene({});
  WA.payoffDeadline.deadline({ id: 't_ring', days: 10, at: T0 });
  const o = WA.payoffDeadline.overdue({ at: T0 + 13 * DAY });
  a(o.count === 1 && o.rows[0].daysOver === 3 && o.unmeasuredCount === 2,
    'D5: 超期天数按整天算（13−10 ⇒ 3），另两条未定期限的单列进 unmeasured');
}
{
  const WA = scene({});
  WA.payoffDeadline.deadline({ id: 't_ring', days: 10, at: T0 });
  const p = WA.payoffDeadline.pay({ id: 't_ring', at: T0 + 12 * DAY, by: '玩家' });
  const o = WA.payoffDeadline.overdue({ at: T0 + 12 * DAY });
  a(p.ok === true && p.wasOverdue === true && p.daysOver === 2 && o.count === 0,
    'D6: pay 之后立刻离场（overdue 不再列它），且如实回报「逾期几天才还的」');
}
{
  const WA = scene({});
  WA.payoffDeadline.deadline({ id: 't_ring', days: 30, at: T0 });
  const p = WA.payoffDeadline.pay({ id: 't_ring', at: T0 + 2 * DAY });
  a(p.ok === true && p.wasOverdue === false && p.daysOver === 0,
    'D7: 提前还也允许（wasOverdue=false），不强迫等到期');
}
{
  const WA = scene({});
  WA.payoffDeadline.deadline({ id: 't_ring', days: 10, at: T0 });
  WA.payoffDeadline.pay({ id: 't_ring', at: T0 + 11 * DAY });
  const rd = WA.payoffDeadline.read({ at: T0 + 11 * DAY });
  a(rd.ok === true && rd.paid === 1 && rd.overdue === 0 && rd.due === 0 && rd.seeds === 3,
    'D8: read() 三个数各归各位（due 减一、paid 加一、overdue 归零），种子总数不动');
}
{
  const WA = scene({ trees: [{ id: 't_old', title: '旧案', status: 'harvested' }] });
  const r = WA.payoffDeadline.deadline({ all: true, days: 10, at: T0 });
  a(r.ok === true && r.set.length === 0 && r.skipped[0].reason === 'already-closed'
    && r.skipped[0].status === 'harvested',
    'D9: 已回收的种子不设期限（给离场的东西定催收日是噪音）');
}
{
  const WA = scene({ trees: [{ id: 't_old', title: '旧案', status: 'decayed' }] });
  const p = WA.payoffDeadline.pay({ id: 't_old', at: T0 });
  a(p.ok === false && p.reason === 'source-closed' && p.status === 'decayed',
    'D10: 源头已淡忘的种子不许在这里记回收（如实说「源头已离场」）');
}
{
  const WA = scene({});
  WA.payoffDeadline.pay({ id: 't_ring', at: T0 });
  const p2 = WA.payoffDeadline.pay({ id: 't_ring', at: T0 + DAY });
  const rd = WA.payoffDeadline.read({ at: T0 + DAY });
  a(p2.ok === false && p2.reason === 'already-paid' && p2.paidAt === T0 && rd.paid === 1,
    'D11: 同一伏笔不许重复回收（幂等负控的正向面：第二次拒收且不改账）');
}
{
  const WA = scene({});
  WA.payoffDeadline.deadline({ all: true, days: 5, at: T0 });
  // 三条同时到期；再单独把两条推成不同逾期天数
  WA.payoffDeadline.deadline({ id: 't_ring', days: 1, at: T0 });
  WA.payoffDeadline.deadline({ id: 't_bridge', days: 3, at: T0 });
  const o = WA.payoffDeadline.overdue({ at: T0 + 6 * DAY });
  a(o.rows.length === 3 && o.rows[0].daysOver >= o.rows[1].daysOver
    && o.rows[1].daysOver >= o.rows[2].daysOver,
    'D12: 超期清单按逾期天数降序（最该还的排最前）');
}
{
  const WA = scene({});
  const o = WA.payoffDeadline.overdue({ at: T0 + 100 * DAY });
  a(o.ok === true && o.count === 0 && o.unmeasuredCount === 3
    && o.unmeasured.map(function (x) { return x.id; }).join(',') === 't_ring,t_letter,t_bridge',
    'D13: 一天期限都没定过时：超期 0 但 unmeasured 3 —— **没量过的单列，不当作合格**');
}
{
  const WA = scene({});
  WA.settingsBus = {
    read: function () { return { enabled: false }; },
    normalize: function (r, v) { return v; }
  };
  const WA2 = load(SRC, WA);
  const d = WA2.payoffDeadline.deadline({ id: 't_ring', at: T0 });
  const o = WA2.payoffDeadline.overdue({ at: T0 });
  const p = WA2.payoffDeadline.pay({ id: 't_ring', at: T0 });
  a(d.ok === false && d.reason === 'disabled' && o.ok === false && o.reason === 'disabled'
    && p.ok === false && p.reason === 'disabled',
    'D14: 关着的时候三个口全都如实拒收（不静默当成功）');
}

// ── E 边界 ──────────────────────────────────────────────────────
{
  const WA = scene({});
  const z = WA.payoffDeadline.deadline({ id: 't_ring', days: 0, at: T0 });
  const neg = WA.payoffDeadline.deadline({ id: 't_ring', days: -3, at: T0 });
  const big = WA.payoffDeadline.deadline({ id: 't_ring', days: 99999, at: T0 });
  a(z.reason === 'bad-days' && neg.reason === 'bad-days' && big.reason === 'bad-days'
    && Array.isArray(z.allowed) && z.allowed[1] === 3650,
    'E1: 坏天数（0 / 负 / 超上限）全部拒收，并把 allowed 区间交回去');
}
{
  const WA = scene({ trees: [] });
  const r = WA.payoffDeadline.deadline({ all: true, at: T0 });
  a(r.ok === false && r.reason === 'no-seeds',
    'E2: 一条种子都没有 ⇒ no-seeds（不静默给一张空期限表）');
}
{
  const WA = scene({});
  const r = WA.payoffDeadline.deadline({ id: 't_nope', at: T0 });
  a(r.ok === false && r.reason === 'unknown-seed' && r.id === 't_nope',
    'E3: 未知种子拒绝定期限，并点名是哪一个');
}
{
  const WA = scene({});
  const r = WA.payoffDeadline.deadline({ days: 10, at: T0 });
  a(r.ok === false && r.reason === 'missing-id',
    'E4: 既没 id 也没 all ⇒ missing-id（不许「默认全量」）');
}
{
  const WA = scene({});
  const r = WA.payoffDeadline.pay({ at: T0 });
  a(r.ok === false && r.reason === 'missing-id',
    'E5: pay 缺 id ⇒ missing-id');
}
{
  const WA = scene({});
  delete WA.store;
  const r = WA.payoffDeadline.deadline({ id: 't_ring', at: T0 });
  a(r.ok === false,
    'E6: store 不可用时写路径如实失败（不假装定了期限）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
// 共用判据：回收之后 overdue 必须为 0
function paidLeaves(src) {
  const WA = load(src, mkWA({}));
  WA.payoffDeadline.deadline({ id: 't_ring', days: 10, at: T0 });
  WA.payoffDeadline.pay({ id: 't_ring', at: T0 + 11 * DAY });
  return WA.payoffDeadline.overdue({ at: T0 + 11 * DAY }).count === 0;
}
{
  const s = cut(SRC, "      if (paidIds.indexOf(t.id) >= 0) return;  // 还过的也不进", '', 'paid-filter');
  a(paidLeaves(s) === false, 'N1: 不排除已回收 ⇒「pay 后离场」变红（还过的又回到催收单上）');
}
// 共用判据：没定过期限的种子必须出现在 unmeasured
function unmeasuredListed(src) {
  const WA = load(src, mkWA({}));
  const o = WA.payoffDeadline.overdue({ at: T0 });
  return o.unmeasuredCount === 3 && o.rows.length === 0;
}
{
  const s = cut(SRC, "      if (!rec) { unmeasured.push({ id: t.id, title: t.title, status: t.status }); return; }",
    '      if (!rec) { return; }', 'unmeasured');
  a(unmeasuredListed(s) === false, 'N2: 没定期限的种子被吞掉 ⇒「unmeasured 单列」变红');
}
// 共用判据：第二次回收必须被拒
function payIdempotent(src) {
  const WA = load(src, mkWA({}));
  WA.payoffDeadline.pay({ id: 't_ring', at: T0 });
  const p2 = WA.payoffDeadline.pay({ id: 't_ring', at: T0 + DAY });
  return p2.ok === false && p2.reason === 'already-paid';
}
{
  const s = cut(SRC, "    if (b.paid[id]) { stat.refused++; stat.lastReason = 'already-paid'; return { ok: false, reason: 'already-paid', id: id, paidAt: b.paid[id].at }; }",
    '', 'pay-idem');
  a(payIdempotent(s) === false, 'N3: 回收不查重 ⇒「同一伏笔不许重复回收」变红');
}
// 共用判据：已回收的种子不设期限
function closedSkipped(src) {
  const WA = load(src, mkWA({ trees: [{ id: 't_old', title: '旧案', status: 'harvested' }] }));
  const r = WA.payoffDeadline.deadline({ all: true, days: 10, at: T0 });
  return r.set.length === 0 && r.skipped.length === 1 && r.skipped[0].reason === 'already-closed';
}
{
  const s = cut(SRC, "        if (DONE[t.status]) { skipped.push({ id: t.id, reason: 'already-closed', status: t.status }); return; }",
    '', 'closed-skip');
  a(closedSkipped(s) === false, 'N4: 不跳已离场 ⇒「已回收的不设期限」变红');
}
// 共用判据：整天取整必须是 floor
function floorDays(src) {
  const WA = load(src, mkWA({}));
  WA.payoffDeadline.deadline({ id: 't_ring', days: 10, at: T0 });
  const o = WA.payoffDeadline.overdue({ at: T0 + 10 * DAY + 36 * 60 * 60 * 1000 }); // 10 天 + 36 小时
  return o.rows.length === 1 && o.rows[0].daysOver === 1;
}
{
  const s = cut(SRC, '        daysOver: Math.floor((at - rec.dueAt) / DAY_MS), days: rec.days });',
    '        daysOver: Math.ceil((at - rec.dueAt) / DAY_MS), days: rec.days });', 'floor');
  a(floorDays(s) === false, 'N5: 超期天数改 ceil ⇒「按整天算」变红（1 天半算成 2 天）');
}
// 共用判据：排序必须是逾期天数降序
function sortedDesc(src) {
  const WA = load(src, mkWA({}));
  WA.payoffDeadline.deadline({ all: true, days: 5, at: T0 });
  WA.payoffDeadline.deadline({ id: 't_ring', days: 1, at: T0 });
  WA.payoffDeadline.deadline({ id: 't_bridge', days: 3, at: T0 });
  const o = WA.payoffDeadline.overdue({ at: T0 + 6 * DAY });
  return o.rows[0].id === 't_ring' && o.rows[2].id === 't_letter';
}
{
  const s = cut(SRC, '    rows.sort(function (x, y) { return (y.daysOver - x.daysOver) || (x.id < y.id ? -1 : 1); });',
    '', 'sort');
  a(sortedDesc(s) === false, 'N6: 拿掉排序 ⇒「最该还的排最前」变红（输入顺序决定清单顺序）');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);