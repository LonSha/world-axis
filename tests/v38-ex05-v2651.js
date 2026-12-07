#!/usr/bin/env node
// WorldAxis tests/v38-ex05-v2651.js (v2.651.0) — EXV38-05 传闻溯源专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `hearsayLedger.trace({id})` 能对质，但**只认版本 id**：玩家手上没有 id，
//   只有「那件事」与「我听谁说的」。于是「这条从哪来、过了几个人、被谁改了」不存在。
//   本锁咬的三种假绿：
//     ① 自己撸链（第二本账，缺环时顺手替玩家补一个「大概是他说的」）；
//     ② 只给一句「传了 3 跳」不给逐跳（数字有，路没有）；
//     ③ 失真当成判对错（写「谁在撒谎」—— 那是 K3 的事，本引擎越界）。
//
// ── 判据 ───────────────────────────────────────────────────────
//   A 装载面：自述 ns / registerModule / 三处登记 / 零 transact / 零 draft.
//   D 行为：按 (事, 听者) 定位 → 调 owner 拿链 → 翻成「你 → 源头」+ 逐跳差字；
//     unheard / owner-absent / owner-threw / chain-broken 四种拒绝**各自可辨**；
//     list / view 空态；maxHops 截断；零世界写自证。
//   N 负控制：源头取反 / 失真恒 0 / 缺席不点名（各恰中 1 次）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const REL = 'engines/hearsay-trace.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');

console.log('=== v38-ex05-v2651: EXV38-05 传闻溯源（链 + 失真） ===');

a(SRC.indexOf('WA.hearsayTrace') >= 0, 'A1: 引擎自述命名空间 WA.hearsayTrace');
a(SRC.indexOf("registerModule('engines/hearsay-trace.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记（kind engine）');
a(SRC.indexOf('transact(') < 0, 'A3: 源码零 transact（溯源是读口，不许写世界）');
a(SRC.indexOf('draft.') < 0, 'A4: 源码零 draft.（不复制写逻辑）');
a(IDX.indexOf("'engines/hearsay-trace.js'") >= 0, 'A5: 进 index.js LOAD_ORDER（首帧档）');
a(RUN.indexOf("'engines/hearsay-trace.js'") >= 0, 'A6: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/hearsay-trace.js': 'hearsayTrace'") >= 0, 'A7: 进 tool-diag-tables MODULE_EXPORTS');

// ── 夹具 ────────────────────────────────────────────────────────
const CHRON = { chronicle: [
  { id: 'hv_1_a', kind: 'hearsay', eventRef: '桥塌了', listener: 'p_老张', content: '桥塌了', from: '现场', where: '码头', round: 1, at: 100 },
  { id: 'hv_3_b', kind: 'hearsay', eventRef: '桥塌了', listener: 'p_李四', content: '桥塌了两孔', from: 'p_老张', where: '茶楼', round: 3, at: 300 },
  { id: 'hv_5_c', kind: 'hearsay', eventRef: '桥塌了', listener: 'p_我', content: '桥断了两孔，死了三个人', from: 'p_李四', where: '街上', round: 5, at: 500 }
] };
function mk(src, opt) {
  const o = opt || {};
  const WA = {
    registerModule: function () {},
    settingsBus: {
      read: function () { return o.settings || {}; },
      normalize: function (reg, val) {
        const out = Object.assign({}, val);
        const b = reg && reg.bounds;
        if (b) Object.keys(b).forEach(function (k) {
          const rng = b[k];
          if (out[k] !== undefined && (out[k] < rng[0] || out[k] > rng[1])) out[k] = Math.min(rng[1], Math.max(rng[0], out[k]));
        });
        return out;
      },
      saveOrThrow: function (reg, v) { o.saved = v; }
    },
    store: { get: function () { return o.data === undefined ? CHRON : o.data; } },
    __settingsRegs: []
  };
  if (o.owner !== null) {
    WA.hearsayLedger = o.owner || {
      trace: function (spec) {
        return { ok: true, id: spec.id, reason: 'traced',
          chain: [
            { listener: 'p_我', from: 'p_李四', where: '街上', round: 5 },
            { listener: 'p_李四', from: 'p_老张', where: '茶楼', round: 3 },
            { listener: 'p_老张', from: '现场', where: '码头', round: 1 }
          ] };
      }
    };
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, JSON: JSON, Object: Object, Array: Array, Math: Math, String: String, Number: Number, isFinite: isFinite, Date: Date };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: REL });
  return WA;
}
function safe(fn) { try { return fn(); } catch (e) { return { threw: String(e && e.message || e) }; } }

// ── D 行为 ──────────────────────────────────────────────────────
{
  const WA = mk(SRC);
  const r = WA.hearsayTrace.trace({ eventRef: '桥塌了', listener: '我' });
  a(r.ok === true && r.hops === 3, 'D1: 按 (事, 听者) 就能追 —— 不必先知道版本 id（实 ' + r.hops + ' 跳）');
  a(r.path[0].listener === '我' && r.root.listener === '老张', 'D2: 路径从「你」走到「源头」（path[0]=你，root=最早那个人）');
  a(r.root.round === 1 && r.root.where === '码头', 'D3: 源头带轮次与地点（第 1 轮 / 码头）');
  a(r.distortion.changed === 2 && r.distortion.driftChars > 0, 'D4: 失真逐跳算出来（2 人说法变了，合计差 ' + r.distortion.driftChars + ' 字）');
  a(String(r.text).indexOf('最早出自 老张') >= 0, 'D5: 一句话说清来路（谁最早 / 传了几跳 / 几人改口）');
  a(r.lines.length === 3 && r.lines[0].indexOf('第 5 轮') >= 0, 'D6: 逐跳一行（不是只有一个总数）');
  a(String(r.text).indexOf('撒谎') < 0, 'D7: 不说谁在撒谎（失真不是判对错 —— K3 才判）');
}
{
  const WA = mk(SRC);
  const r = WA.hearsayTrace.trace({ eventRef: '桥塌了', listener: '路人甲' });
  a(r.ok === false && r.reason === 'unheard', 'D8: 他没听说过 ⇒ unheard（不是「链断了」，也不是空成功）');
}
{
  const WA = mk(SRC, { owner: null });
  const r = WA.hearsayTrace.trace({ eventRef: '桥塌了', listener: '我' });
  a(r.ok === false && r.reason === 'owner-absent' && r.file === 'engines/hearsay-ledger.js',
    'D9: owner 缺席 ⇒ 点名 engines/hearsay-ledger.js（绝不自己撸一遍链）');
}
{
  const WA = mk(SRC, { owner: { trace: function () { throw new Error('boom'); } } });
  const r = WA.hearsayTrace.trace({ eventRef: '桥塌了', listener: '我' });
  a(r.ok === false && r.reason === 'owner-threw', 'D10: owner 抛错 ⇒ owner-threw（不吞成空链）');
}
{
  const WA = mk(SRC, { owner: { trace: function () { return { ok: true, reason: 'chain-broken', chain: [{ listener: 'p_我', from: 'p_李四', round: 5 }], brokenAt: { listener: 'p_我', round: 5 } }; } } });
  const r = WA.hearsayTrace.trace({ eventRef: '桥塌了', listener: '我' });
  a(r.ok === true && r.reason === 'chain-broken' && r.brokenAt && r.brokenAt.round === 5,
    'D11: 缺环原样转发 + brokenAt（断在第几轮由 owner 说，本模块不改写）');
}
{
  const WA = mk(SRC);
  const l = WA.hearsayTrace.list();
  a(l.length === 1 && l[0].eventRef === '桥塌了' && l[0].versions === 3, 'D12: list 按事汇总（1 件事 / 3 个版本）');
  a(l[0].listeners.length === 3, 'D13: list 带上听者名单（3 位），便于玩家挑一个来追');
  const v = WA.hearsayTrace.view();
  a(v.total === 1 && String(v.text).indexOf('账上有 1 件事') >= 0, 'D14: view 无参 ⇒ 账上有几件事在传');
}
{
  const WA = mk(SRC, { data: { chronicle: [] } });
  const v = WA.hearsayTrace.view();
  a(v.total === 0 && String(v.text).indexOf('先有人听说') >= 0, 'D15: 空账 ⇒ 「先有人听说，才谈这条是从哪来的」');
}
{
  const WA = mk(SRC, { owner: null });
  const v = WA.hearsayTrace.view();
  a(String(v.text).indexOf('接线缺口') >= 0, 'D16: owner 缺席 ⇒ 空态点名并说接线缺口（不装成「没人传话」）');
}
{
  const WA = mk(SRC, { settings: { enabled: false } });
  const r = WA.hearsayTrace.view();
  a(r.enabled === false && String(r.text).indexOf('休眠') >= 0, 'D17: 关掉 ⇒ 如实「休眠」');
}
{
  const longChain = [];
  for (let i = 10; i >= 1; i--) longChain.push({ listener: 'p_x' + i, from: 'p_x' + (i - 1), round: i });
  const WA = mk(SRC, { owner: { trace: function () { return { ok: true, reason: 'traced', chain: longChain }; } } });
  const r = WA.hearsayTrace.trace({ eventRef: '桥塌了', listener: '我' });
  a(r.ok === true && r.path.length === 8 && r.truncated === true, 'D18: 超过 maxHops ⇒ 只列 8 跳且 truncated 如实报');
}
{
  const WA = mk(SRC);
  const before = JSON.stringify(WA.store.get());
  WA.hearsayTrace.trace({ eventRef: '桥塌了', listener: '我' });
  WA.hearsayTrace.view();
  const after = JSON.stringify(WA.store.get());
  a(before === after, 'D19: 追踪前后 store 快照逐字节相同 —— 零世界写自证');
}
{
  const WA = mk(SRC);
  a(WA.hearsayTrace.setSettings({ enabled: true }).ok === true, 'E1: setSettings 写后回读一致');
  a(WA.hearsayTrace.getSettings().maxHops === 8, 'E2: 默认 maxHops=8（读数可复算）');
}

// ── N 负控制 ────────────────────────────────────────────────────
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
function rootName(src) {
  const WA = mk(src);
  const r = safe(function () { return WA.hearsayTrace.trace({ eventRef: '桥塌了', listener: '我' }); });
  if (r.threw) return null;
  return (r.root || {}).listener || null;
}
{
  const s = cut(SRC, 'const root = path.length ? path[path.length - 1] : null;',
    'const root = path.length ? path[0] : null;', 'root');
  a(rootName(s) === '我', 'N1: 把「源头」取成「你」⇒ 来路反了 → 判据变红（实 ' + rootName(s) + '）');
  a(rootName(SRC) === '老张', 'N1b: 原版上同款判据为真');
}
function changedOf(src) {
  const WA = mk(src);
  const r = safe(function () { return WA.hearsayTrace.trace({ eventRef: '桥塌了', listener: '我' }); });
  if (r.threw) return null;
  return (r.distortion || {}).changed;
}
{
  const s = cut(SRC, 'if (d > 0) { changed++; drift += d; }', '/* 失真不记 */', 'changed');
  a(changedOf(s) === 0, 'N2: 不记失真 ⇒ changed 恒 0（「一路没变」的假象）→ 判据变红');
  a(changedOf(SRC) === 2, 'N2b: 原版上同款判据为真');
}
function ownerNameOf(src) {
  const WA = mk(src, { owner: null });
  const r = safe(function () { return WA.hearsayTrace.trace({ eventRef: '桥塌了', listener: '我' }); });
  if (r.threw) return null;
  return r.file || null;
}
{
  const s = cut(SRC, "return { ok: false, reason: 'owner-absent', file: 'engines/hearsay-ledger.js' };",
    "return { ok: false, reason: 'owner-absent', file: '未知' };", 'owner-name');
  a(ownerNameOf(s) === '未知', 'N3: 缺席不点名引擎文件 ⇒ 玩家不知道该去修哪个 → 判据变红');
  a(ownerNameOf(SRC) === 'engines/hearsay-ledger.js', 'N3b: 原版上同款判据为真');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);