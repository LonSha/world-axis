#!/usr/bin/env node
// WorldAxis tests/v38-ex03-v2651.js (v2.651.0) — EXV38-03 换装/易容写口 专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `attire-state`（衣着）与 `masks`（假面·口径 vs 露馅）**只有读没有玩家写口**：
//   玩家看得见自己穿什么、遮什么，却**改不了**。K2「做不了」在这一族上的具体形态
//   就是「引擎能算，玩家一辈子碰不到那把写钥匙」。
//
// ── 这一族最容易出的两种假绿（本锁各钉一条）────────────────────
//   ① **复制一份写逻辑**：在新模块里再写一遍「口径不能等于露馅」「衣着状态枚举」，
//      于是同一件事有了第二处真源，改一处漏一处。判据：源码**零 transact、零 draft.**，
//      校验/裁剪/拒收码全部由 owner 出。
//   ② **拒收改写成成功**：owner 说 `identical` / `missing`，包装层却返回 ok，
//      玩家以为换上了，世界没变。判据：owner 的 reason 必须原样透传，且不计成功数。
//   另有一条留面：改完「让别人重新认我」需要事件总线，本模块明写 `rebroadcast:'pending'`，
//   **不许假装已经广播**（真广播属 V39 事件闭环）。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：出口 / 零 localStorage / 零 transact / 三把钥匙都打在 owner 上 / 留面在返回里。
//   D 引擎行为：设面具 / 卸面具 / 换装 / 拒收透传 / 现状合读 / 空态 / 关着如实报 / 计数。
//   E 边界：缺 who / owner 缺席 / spec 为 null / 超长裁剪 / 总线缺席。
//   N 负控制：outcome 抹平 / 去掉 rebroadcast / 拒收当成功 / 关着不拦 / 空态编造。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const SRC = fs.readFileSync(path.join(BASE, 'engines/disguise-write.js'), 'utf8');
console.log('=== v38-ex03-v2651: EXV38-03 换装/易容写口 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(['setMask: setMask', 'dropMask: dropMask', 'setAttire: setAttire', 'view: view',
  'getSettings: settings', 'setSettings: setSettings', 'reset: reset', 'stat: function ()']
  .every(function (k) { return SRC.indexOf(k) >= 0; }),
  'A1: 八个口各就各位（setMask / dropMask / setAttire / view / 读写设置 / reset / stat）');
a(SRC.indexOf('localStorage') < 0, 'A2: 零 localStorage');
a(SRC.indexOf('transact(') < 0 && SRC.indexOf('draft.') < 0,
  'A3: **零 transact、零 draft.** —— 世界写入仍归 owner，本模块只是一把递给玩家的钥匙（铁律 7）');
a(['WA.masks.setMask(', 'WA.masks.dropMask(', 'WA.attireState.update('].every(function (k) { return SRC.indexOf(k) >= 0; }),
  'A4: 三把钥匙都**打在 owner 的真实写口上**（不是自己另开一条写路径）');
a(SRC.indexOf("rebroadcast: 'pending'") >= 0,
  'A5: 返回里明写 rebroadcast=pending（他人认知刷新没做就写没做，不许假装已广播）');

// ── 夹具 ────────────────────────────────────────────────────────
function mkWA(opt) {
  const o = opt || {};
  const busData = {};
  const seen = { mask: [], drop: [], attire: [] };
  const WA = {
    settingsBus: o.noBus ? undefined : {
      read: function (reg) { return busData[reg.key] || {}; },
      normalize: function (reg, v) { return Object.assign({}, reg.def, v || {}); },
      saveOrThrow: function (reg, v) { if (o.readBackBroken) { busData[reg.key] = { enabled: !v.enabled }; return; } busData[reg.key] = Object.assign({}, v); }
    },
    registerModule: function () {},
    __seen: seen
  };
  if (o.disabled) WA.settingsBus.read = function () { return { enabled: false }; };
  if (!o.noMasks) {
    WA.masks = {
      setMask: function (person, mask) {
        seen.mask.push({ person: person, mask: mask });
        if ((mask || {}).face === '同一') return { ok: false, reason: 'identical', person: person };
        if (!(mask || {}).face) return { ok: false, reason: 'missing-fields' };
        return { ok: true, person: person, existed: false };
      },
      dropMask: function (person) {
        seen.drop.push(person);
        if (person === '无面') return { ok: false, reason: 'missing', person: person };
        return { ok: true, person: person };
      },
      read: function (person) {
        if (person === '阿岚') return { ok: true, person: '阿岚', face: '商队伙计', tell: '左手旧伤' };
        return { ok: false, reason: 'missing', person: person };
      }
    };
  }
  if (!o.noAttire) {
    WA.attireState = {
      update: function (spec) {
        seen.attire.push(spec);
        if ((spec || {}).bad) return { ok: false, reason: 'bad-cause', spec: spec };
        return { ok: true, who: (spec || {}).who, changes: 1 };
      },
      read: function (person) {
        if (person === '阿岚') return { ok: true, who: '阿岚', outfitStyle: '短褐' };
        return { ok: false, reason: 'unknown', who: person };
      }
    };
  }
  return WA;
}
function load(src, WA) { vm.runInNewContext(src, { window: { WorldAxis: WA } }, { filename: 'disguise-write.js' }); return WA; }
function scene(opt) { return load(SRC, mkWA(opt)); }

// ── D 引擎行为 ──────────────────────────────────────────────────
{
  const WA = scene({});
  const r = WA.disguiseWrite.setMask('阿岚', { face: '商队伙计', tell: '左手旧伤' });
  a(r.ok === true && r.outcome === 'mask-set' && r.rebroadcast === 'pending',
    'D1: 设面具成功 ⇒ outcome=mask-set + rebroadcast=pending（成功与「他人还没认出来」两件事同时交代）');
  a(WA.__seen.mask.length === 1 && WA.__seen.mask[0].person === '阿岚'
    && WA.__seen.mask[0].mask.face === '商队伙计',
    'D2: 参数原样透传给 owner（本模块不改写校验、不预裁字段）');
  a(WA.disguiseWrite.stat().setMasks === 1, 'D3: 成功数 +1（stat 记的是真的落地了几次）');
}
{
  const WA = scene({});
  const r = WA.disguiseWrite.setMask('阿岚', { face: '同一', tell: '同一' });
  a(r.ok === false && r.reason === 'identical', 'D4: owner 说「口径=露馅」⇒ 拒收原样透传（不改写成成功）');
  a(WA.disguiseWrite.stat().refused === 1 && WA.disguiseWrite.stat().lastReason === 'identical',
    'D5: 拒收计入 refused 并记下原因（不静默吞掉）');
  a(WA.disguiseWrite.stat().setMasks === 0, 'D6: 拒收不计成功数（分子分母分开）');
}
{
  const WA = scene({});
  const r = WA.disguiseWrite.dropMask('阿岚');
  a(r.ok === true && r.outcome === 'mask-dropped' && r.rebroadcast === 'pending',
    'D7: 卸面具成功 ⇒ outcome=mask-dropped + 同样交代 rebroadcast');
  const r2 = WA.disguiseWrite.dropMask('无面');
  a(r2.ok === false && r2.reason === 'missing', 'D8: 卸一张不存在的面具 ⇒ owner 的 missing 原样透传');
  a(WA.disguiseWrite.stat().dropMasks === 1 && WA.disguiseWrite.stat().refused === 1, 'D9: 成功与拒收各记一边');
}
{
  const WA = scene({});
  const r = WA.disguiseWrite.setAttire({ who: '阿岚', kind: 'dirty', cause: 'travel' });
  a(r.ok === true && r.outcome === 'attire-updated' && r.rebroadcast === 'pending',
    'D10: 换装成功 ⇒ outcome=attire-updated');
  a(WA.__seen.attire.length === 1 && WA.__seen.attire[0].kind === 'dirty',
    'D11: 整份 spec 原样交给 attireState.update（cause/kind/state 的校验留在 owner）');
  const r2 = WA.disguiseWrite.setAttire({ bad: true });
  a(r2.ok === false && r2.reason === 'bad-cause', 'D12: 换装被拒 ⇒ reason 原样透传');
  a(WA.disguiseWrite.stat().setAttires === 1 && WA.disguiseWrite.stat().refused === 1, 'D13: 换装成功/拒收各记一边');
}
{
  const WA = scene({});
  const r = WA.disguiseWrite.view('阿岚');
  a(r.ok === true && r.total === 2 && r.text === '假面口径「商队伙计」 · 短褐'
    && r.sources.join(',') === 'masks,attireState',
    'D14: 现状合读：面具与衣着两段都在 ⇒ 一句话说清 + 出处逐台点名');
  const e = WA.disguiseWrite.view('路人');
  a(e.total === 0 && e.text === '此人当前无面具、无衣着登记（可 setMask / setAttire 立起来）',
    'D15: 空态 ⇒ 如实说「没有」，并指出下一步能做什么（不留死胡同）');
}
{
  const WA = scene({ disabled: true });
  const s = WA.disguiseWrite.setMask('阿岚', { face: 'a', tell: 'b' });
  const d = WA.disguiseWrite.dropMask('阿岚');
  const t = WA.disguiseWrite.setAttire({ who: '阿岚' });
  const v = WA.disguiseWrite.view('阿岚');
  a(s.reason === 'disabled' && d.reason === 'disabled' && t.reason === 'disabled',
    'D16: 关着时三把钥匙**全部如实拒收** disabled（不是静默不生效）');
  a(v.enabled === false && v.text === '休眠', 'D17: 关着时 view 如实报休眠');
  a(WA.__seen.mask.length === 0 && WA.__seen.attire.length === 0,
    'D18: 关着时一次都没碰到 owner（拒收在入口就拦住，不是写进去再回滚）');
}
{
  const WA = scene({});
  WA.disguiseWrite.setMask('阿岚', { face: 'a', tell: 'b' });
  WA.disguiseWrite.dropMask('路人');
  WA.disguiseWrite.setAttire({ who: '阿岚' });
  const st = WA.disguiseWrite.stat();
  a(st.setMasks === 1 && st.dropMasks === 1 && st.setAttires === 1 && st.refused === 0,
    'D19: stat 三把钥匙分开计数');
  WA.disguiseWrite.reset();
  a(WA.disguiseWrite.stat().setMasks === 0 && WA.disguiseWrite.stat().lastReason === '', 'D20: reset 清零');
}
{
  const WA = scene({});
  const s = WA.disguiseWrite.setSettings({ enabled: false });
  a(s.ok === true && s.settings.enabled === false, 'D21: setSettings 写后回读一致才报成功');
  a(WA.disguiseWrite.setMask('阿岚', { face: 'a', tell: 'b' }).reason === 'disabled',
    'D22: 关掉后写口立刻断（不是只写不生效）');
  WA.disguiseWrite.setSettings({ enabled: true });
  a(WA.disguiseWrite.setMask('阿岚', { face: 'a', tell: 'b' }).ok === true, 'D23: 再开回来立刻恢复');
}
{
  const WA = scene({ readBackBroken: true });
  const s = WA.disguiseWrite.setSettings({ enabled: false });
  a(s.ok === false && String(s.hint).indexOf('write-verify') === 0, 'D24: 写后回读不一致 ⇒ write-verify 失败');
}

// ── E 边界 ──────────────────────────────────────────────────────
{
  const WA = scene({});
  const m = WA.disguiseWrite.setMask('', { face: 'a', tell: 'b' });
  const d = WA.disguiseWrite.dropMask('  ');
  a(m.reason === 'missing-fields' && d.reason === 'missing-fields',
    'E1: 缺人名 ⇒ 入口就拒 missing-fields（不拿空名去 owner 那里撞）');
  a(WA.disguiseWrite.stat().refused === 2, 'E2: 入口拒收也计入 refused');
}
{
  const WA = scene({ noMasks: true });
  const m = WA.disguiseWrite.setMask('阿岚', { face: 'a', tell: 'b' });
  const d = WA.disguiseWrite.dropMask('阿岚');
  a(m.reason === 'masks-unavailable' && d.reason === 'masks-unavailable',
    'E3: masks 不在场 ⇒ masks-unavailable（不假装换上了）');
}
{
  const WA = scene({ noAttire: true });
  const t = WA.disguiseWrite.setAttire({ who: '阿岚' });
  a(t.reason === 'attire-unavailable', 'E4: attireState 不在场 ⇒ attire-unavailable');
}
{
  const WA = scene({});
  const t = WA.disguiseWrite.setAttire(null);
  a(t.ok === true && WA.__seen.attire[0] && typeof WA.__seen.attire[0] === 'object',
    'E5: spec 传 null ⇒ 交一份空对象给 owner，不炸（让 owner 去报缺项）');
}
{
  const WA = scene({});
  const long = '这个名字很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长';
  WA.disguiseWrite.setMask(long, { face: 'a', tell: 'b' });
  a(WA.__seen.mask[0].person.length === 40, 'E6: 人名超长裁到 40 字再交 owner');
}
{
  const WA = scene({ noBus: true });
  const m = WA.disguiseWrite.setMask('阿岚', { face: 'a', tell: 'b' });
  const s = WA.disguiseWrite.setSettings({ enabled: false });
  a(m.ok === true && s.ok === false && String(s.hint).indexOf('settingsBus') >= 0,
    'E7: settingsBus 缺席时写口照常（默认开着）、设置写口如实失败');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
function safe(fn) { try { return fn(); } catch (e) { return false; } }
function outcomeMask(src) {
  return safe(function () {
    const WA = load(src, mkWA({}));
    return WA.disguiseWrite.setMask('阿岚', { face: 'a', tell: 'b' }).outcome === 'mask-set';
  });
}
{
  const s = cut(SRC, "{ outcome: 'mask-set', rebroadcast: 'pending' }", "{ outcome: 'ok' }", 'outcome');
  a(outcomeMask(s) === false, 'N1: outcome 抹平 ⇒「成功要说得清是哪一种成功」变红');
  a(outcomeMask(SRC) === true, 'N1b: 原版上同款判据为真');
}
function pendingAttire(src) {
  return safe(function () {
    const WA = load(src, mkWA({}));
    return WA.disguiseWrite.setAttire({ who: '阿岚' }).rebroadcast === 'pending';
  });
}
{
  const s = cut(SRC, "{ outcome: 'attire-updated', rebroadcast: 'pending' }", "{ outcome: 'attire-updated' }", 'pending');
  a(pendingAttire(s) === false, 'N2: 去掉 rebroadcast ⇒「没广播就写 pending」变红');
  a(pendingAttire(SRC) === true, 'N2b: 原版上同款判据为真');
}
function rejectPassThrough(src) {
  return safe(function () {
    const WA = load(src, mkWA({}));
    const r = WA.disguiseWrite.setAttire({ bad: true });
    return r.ok === false && r.reason === 'bad-cause';
  });
}
{
  const s = cut(SRC, "    stat.refused++; stat.lastReason = (r && r.reason) || 'attire-update-failed';\n    return r;",
    "    stat.refused++; stat.lastReason = (r && r.reason) || 'attire-update-failed';\n"
    + "    return Object.assign({}, r, { ok: true, outcome: 'attire-updated', rebroadcast: 'pending' });", 'reject');
  a(rejectPassThrough(s) === false, 'N3: 拒收当成功 ⇒「owner 拒收必须原样透传」变红');
  a(rejectPassThrough(SRC) === true, 'N3b: 原版上同款判据为真');
}
function disabledBlocked(src) {
  return safe(function () {
    const WA = mkWA({ disabled: true });
    const W2 = load(src, WA);
    const r = W2.disguiseWrite.setMask('阿岚', { face: 'a', tell: 'b' });
    return r.reason === 'disabled' && W2.__seen.mask.length === 0;
  });
}
{
  const s = cut(SRC, '  function guard() {', '  function guard() { return null;', 'guard');
  a(disabledBlocked(s) === false, 'N4: 关着不拦 ⇒「关着在入口就拒收」变红');
  a(disabledBlocked(SRC) === true, 'N4b: 原版上同款判据为真');
}
function emptyHonest(src) {
  return safe(function () {
    const WA = load(src, mkWA({}));
    return WA.disguiseWrite.view('路人').text === '此人当前无面具、无衣着登记（可 setMask / setAttire 立起来）';
  });
}
{
  const s = cut(SRC, "'此人当前无面具、无衣着登记（可 setMask / setAttire 立起来）'", "'一切正常'", 'empty');
  a(emptyHonest(s) === false, 'N5: 空态编一句「一切正常」⇒「空态要诚实且指出下一步」变红');
  a(emptyHonest(SRC) === true, 'N5b: 原版上同款判据为真');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);