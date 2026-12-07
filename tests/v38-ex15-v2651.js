#!/usr/bin/env node
// WorldAxis tests/v38-ex15-v2651.js (v2.651.0) — EXV38-15 调张弛写口专锁
//   咬四件事：① 写只有一条路（透传 story-tone.set，自己不碰 store）；
//   ② 自裁剪真在起作用（tragic 不在手感里，且不转发给 owner）；
//   ③ 拒收原样透传（owner 说不行就是不行）；④ current 不反推断（tragic ≠ 紧一紧）。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/pace-write.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
console.log('=== v38-ex15-v2651: EXV38-15 调张弛写口 ===');

// ── A 源码面 ──
a(SRC.indexOf('WA.paceWrite = {') >= 0, 'A1: 导出面 WA.paceWrite');
a(SRC.indexOf('WA.storyTone.set(') >= 0, 'A2: 写只有一条路：字面调 WA.storyTone.set');
// 本引擎头注释里既写了「写路径走 `store.transact`」（讲 owner 的实现），又写了「零 `store.transact`」
// （讲自己的纪律）。两种形态都在注释里，所以必须**剥注释后**才判「自己不碰 store」。
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
a(CODE.indexOf('store.transact') < 0 && CODE.indexOf('draft.') < 0, 'A3: 自己不碰 store（剥注释后零 transact / 零 draft.）');
a(SRC.indexOf("tone: 'warm'") >= 0 && SRC.indexOf("tone: 'conflict'") >= 0, 'A4: 缓/紧映射到 owner 的既有档（warm / conflict）');
a(SRC.indexOf("key: 'tragic'") < 0 && SRC.indexOf("tone: 'tragic', why") >= 0, 'A5: 档表里没有 tragic（只在 excluded 里以理由形态出现）');
a(SRC.indexOf('excluded') >= 0 && SRC.indexOf('悲剧是走向不是节奏') >= 0, 'A6: 把「为什么不给悲剧档」写成可读的理由（plan().excluded）');

// ── 夹具 ──
function load(o) {
  o = o || {};
  const seen = [];
  const WA = { registerModule: function () {}, __settingsRegs: [],
    clock: { now: function () { return 1000; } }, store: { get: function () { return {}; } } };
  if (!o.noOwner) {
    WA.storyTone = {
      TONES: ['natural', 'warm', 'conflict', 'tragic'],
      LABELS: { natural: '自然发展', warm: '温暖向好', conflict: '冲突增强', tragic: '悲剧倾向' },
      set: function (person, tone) {
        seen.push({ person: person, tone: tone });
        if (o.reject) return { ok: false, reason: o.reject };
        if (WA.storyTone.TONES.indexOf(tone) < 0) return { ok: false, reason: 'bad-value' };
        return { ok: true, person: person || '*', tone: tone, label: WA.storyTone.LABELS[tone] };
      },
      get: function (person) {
        const t = o.currentTone || 'natural';
        return { person: person || '*', tone: t, label: WA.storyTone.LABELS[t], explicit: !!o.currentTone, from: o.currentTone ? 'global' : 'default' };
      }
    };
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array,
    Math: Math, String: String, Number: Number, JSON: JSON, isFinite: isFinite, Date: Date, Error: Error };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: WA, P: WA.paceWrite, seen: seen };
}

// ── D 功能面 ──
{
  const h = load({});
  const r1 = h.P.setPace({ pace: 'loosen', who: '阿甲', why: '这一段想松一口' });
  a(r1 && r1.ok === true && r1.tone === 'warm', 'D1: 缓一缓 → owner 收到 warm');
  a(h.seen.length === 1 && h.seen[0].tone === 'warm' && h.seen[0].person === '阿甲', 'D2: 真转发给 owner（人 + 档都对）');
  const r2 = h.P.setPace({ pace: 'tighten' });
  a(r2.ok === true && h.seen[1].tone === 'conflict', 'D3: 紧一紧 → owner 收到 conflict');
  const r3 = h.P.setPace({ pace: 'steady' });
  a(r3.ok === true && h.seen[2].tone === 'natural', 'D4: 稳着来 → owner 收到 natural');
  a(r1.text.indexOf('缓一缓') >= 0 && r1.text.indexOf('story-tone') >= 0, 'D5: 回话里说清「拨到哪、落到哪」');
  a(r1.back && r1.back.why === '这一段想松一口', 'D6: 为什么一并留在台账里（back.why）');
}
{
  // tragic 必须被自裁剪挡在门外，且**不转发给 owner**
  const h = load({});
  const r = h.P.setPace({ pace: 'tragic' });
  a(r.ok === false && r.reason === 'bad-value', 'D7: tragic 不属手感三档（bad-value）');
  a(h.seen.length === 0, 'D8: 被挡下时**一次都没转发给 owner**（不先用后拒）');
  a(r.known.join(',') === 'loosen,steady,tighten', 'D9: 拒收时把可选三档报出来（不静默说不行）');
  a(r.hint.indexOf('走向') >= 0, 'D10: 拒收文案说明「悲剧是走向不是节奏」');
}
{
  // owner 缺席
  const h = load({ noOwner: true });
  const r = h.P.setPace({ pace: 'loosen' });
  a(r.ok === false && r.reason === 'owner-absent', 'D11: owner 没装载 ⇒ owner-absent（不自己写 store 冒充成功）');
}
{
  // owner 拒收：原样透传
  const h = load({ reject: 'store-unavailable' });
  const r = h.P.setPace({ pace: 'tighten' });
  a(r.ok === false && r.reason === 'owner-rejected' && r.detail === 'store-unavailable', 'D12: owner 拒收 ⇒ owner-rejected 且 detail 原样');
  a(h.P.history(5).count === 0, 'D13: 没落成的不进台账（台账不谎报成功）');
}
{
  // current：读到 tragic 不反读成「紧一紧」
  const h = load({ currentTone: 'tragic' });
  const c = h.P.current();
  a(c.ok === true && c.tone === 'tragic' && c.pace === null, 'D14: tragic ⇒ pace=null（不反推断）');
  a(c.note.indexOf('不反读') >= 0, 'D15: 文案明写「不反读成缓/紧」');
  const h2 = load({ currentTone: 'conflict' });
  a(h2.P.current().pace === 'tighten', 'D16: conflict 才反读成紧一紧');
  const h3 = load({});
  const c3 = h3.P.current();
  a(c3.pace === 'steady' && c3.explicit === false, 'D17: 默认值 natural ⇒ 稳着来，但 explicit=false（默认 ≠ 你设的）');
}
{
  // 台账：过多、有界
  const h = load({});
  for (let i = 0; i < 40; i++) h.P.setPace({ pace: (i % 2 ? 'loosen' : 'tighten') });
  const hi = h.P.history(1000);
  a(hi.count <= 32, 'D18: 台账有界（40 次只留 ≤ 32）');
  a(h.P.history(3).rows.length === 3, 'D19: history(n) 按条数取');
  a(h.P.stat().sets === 40, 'D20: stat().sets 记 40 次（台账截断不影响计数）');
}
{
  // plan 与开关
  const h = load({});
  const p = h.P.plan();
  a(p.rows.length === 3 && p.excluded.length === 1 && p.excluded[0].tone === 'tragic', 'D21: plan() 三档 + 一条排除理由');
  h.P.setSettings({ enabled: false });
  const r = h.P.setPace({ pace: 'tighten' });
  a(r.ok === false && r.reason === 'disabled', 'D22: 关着时拒收');
  a(h.seen.length === 0, 'D23: 关着时一次都没转发');
}

// ── N 负控制 ──
{
  // 换 owner：把 set 换成「照单全收但记下来」—— 证明映射是活的、不是写死常量
  const h = load({});
  h.WA.storyTone.set = function (person, tone) { h.seen.push({ person: person, tone: tone }); return { ok: true, person: person || '*', tone: tone, label: 'X' }; };
  const r = h.P.setPace({ pace: 'loosen' });
  a(r.ok === true && h.seen[0].tone === 'warm', 'N1: 负控制 —— owner 换实现后仍然收到 warm（映射由本台给出）');
  h.WA.storyTone.set = function () { return { ok: false, reason: 'disabled' }; };
  const r2 = h.P.setPace({ pace: 'loosen' });
  a(r2.ok === false && r2.reason === 'owner-rejected', 'N2: 负控制 —— owner 改口拒收 ⇒ 本台立刻跟着拒收（不缓存上次成功）');
}
{
  // 负控制：把 current 的 get 拿掉 ⇒ 必须报 owner-absent/owner-threw，而不是回一个默认档
  const h = load({});
  delete h.WA.storyTone.get;
  const c = h.P.current();
  a(c.ok === false && c.reason === 'owner-absent', 'N3: 负控制 —— owner 读口没了 ⇒ owner-absent（不补默认档）');
  const r = h.P.setPace({ pace: 'steady' });
  a(r.ok === false && r.reason === 'owner-absent', 'N4: 负控制 —— 读口没了也不许写（set 与 get 必须同时在）');
}
{
  // 负控制：大小写与空白归一（page 上点按钮传的是小写键，但外部调用可能带空格）
  const h = load({});
  const r = h.P.setPace({ pace: '  LOOSEN  ' });
  a(r.ok === true && r.pace === 'loosen', 'N5: 负控制 —— 大小写/空白归一后再判（不是靠按钮保证）');
}

console.log('V38-EX15: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);