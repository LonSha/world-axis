#!/usr/bin/env node
// WorldAxis tests/v37-op15-v2648.js (v2.648.0) — OPV37-15 世界页「这几天同时发生了什么」专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   并行事件记得住，裁决也能给出全序，但**世界页上没有这一块**。四种假绿都能骗过读源码：
//     ① **顺序是插入序**：块自己按 store 里的顺序列出来，看上去「排好了」，与裁决无关；
//     ② **被打断项看不见**：全序有了，被挤到后面的那几件在画面上与「正常」同形；
//     ③ **未裁决冒充已裁决**：`event-collision` 没装载时照样排，页面不说明；
//     ④ **引擎缺席画成空**：并行事件没装载就返回空列表 —— 与「这几天只有一条线」同形。
//   本锁对四面各咬一条，并用**真 parallel-events + 真 event-collision**（含真 floor-order /
//   真 temporal-lock / 真 interrupt-cost）渲染真块。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：两个读口 / 零写 / 缺席点名文件 / 五处接线。
//   D 块行为：全序（不是插入序）、被打断可见、第一名无标记、地点、裁决理由。
//   E 边界：并行引擎缺席、裁决引擎缺席（明说未裁决且按时间排）、真没事件。
//   N 负控制：不排序 / 不标打断 / 未裁决也说已裁决 / 缺席返空串。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const BLK_P = path.join(BASE, 'ui/pages/world-collision-block.js');
const BLK = fs.readFileSync(BLK_P, 'utf8');
const PAR = fs.readFileSync(path.join(BASE, 'engines/parallel-events.js'), 'utf8');
const COLL = fs.readFileSync(path.join(BASE, 'engines/event-collision.js'), 'utf8');
const FLOOR = fs.readFileSync(path.join(BASE, 'engines/floor-order.js'), 'utf8');
const TEMP = fs.readFileSync(path.join(BASE, 'engines/temporal-lock.js'), 'utf8');
const INTER = fs.readFileSync(path.join(BASE, 'engines/interrupt-cost.js'), 'utf8');
const PANEL = fs.readFileSync(path.join(BASE, 'ui/panel.js'), 'utf8');
const INDEX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
console.log('=== v37-op15-v2648: OPV37-15 世界页「这几天同时发生了什么」 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(BLK.indexOf('WA.parallelEvents.active()') >= 0, 'A1: 事件清单读 parallelEvents.active（不自己扫 store）');
a(BLK.indexOf('WA.eventCollision.order(') >= 0, 'A2: 顺序读 eventCollision.order 的裁决（不按 startedAt 冒充）');
a(BLK.indexOf("reason: 'collision-absent'") >= 0 && BLK.indexOf('未裁决') >= 0,
  'A3: 裁决引擎缺席时如实标「未裁决」，并按开始时间排');
a(BLK.indexOf('store.transact') < 0 && BLK.indexOf('localStorage') < 0 && BLK.indexOf('trace: true') < 0,
  'A4: 本块零 store 写（order 不传 trace ⇒ 渲染不留痕）');
a(BLK.indexOf('engines/parallel-events.js') >= 0 && BLK.indexOf('engines/event-collision.js') >= 0,
  'A5: 缺席分支各自点名文件');
a(BLK.indexOf("registerModule('ui/pages/world-collision-block.js'") >= 0, 'A6: 模块登记');
a(PANEL.indexOf('worldCollisionBlockHtml()') >= 0 && PANEL.indexOf('function worldCollisionBlockHtml(') >= 0
  && PANEL.indexOf('WA.panelWorldCollisionBlock.render()') >= 0,
  'A7: 世界页真的把它插进 renderWorld 的模板（不是只定义不接线）');
a(INDEX.indexOf("'ui/pages/world-collision-block.js'") >= 0, 'A8: index.js 的 LOAD_ORDER 里有它');

// ── 夹具（五个真引擎）───────────────────────────────────────────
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
function mkWA(o) {
  return {
    store: mkStore(o.mem || { people: {} }),
    clock: { now: function () { return 700; }, wallNow: function () { return 1700000000000; } },
    inputGuard: {
      text: function (v, m) { return String(v == null ? '' : v).slice(0, m || 60); },
      list: function (arr, m) { return Array.isArray(arr) ? arr.slice(0, m || 8) : []; }
    },
    settingsBus: (function () {
      const saved = {};
      return {
        read: function (reg) { const k = reg && reg.key; return (k && saved[k]) ? JSON.parse(JSON.stringify(saved[k])) : {}; },
        normalize: function (reg, def) { return def; },
        saveOrThrow: function (reg, v) { saved[reg.key] = JSON.parse(JSON.stringify(v)); return { ok: true, value: v }; }
      };
    })()
  };
}
function load(src, WA, name) { vm.runInNewContext(src, { window: { WorldAxis: WA } }, { filename: name }); return WA; }
function scene(opt) {
  const o = opt || {};
  const WA = mkWA({ mem: { people: { 甲: { status: 3 }, 乙: { status: 0 }, 丙: { status: 1 } } } });
  if (o.noParallel !== true) {
    load(TEMP, WA, 'temporal-lock.js');
    load(FLOOR, WA, 'floor-order.js');
    load(INTER, WA, 'interrupt-cost.js');
    load(PAR, WA, 'parallel-events.js');
  }
  if (o.noCollision !== true && o.noParallel !== true) load(COLL, WA, 'event-collision.js');
  load(o.src || BLK, WA, 'world-collision-block.js');
  if (o.noParallel !== true) {
    // 插入序与裁决序**刻意相反**：先加低分的乙（690），再加高分的甲（700），最后丙。
    WA.parallelEvents.add('灯会', '城南', ['乙'], { startedAt: 690 });
    WA.parallelEvents.add('庙会', '城北', ['甲'], {});
    WA.parallelEvents.add('渡口风波', '渡口', ['丙'], {});
  }
  return WA;
}

// ── 判据函数（负控制共用同一份）─────────────────────────────────
// D1：全序必须来自裁决（插入序是 乙→甲→丙，裁决序是 甲→丙→乙）
function orderOk(src) {
  const WA = scene({ src: src });
  const h = WA.panelWorldCollisionBlock.render();
  const first = h.indexOf('data-id="pev_700_1"');   // 甲（status 3）
  const second = h.indexOf('data-id="pev_700_2"');  // 丙（status 1）
  const third = h.indexOf('data-id="pev_700_0"');   // 乙（status 0）
  return first >= 0 && first < second && second < third;
}
// D2：被打断项可见（两件被挤到后面 ⇒ 两个标记）
function cutVisible(src) {
  const WA = scene({ src: src });
  const h = WA.panelWorldCollisionBlock.render();
  const c = (h.match(/class="wa-wc-cut"/g) || []).length;
  return c === 2 && (h.match(/data-cut="1"/g) || []).length === 2;
}
// E2：裁决引擎缺席 ⇒ 明说未裁决，且顺序回到开始时间（乙 690 在前）
function unrankedSaid(src) {
  const WA = scene({ noCollision: true, src: src });
  const h = WA.panelWorldCollisionBlock.render();
  const early = h.indexOf('data-id="pev_700_0"');   // 乙，startedAt 690
  const late = h.indexOf('data-id="pev_700_1"');    // 甲，startedAt 700
  return h.indexOf('wa-wc-unranked') >= 0 && early >= 0 && early < late;
}
// E1：并行事件引擎缺席 ⇒ 报缺口且点名文件
function absentReports(src) {
  const WA = scene({ noParallel: true, src: src });
  const h = WA.panelWorldCollisionBlock.render();
  return h.indexOf('wa-wc-parallel-absent') >= 0 && h.indexOf('engines/parallel-events.js') >= 0;
}

// ── D 块行为（真引擎）───────────────────────────────────────────
console.log('D 块行为（真 parallel-events + 真 event-collision）');
a(orderOk() === true, 'D1: 全序来自裁决 —— 甲(9) → 丙(3) → 乙(0)，不是插入序（乙→甲→丙）');
a(cutVisible() === true, 'D2: 被打断项可见 —— 被挤到后面的两件各带一个「被打断」标记');
{
  const WA = scene();
  const h = WA.panelWorldCollisionBlock.render();
  const firstLi = (h.match(/<li class="wa-wc-row"[^>]*>/) || [''])[0];
  a(firstLi.indexOf('data-cut') < 0, 'D3: 第一名没有「被打断」标记（不许人人都被打断）');
}
{
  const WA = scene();
  const h = WA.panelWorldCollisionBlock.render();
  a(h.indexOf('@城北') >= 0 && h.indexOf('@渡口') >= 0 && h.indexOf('@城南') >= 0,
    'D4: 每件带地点（@城北 / @渡口 / @城南）');
}
{
  const WA = scene();
  const h = WA.panelWorldCollisionBlock.render();
  a((h.match(/class="wa-wc-why"/g) || []).length === 3 && h.indexOf('在场者最高分') >= 0,
    'D5: 每行带裁决理由（取自 order 的 why，不是页面自编）');
}
{
  const WA = scene();
  const snap = WA.panelWorldCollisionBlock.snapshot();
  a(snap.ok === true && snap.ranked === true && snap.count === 3 && snap.cut === 2,
    'D6: snapshot 报真数（ranked / count 3 / 被打断 2）');
}
{
  const WA = scene();
  const h = WA.panelWorldCollisionBlock.render();
  a(h.indexOf('被打断 2 件') >= 0, 'D7: 块底给一句汇总（被打断 N 件），不只靠行内标记');
}

// ── E 边界 ──────────────────────────────────────────────────────
console.log('E 边界');
a(absentReports() === true, 'E1: 并行事件引擎缺席 ⇒ 报读数缺口并点名 engines/parallel-events.js');
a(unrankedSaid() === true, 'E2: 裁决引擎缺席 ⇒ 明说「未裁决」，顺序回到开始时间（乙 690 在前）');
{
  const WA = scene({ noParallel: true });
  const WA2 = mkWA({ mem: { people: {} } });
  load(TEMP, WA2, 'temporal-lock.js');
  load(FLOOR, WA2, 'floor-order.js');
  load(INTER, WA2, 'interrupt-cost.js');
  load(PAR, WA2, 'parallel-events.js');
  load(COLL, WA2, 'event-collision.js');
  load(BLK, WA2, 'world-collision-block.js');
  const h = WA2.panelWorldCollisionBlock.render();
  a(WA.panelWorldCollisionBlock.render().indexOf('wa-wc-parallel-absent') >= 0
    && h.indexOf('wa-wc-empty') >= 0,
    'E3: 「引擎缺席」与「真没事件」不同形（前者点名文件，后者说这几天只有一条线）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  const s1 = cut(BLK, "    html += '<ol class=\"wa-wc-list\">' + c.rows.map(function (r, i) {",
    "    html += '<ol class=\"wa-wc-list\">' + c.rows.slice().reverse().map(function (r, i) {", 'order');
  a(orderOk(s1) === false, 'N1: 把裁决序倒过来（等于不认裁决）⇒「全序来自裁决」变红');
}
{
  const s2 = cut(BLK, "      + (r.cut ? '<span class=\"wa-wc-cut\">被打断</span>' : '')",
    "      + ''", 'cut');
  a(cutVisible(s2) === false, 'N2: 不标「被打断」⇒「被打断项可见」变红');
}
{
  const s3 = cut(BLK, '    if (!c.ranked) {', '    if (false) {', 'unranked');
  a(unrankedSaid(s3) === false, 'N3: 未裁决时不说「未裁决」⇒ E2 变红（两种顺序同形）');
}
{
  const s4 = cut(BLK, 'function gap(id, text) { return \'<div class="wa-dim" id="\' + id + \'">\' + esc(text) + \'</div>\'; }',
    'function gap(id, text) { return \'\'; }', 'absent');
  a(absentReports(s4) === false, 'N4: 缺口行压成空串 ⇒「引擎缺席点名文件」变红');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);