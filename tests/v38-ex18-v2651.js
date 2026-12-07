#!/usr/bin/env node
// WorldAxis tests/v38-ex18-v2651.js (v2.651.0) — EXV38-18 分支对照搬运写口专锁
//   咬四件事：① 预演零写（不调 owner、不碰 store）；② 握手是真拦（不带 confirm 不落笔）；
//   ③ 落笔只走 owner（不新建第二套植入逻辑），回执带容器路径；
//   ④ 回退是精确摘回（只摘自己的、只减自己加的），且三道守卫各自真拒。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/transplant-write.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
console.log('=== v38-ex18-v2651: EXV38-18 分支对照搬运写口 ===');

// ── A 源码面 ──
a(SRC.indexOf('WA.transplantWrite = {') >= 0, 'A1: 导出面 WA.transplantWrite');
a(SRC.indexOf('BT.transplantFact({') >= 0, 'A2: 落笔走 owner 自己的 transplantFact（不新建第二套植入逻辑）');
{
  // 预演段里不许出现 owner 调用、不许碰 store —— 用函数体切片自证，不靠读代码的人眼。
  const seg = CODE.slice(CODE.indexOf('function draft('), CODE.indexOf('function owner('));
  a(seg.length > 200, 'A3a: 能切出 draft 的函数体（判据不在空串上恒真）');
  a(seg.indexOf('transplantFact') < 0, 'A3b: draft 段不调 owner（预演不落笔）');
  a(seg.indexOf('store') < 0, 'A3c: draft 段不碰 store（预演零写）');
}
a(SRC.indexOf("undoBy: 'container'") >= 0 && SRC.indexOf("'store.actors['") >= 0, 'A4: 回执带 undoBy=container 与容器路径（不冒充「owner 支持撤回」）');
{
  // 拒收码只许四个（都有见证）：多一个都会在 reject-code-gate 上变红，故在这里先咬住。
  const codes = {};
  const re = /reason:\s*'([a-zA-Z][a-zA-Z0-9_-]*)'/g;
  let m;
  while ((m = re.exec(CODE)) !== null) codes[m[1]] = (codes[m[1]] || 0) + 1;
  const keys = Object.keys(codes).sort();
  a(keys.join(',') === 'bad-value,disabled,owner-absent,owner-rejected', 'A5: 拒收码只有四个（disabled / bad-value / owner-absent / owner-rejected），实为 ' + keys.join(','));
}
{
  // 回退是唯一自身写口：判据不是「全文出现几次」，而是「undo 之前一次都没有、undo 里只有它」。
  const pre = CODE.slice(0, CODE.indexOf('function undo('));
  const undoBody = CODE.slice(CODE.indexOf('function undo('), CODE.indexOf('function history('));
  a(pre.length > 500 && pre.indexOf('store.transact') < 0, 'A6a: undo 之前零 store.transact（预演与落笔都不自己碰容器）');
  a((undoBody.split('store.transact').length - 1) === 3, 'A6b: undo 段三处且都在回退里（守卫判可用 / 真调用 / 给人看的提示文案各一）');
}
a(CODE.indexOf('localStorage') < 0, 'A7: 零落盘（剥注释后无 localStorage）');
a(SRC.indexOf('needsConfirm: true') >= 0, 'A8: 握手用 needsConfirm 字段表达（不编一个拒收码）');

// ── 夹具 ──
function mkWA(o) {
  o = o || {};
  const ctl = { t: 1000, transact: 0, transplant: 0, lastSpec: null };
  const state = { actors: {} };
  const WA = { registerModule: function () {}, __settingsRegs: [],
    clock: { now: function () { return ctl.t; } },
    store: { get: function () { return state; }, transact: function (fn) { ctl.transact++; return fn(state); } } };
  if (!o.noOwner) {
    WA.branchTransplant = { transplantFact: function (spec) {
      ctl.transplant++; ctl.lastSpec = spec;
      if (o.ownerRejects) return { ok: false, reason: 'missing-actor' };
      // 照 branch-transplant.js 的真实形状回：写进植入池、dissonance +5。
      const d = state;
      d.actors = d.actors || {};
      d.actors[spec.actorId] = d.actors[spec.actorId] || { id: spec.actorId };
      const a1 = d.actors[spec.actorId];
      a1.implantedMemories = Array.isArray(a1.implantedMemories) ? a1.implantedMemories : [];
      const mem = { id: 'dejavu_' + spec.at + '_ab12', kind: 'deja_vu', clarity: (o.clarity === undefined ? 30 : o.clarity), at: spec.at };
      a1.implantedMemories.push(mem);
      a1.cognitiveDissonance = (Number(a1.cognitiveDissonance) || 0) + 5;
      return { ok: true, reason: 'memory-transplanted', actorId: spec.actorId, memory: mem, cognitiveDissonance: a1.cognitiveDissonance };
    } };
  }
  return { WA: WA, ctl: ctl, state: state };
}
function load(o) {
  const f = mkWA(o);
  const ctx = { window: { WorldAxis: f.WA }, console: { log: function () {} }, Object: Object, Array: Array,
    Math: Math, String: String, Number: Number, JSON: JSON, isFinite: isFinite, Date: Date, Error: Error };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: f.WA, T: f.WA.transplantWrite, ctl: f.ctl, state: f.state };
}
const SPEC = { actorId: 'a1', sourceBranch: 'src-7', factText: '他在另一条线活着', divergenceDepth: 4 };

// ── D 功能面 ──
{
  const h = load({});
  const d = h.T.draft(SPEC);
  a(d.ok === true && d.wrote === false, 'D1: 预演成功且明写 wrote=false');
  a(d.plan.clarity === 25, 'D2: 清晰度用 owner 同一公式复算（depth 4 ⇒ 25）');
  a(d.plan.cost.dissonance === 5, 'D3: 代价写明 dissonance +5');
  a(h.ctl.transplant === 0 && h.ctl.transact === 0, 'D4: 预演全程零写（owner 未被调、store 未被碰）');
  a(d.text.indexOf('若现在搬') >= 0, 'D5: 预演文案是「若现在搬」（不冒充已搬）');
}
{
  const h = load({});
  const d = h.T.draft({ actorId: 'a1', sourceBranch: 'src-7' });
  a(d.ok === false && d.gaps.join(',') === 'fact', 'D6: 缺事实 ⇒ gaps 点名 fact（不替调用方补）');
}
{
  const h = load({});
  const r = h.T.commit(SPEC);
  a(r.ok === false && r.needsConfirm === true && r.wrote === false, 'D7: 不带 confirm ⇒ 只回代价、不落笔');
  a(h.ctl.transplant === 0, 'D8: 握手未点头时 owner 一次都没被调（真拦，不是「先写再问」）');
}
{
  const h = load({});
  const r = h.T.commit(Object.assign({}, SPEC, { confirm: true }));
  a(r.ok === true && r.wrote === true && r.mode === 'transplant', 'D9: 点头后真搬');
  a(h.ctl.transplant === 1 && h.ctl.lastSpec.factText === SPEC.factText, 'D10: owner 恰好被调一次，入参是原话');
  a(h.ctl.lastSpec.divergenceDepth === 4, 'D11: 分歧深度原样传给 owner（不自己改写）');
  a(r.receipt.memoryId === 'dejavu_1000_ab12' && r.receipt.undoBy === 'container', 'D12: 回执带 owner 的记忆 id 与容器口径');
  a(r.receipt.dissonanceAfter === 5, 'D13: 回执记 owner 回来的 dissonance（不自己算）');
  a(r.drift === 5, 'D14: 预演 25 vs 实写 30 ⇒ drift 如实记 +5（不静默拿预演冒充结果）');
  const hs = h.T.history();
  a(hs.count === 1 && hs.rows[0].undone === false, 'D15: 回执账记了一条、未撤');
  const u = h.T.undo(r.receipt.id);
  a(u.ok === true && u.undone === true, 'D16: 按回执能撤回');
  a(h.state.actors.a1.implantedMemories.length === 0, 'D17: 记忆条目被精确摘掉（池里零条）');
  a(h.state.actors.a1.cognitiveDissonance === 0, 'D18: dissonance 减回 5（floor 0，不减成负数）');
  a(h.T.history().rows[0].undone === true, 'D19: 回执账标已撤（不重复给同一张回执记账）');
}
{
  const h = load({});
  const r = h.T.commit(Object.assign({}, SPEC, { confirm: true, dryRun: true }));
  a(r.ok === true && r.wrote === false && r.mode === 'contrast', 'D20: dryRun 只出对照、恒不写');
  a(h.ctl.transplant === 0, 'D21: dryRun 时 owner 一次没被调');
}

// ── N 负控制 ──
{
  const h = load({ noOwner: true });
  const r = h.T.commit(Object.assign({}, SPEC, { confirm: true }));
  a(r.ok === false && r.reason === 'owner-absent', 'N1: 负控制 —— owner 缺席 ⇒ owner-absent（不自己造一套植入）');
}
{
  const h = load({ ownerRejects: true });
  const r = h.T.commit(Object.assign({}, SPEC, { confirm: true }));
  a(r.ok === false && r.reason === 'owner-rejected', 'N2: 负控制 —— owner 拒 ⇒ owner-rejected');
  a(r.ownerReason === 'missing-actor', 'N3: 负控制 —— owner 的原话被透传（不改它的判据也不吞它的理由）');
  a(h.T.history().count === 0, 'N4: 负控制 —— 拒收不记回执（没搬成就不该有回执）');
}
{
  const h = load({});
  const r = h.T.undo('tw_不存在_xx');
  a(r.ok === false && r.reason === 'bad-value', 'N5: 负控制 —— 不认识的回执 id ⇒ bad-value（不碰别人的植入）');
  a(h.ctl.transact === 0, 'N6: 负控制 —— 回执无效时连容器都没碰');
}
{
  const h = load({});
  const c = h.T.commit(Object.assign({}, SPEC, { confirm: true }));
  h.T.undo(c.receipt.id);
  const again = h.T.undo(c.receipt.id);
  a(again.ok === false && again.reason === 'bad-value', 'N7: 负控制 —— 同一条回执撤两次 ⇒ 拒（不重复减 dissonance）');
}
{
  const h = load({});
  h.T.setSettings({ undoWindowMin: 1 });
  const c = h.T.commit(Object.assign({}, SPEC, { confirm: true }));
  h.ctl.t += 5 * 60 * 1000;  // 5 分钟后
  const u = h.T.undo(c.receipt.id);
  a(u.ok === false && u.reason === 'bad-value' && u.detail.indexOf('超回退窗口') >= 0, 'N8: 负控制 —— 超窗口 ⇒ 拒（记忆可能已被剧情消费，不悄悄抽走）');
  a(h.state.actors.a1.implantedMemories.length === 1, 'N9: 负控制 —— 拒撤时那一格记忆没被动过');
}
{
  const h = load({});
  const c = h.T.commit(Object.assign({}, SPEC, { confirm: true }));
  h.state.actors.a1.implantedMemories.length = 0;   // 模拟 owner 上限挤出
  const u = h.T.undo(c.receipt.id);
  a(u.ok === false && u.reason === 'bad-value' && u.detail.indexOf('已不在池里') >= 0, 'N10: 负控制 —— 记忆已被挤出 ⇒ 如实失败（不返回 ok 却什么也没撤）');
}
{
  const h = load({});
  h.T.setSettings({ enabled: false });
  const d = h.T.draft(SPEC);
  a(d.ok === false && d.reason === 'disabled', 'N11: 负控制 —— 关着时 draft 拒收（reason=disabled）');
}

console.log('V38-EX18: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);