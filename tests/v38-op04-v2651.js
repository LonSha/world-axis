#!/usr/bin/env node
// WorldAxis tests/v38-op04-v2651.js (v2.651.0) — OPV38-04 认知地图（看得见）专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   EXV38-04 让 `knowledgeMap.view/sheet` 能出「人 × 事实」表，但那只是**读口存在**。
//   玩家要的是「在记忆页上，不点进任何子页就看见谁知道了什么」——
//   这一页此前明确写着「契约共知这一版不显示」（因为没有列出全部的导出）。
//   本锁咬的两种假绿：
//     ① 页面只印一句总账（「知道的人 4 位」），逐格打不开；
//     ② 把「老化档缺席」印成「很旧」—— 未分档与陈年不是一回事。
//
// ── 判据 ───────────────────────────────────────────────────────
//   A 接线：字面读点 `WA.knowledgeMap.sheet(` 在页面里、块被 page() 挂上、页面零写。
//   D 行为（真装载页面模块 + 桩）：逐人一行、每格带来路/轮次/档、每人上限后如实说「还有 N 件」、
//     「你」被标出来、老化档缺席时明写未装载、三种空态各自可辨。
//   N 负控制：只留总账不列人 / 缺席档不说明 / 空态不点名（各恰中 1 次）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const REL = 'ui/pages/player-know-page.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
console.log('=== v38-op04-v2651: OPV38-04 认知地图（看得见） ===');

a(SRC.indexOf('WA.knowledgeMap.sheet(') >= 0, 'A1: 页面里有字面读点 WA.knowledgeMap.sheet(（账本认得出这是消费点）');
a(SRC.indexOf('knowledgeBlock({ esc: esc, sec: sec, empty: empty })') >= 0, 'A2: 块真被 page() 挂上（定义了不挂 = 玩家看不到）');
a(SRC.indexOf('WA.store.transact') < 0, 'A3: 这一页零世界写（只读页，写归行动桌）');
a(SRC.indexOf('data-wj') < 0, 'A4: 这一节零控件（看表不改表）');

function mkWA(o) {
  o = o || {};
  const WA = { registerModule: function () {}, compat: { context: function () { return { name1: '我' }; } } };
  if (!o.noEngine) {
    WA.knowledgeMap = o.engine || {
      sheet: function () {
        return {
          ok: true, enabled: true, total: 3, truncated: false,
          levelOwner: 'engines/fact-age.js',
          counts: { people: 2, facts: 2, rows: 3 },
          people: [
            { who: '老王', more: 0, rows: [
              { who: '老王', fact: '桥塌了', via: '李四', evidences: ['hearsay'], age: 3, level: 'fresh' }] },
            { who: '我', more: 2, rows: [
              { who: '我', fact: '粮价涨了', via: '老王', evidences: ['meta'], age: null, level: 'unclassified' }] }
          ]
        };
      }
    };
  }
  return WA;
}
function render(o) {
  const WA = mkWA(o);
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Date: Date, String: String, Number: Number, isFinite: isFinite, Object: Object, Array: Array, Math: Math };
  vm.createContext(ctx);
  vm.runInContext(o && o.src ? o.src : SRC, ctx, { filename: REL });
  const P = WA.playerKnowPage;
  if (!P || typeof P.page !== 'function') return { html: '', threw: 'no-page' };
  const esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '"'); };
  const sec = function (t, b) { return '<div class="wj-sec">' + esc(t) + '</div>' + (b || ''); };
  const empty = function (t) { return '<div class="wj-empty">' + esc(t) + '</div>'; };
  try {
    return { html: String(P.page({}, { esc: esc, sec: sec, empty: empty }) || '') };
  } catch (e) { return { html: '', threw: String(e && e.message || e) }; }
}
function block(src) {
  const r = render({ src: src });
  if (r.threw) return '';
  const i = r.html.indexOf('谁知道什么');
  return i < 0 ? '' : r.html.slice(i);
}

// ── D 行为 ──────────────────────────────────────────────────────
{
  const r = render({});
  a(!r.threw && r.html.length > 0, 'D1: 这一页真渲染出来（不是抛错、不是空串）');
  const b = block();
  a(b.indexOf('谁知道什么（2 人 / 2 件事）') >= 0, 'D2: 标题就带两个维度的读数（人 / 事）—— 不是一个糊在一起的总数');
  a(b.indexOf('老王') >= 0 && b.indexOf('我') >= 0, 'D3: 逐人一行（不是只有第一个，也不是只有总账）');
  a(b.indexOf('桥塌了') >= 0 && b.indexOf('粮价涨了') >= 0, 'D4: 逐格列出「哪件事」');
  a(b.indexOf('听来的') >= 0 && b.indexOf('我以为了解') >= 0, 'D5: 每格标来路（听来的 / 我以为了解）—— 两种不许混成一句');
  a(b.indexOf('3 轮前') >= 0, 'D6: 带「几轮前」');
  a(b.indexOf('轮次不明') >= 0, 'D7: 没有轮次的格子写「轮次不明」，不编 0 轮');
  a(b.indexOf('还有 2 件没列') >= 0, 'D8: 每人上限之后的剩余如实说（不静默丢弃）');
  a(b.indexOf('你') >= 0 && b.indexOf('wj-tag') >= 0, 'D9: 「你」被标出来（不把别人的知情写成我的）');
  a(b.indexOf('老化档未装载') >= 0 && b.indexOf('未分档') >= 0, 'D10: 老化档缺席时明写「未装载 / 未分档，不是『很旧』」');
}
{
  const r = render({ engine: { sheet: function () { return { ok: true, enabled: true, total: 0, counts: { people: 0, facts: 0 }, people: [], text: '谁也知道什么，现在还是一片空白' }; } } });
  a(r.html.indexOf('还没有「谁知道什么」可摊') >= 0 || r.html.indexOf('一片空白') >= 0, 'D11: 空表 ⇒ 说清「先有人听说才有这张表」');
}
{
  const r = render({ engine: { sheet: function () { return { ok: true, enabled: true, total: 0, counts: { people: 0, facts: 0 }, people: [], text: '认知地图读口缺席：shared-awareness 不在场 —— 这是接线缺口，不是「谁都不知道」' }; } } });
  a(r.html.indexOf('还没有「谁知道什么」可摊') >= 0 && r.html.indexOf('先有人听说') >= 0
    && r.html.indexOf('接线缺口') < 0, 'D12: total=0 按 sheet 的空表契约显示引导，不依赖契约外的内部诊断文本');
}
{
  const r = render({ noEngine: true });
  a(r.html.indexOf('engines/knowledge-map.js') >= 0 && r.html.indexOf('这项功能暂不可用') >= 0, 'D13: 引擎缺席 ⇒ 点名文件并说接线缺口');
}
{
  const r = render({ engine: { sheet: function () { return { ok: true, enabled: false, reason: 'disabled', people: [] }; } } });
  a(r.html.indexOf('在设置里被关掉了') >= 0 && r.html.indexOf('关掉不等于') >= 0, 'D14: 关掉 ⇒ 如实说「关掉不等于谁都不知道」');
}
{
  const r = render({ engine: { sheet: function () { throw new Error('boom'); } } });
  a(!r.threw && r.html.length > 0 && r.html.indexOf('没有返回值') >= 0, 'D15: 读口抛错 ⇒ 只坏这一节，整页照常（不整页塌）');
}
{
  const r = render({ engine: { sheet: function () { return { ok: true, enabled: true, total: 9, truncated: true, counts: { people: 5, facts: 4 }, people: [{ who: '甲', more: 0, rows: [{ fact: 'x', via: 'y', evidences: ['meta'], age: 1, level: 'fresh' }] }] }; } } });
  a(r.html.indexOf('被上限截过') >= 0 && r.html.indexOf('9 格') >= 0, 'D16: 表格被截断时把总格数说出来（截断 ≠ 就这么多）');
}

// ── N 负控制 ────────────────────────────────────────────────────
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
function perPerson(src) {
  const b = block(src);
  return b.indexOf('桥塌了') >= 0 && b.indexOf('粮价涨了') >= 0;
}
{
  const s = cut(SRC, 'mineFirst.slice(0, 8).forEach(function (p) {', 'mineFirst.slice(0, 0).forEach(function (p) {', 'per-person');
  a(perPerson(s) === false, 'N1: 一个人都不列（只剩总账）⇒「逐格列出哪件事」变红');
  a(perPerson(SRC) === true, 'N1b: 原版上同款判据为真');
}
function levelNote(src) {
  const b = block(src);
  return b.indexOf('老化档未装载') >= 0;
}
{
  const s = cut(SRC, "hint += '；老化档未装载（' + esc(String(v.levelOwner)) + ' 在惰性档）—— 所以上面每格的「档」是未分档，不是「很旧」';",
    'hint += \'\';', 'level-note');
  a(levelNote(s) === false, 'N2: 不说明老化档缺席 ⇒ 玩家会把 unclassified 读成「很旧」→ 判据变红');
  a(levelNote(SRC) === true, 'N2b: 原版上同款判据为真');
}
function namesFile(src) {
  const r = render({ src: src, noEngine: true });
  return r.html.indexOf('engines/knowledge-map.js') >= 0;
}
{
  const s = cut(SRC, "const a = absenceOf('knowledgeMap', 'engines/knowledge-map.js', ['sheet']);",
    "const a = absenceOf('knowledgeMap', 'episode', ['sheet']);", 'file-name');
  a(namesFile(s) === false, 'N3: 缺席不点名引擎文件 ⇒ 玩家不知道该修哪个 → 判据变红');
  a(namesFile(SRC) === true, 'N3b: 原版上同款判据为真');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);