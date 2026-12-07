#!/usr/bin/env node
// WorldAxis tests/v38-ex06-v2651.js (v2.651.0) — EXV38-06 打探/辟谣写口专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `hearsay-ledger` 有 version / heard，**但 ui/ 对 version 的引用数为 0**：
//   玩家在故事里只能被动接收传闻 —— 不能去打听，也不能当众辟谣。
//   本锁咬的三种假绿（前两种是写口最经典的）：
//     ① 打探不到就替玩家编一段（`target-unheard` 被抹成「打听到了」）；
//     ② 不幂等：反复打探把账本撑爆，还让「听了几个人」变成假的；
//     ③ 复制一份写逻辑（源码里出现 transact / draft.）——
//        看似能写，其实自带第二本 supersede 规则，早晚与 owner 打架。
//
// ── 判据 ───────────────────────────────────────────────────────
//   A 装载面：自述 ns / registerModule / 三处登记 / **零 transact / 零 draft.**
//   D 行为：打探落盘 + 幂等 + 四种拒收（unheard / missing-fields / owner-absent /
//     owner-threw / owner 拒收码转发）+ 辟谣广播（跳自己 / 上限截断 / 无名单）+
//     view 接线态 + 关掉 + 「本模块自己不写 store」自证（冻结快照仍能跑通）。
//   N 负控制：抹掉 unheard 分支 / 抹掉幂等 / 广播不跳自己（各恰中 1 次）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const REL = 'engines/probe-write.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');

console.log('=== v38-ex06-v2651: EXV38-06 打探 / 辟谣写口 ===');

a(SRC.indexOf('WA.probeWrite') >= 0, 'A1: 引擎自述命名空间 WA.probeWrite');
a(SRC.indexOf("registerModule('engines/probe-write.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记（kind engine）');
a(SRC.indexOf('transact(') < 0, 'A3: 源码零 transact（写全部转让 owner 的 version()）');
a(SRC.indexOf('draft.') < 0, 'A4: 源码零 draft.（不复制 supersede 规则）');
a(IDX.indexOf("'engines/probe-write.js'") >= 0, 'A5: 进 index.js LOAD_ORDER（首帧档）');
a(RUN.indexOf("'engines/probe-write.js'") >= 0, 'A6: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/probe-write.js': 'probeWrite'") >= 0, 'A7: 进 tool-diag-tables MODULE_EXPORTS');

// ── 夹具：一个记账的 owner 桩（记录每次调用的入参）──────────────
function mk(src, opt) {
  const o = opt || {};
  const calls = { heard: [], version: [] };
  const books = o.books || [{ listener: 'p_老王', content: '桥塌了三孔', from: 'p_李四', where: '茶楼' }];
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
    // 冻结快照：本模块若自己改 store 会立刻抛错（「自己不写」的自证）
    store: { get: function () { return Object.freeze({ chronicle: Object.freeze(books.slice()) }); } },
    __settingsRegs: []
  };
  if (o.owner !== null) {
    WA.hearsayLedger = o.owner || {
      heard: function (spec) {
        calls.heard.push(spec);
        if (o.heardThrows) throw new Error('boom-heard');
        const hit = books.filter(function (b) { return b.listener === 'p_' + spec.listener || b.listener === spec.listener; })[0];
        if (!hit) return { ok: true, known: false, reason: 'unheard' };
        return { ok: true, known: true, content: hit.content, from: hit.from, where: hit.where };
      },
      version: function (spec) {
        calls.version.push(spec);
        if (o.versionThrows) throw new Error('boom-version');
        if (o.versionReason) return { ok: false, reason: o.versionReason };
        return { ok: true, reason: 'versioned', id: 'hv_' + (calls.version.length) };
      }
    };
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, JSON: JSON, Object: Object, Array: Array, Math: Math, String: String, Number: Number, isFinite: isFinite, Date: Date };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: REL });
  return { WA: WA, calls: calls };
}
function safe(fn) { try { return fn(); } catch (e) { return { threw: String(e && e.message || e) }; } }

// ── D 行为 ──────────────────────────────────────────────────────
{
  const E = mk(SRC);
  const r = E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' });
  a(r.ok === true && r.reason === 'probed' && r.wrote === true, 'D1: 打探成功 ⇒ probed 且真落了一条');
  a(E.calls.version.length === 1 && E.calls.version[0].from === '老王' && E.calls.version[0].listener === '我',
    'D2: 落盘的版本**来源记成老王**、听者记成我（来路不丢）');
  a(r.content === '桥塌了三孔', 'D3: 转述的是老王那一版原文（不是重新编一句）');
  a(r.rebroadcast === 'pending', 'D4: 广播状态如实 pending（别人暂时还当你没听说）');
}
{
  const E = mk(SRC);
  E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' });
  // 第二次：owner 已经记下我这版 ⇒ 幂等
  E.WA.hearsayLedger.heard = (function (orig) {
    return function (spec) {
      if (spec.listener === '我') return { ok: true, known: true, content: '桥塌了三孔' };
      return orig(spec);
    };
  })(E.WA.hearsayLedger.heard);
  const r2 = E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' });
  a(r2.ok === true && r2.reason === 'identical' && r2.wrote === false, 'D5: 反复打探同一版 ⇒ identical 且**不落盘**（幂等）');
  a(E.calls.version.length === 1, 'D6: 幂等分支确实没调 version（账本没被撑爆）');
}
{
  const E = mk(SRC, { books: [] });
  const r = E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' });
  a(r.ok === false && r.reason === 'target-unheard', 'D7: 他也没听说过 ⇒ target-unheard');
  a(E.calls.version.length === 0, 'D8: target-unheard 时**一条都没写**（不替他编一段）');
}
{
  const E = mk(SRC);
  const r = E.WA.probeWrite.probe({ asker: '我', eventRef: '桥塌了' });
  a(r.ok === false && r.reason === 'missing-fields', 'D9: 少字段 ⇒ missing-fields（不猜一个目标出来）');
}
{
  const E = mk(SRC, { owner: null });
  const r = E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' });
  a(r.ok === false && r.reason === 'owner-absent' && r.file === 'engines/hearsay-ledger.js',
    'D10: owner 缺席 ⇒ 点名 engines/hearsay-ledger.js');
  const v = E.WA.probeWrite.view();
  a(v.wired === false && String(v.text).indexOf('接线缺口') >= 0, 'D11: view 如实报没接上（不装成「没人可问」）');
}
{
  const E = mk(SRC, { heardThrows: true });
  const r = E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' });
  a(r.ok === false && r.reason === 'owner-threw', 'D12: owner 读口抛错 ⇒ owner-threw（不吞成 unheard）');
}
{
  const E = mk(SRC, { versionReason: 'too-many-versions' });
  const r = E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' });
  a(r.ok === false && r.reason === 'too-many-versions', 'D13: owner 的拒收码原样转发（不换成「失败了」）');
}
{
  const E = mk(SRC);
  const r = E.WA.probeWrite.deny({ who: '我', eventRef: '桥塌了', text: '没有这回事', audience: ['老王', '李四', '我'] });
  a(r.ok === true && r.reason === 'denied' && r.declared.indexOf('否认：没有这回事') === 0, 'D14: 辟谣先落本人的否认版本');
  a(r.told.length === 2 && r.told.indexOf('我') < 0, 'D15: 广播跳过自己（名单里有自己也不重复记）');
  a(E.calls.version.length === 3, 'D16: 本人 1 条 + 广播 2 条 = 3 次 version（逐人一条，不合并）');
  a(r.rebroadcast === 'pending', 'D17: 辟谣也如实 pending（传开要时间，不假装全城已读）');
}
{
  const E = mk(SRC, { settings: { maxAudience: 2 } });
  const r = E.WA.probeWrite.deny({ who: '我', eventRef: '桥塌了', text: '瞎传', audience: ['甲', '乙', '丙', '丁'] });
  a(r.told.length === 2 && r.capped === true, 'D18: 广播上限生效且 capped 如实报（不静默丢人）');
}
{
  const E = mk(SRC);
  const r = E.WA.probeWrite.deny({ who: '我', eventRef: '桥塌了', text: '瞎传' });
  a(r.ok === true && r.reason === 'denied' && r.rebroadcast === 'no-audience', 'D19: 没填名单 ⇒ 只记本人否认，广播状态 no-audience');
}
{
  const E = mk(SRC, { settings: { enabled: false } });
  const r = E.WA.probeWrite.view();
  a(r.enabled === false && String(r.text).indexOf('休眠') >= 0, 'D20: 关掉 ⇒ 如实「休眠」');
  const p = E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' });
  a(p.ok === false && p.reason === 'disabled', 'D21: 关掉时打探也被拒（写口不该绕开关）');
}
{
  const E = mk(SRC);
  const r = safe(function () { return E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' }); });
  a(!r.threw && r.ok === true, 'D22: store 快照被 Object.freeze 也能跑通 —— 本模块**自己不写 store**（写只在 owner）');
  a(E.WA.probeWrite.setSettings({ enabled: true }).ok === true, 'E1: setSettings 写后回读一致');
  a(E.WA.probeWrite.getSettings().maxAudience === 8, 'E2: 默认 maxAudience=8（读数可复算）');
}

// ── N 负控制 ────────────────────────────────────────────────────
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
function unheardWrites(src) {
  const E = mk(src, { books: [] });
  const r = safe(function () { return E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' }); });
  if (r.threw) return -1;
  return E.calls.version.length;
}
{
  const s = cut(SRC, "if (heard.known !== true) {", 'if (false) {', 'unheard');
  a(unheardWrites(s) === 1, 'N1: 抹掉 unheard 分支 ⇒ 打探不到也写一条（编出来的内容）→ 判据变红');
  a(unheardWrites(SRC) === 0, 'N1b: 原版上同款判据为真');
}
function secondProbeWrites(src) {
  const E = mk(src);
  E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' });
  E.WA.hearsayLedger.heard = function (spec) {
    if (spec.listener === '我') return { ok: true, known: true, content: '桥塌了三孔' };
    return { ok: true, known: true, content: '桥塌了三孔', from: 'p_李四' };
  };
  const r = safe(function () { return E.WA.probeWrite.probe({ asker: '我', target: '老王', eventRef: '桥塌了' }); });
  if (r.threw) return -1;
  return E.calls.version.length;
}
{
  const s = cut(SRC, "if (mine && mine.ok !== false && mine.known === true && clean(mine.content, 140) === content) {",
    'if (false) {', 'identical');
  a(secondProbeWrites(s) === 2, 'N2: 抹掉幂等分支 ⇒ 第二次打探又写一条（账本被撑爆）→ 判据变红');
  a(secondProbeWrites(SRC) === 1, 'N2b: 原版上同款判据为真');
}
function selfTold(src) {
  const E = mk(src);
  const r = safe(function () { return E.WA.probeWrite.deny({ who: '我', eventRef: '桥塌了', text: '瞎传', audience: ['我'] }); });
  if (r.threw) return null;
  return r.told;
}
{
  const s = cut(SRC, 'if (!one || one === who) return;', 'if (!one) return;', 'self-told');
  a((selfTold(s) || []).indexOf('我') >= 0, 'N3: 广播不跳过自己 ⇒ 自己听自己说（账上多一条假记录）→ 判据变红');
  a((selfTold(SRC) || []).length === 0, 'N3b: 原版上同款判据为真');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);