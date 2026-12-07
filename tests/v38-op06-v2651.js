#!/usr/bin/env node
// WorldAxis tests/v38-op06-v2651.js (v2.651.0) — OPV38-06 传闻来路（找得到）专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   EXV38-05 让 `hearsayTrace.trace({eventRef, listener})` 能追，但那只是**读口存在**。
//   玩家要的是「在检索页填两个格子就能看见这条从谁那儿来、中间谁改了」。
//   `ui/` 对 `hearsayTrace` 的引用此前为 0。
//   本锁咬的三种假绿：
//     ① 输入框画出来、按钮没绑（点了什么都不发生）；
//     ② 自己走一遍链（第二本账：缺环时顺手替玩家补一个「应该是他说的」）；
//     ③ 只印一个「共 3 跳」不给逐跳，或把 unheard 说成「链断了」。
//
// ── 判据 ───────────────────────────────────────────────────────
//   A 接线：两个字面读点（trace / list）在检索页里、五个 id 齐、两处绑定齐、
//     分派段里零 transact。
//   D 行为（源码切片判据）：逐跳念、缺环带断点、没听说过与链断了分开、
//     东家缺席点名、list 空态一句话。
//   N 负控制：按钮不绑 / unheard 与断链合并 / 缺环不报断点（各恰中 1 次）。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const PANEL_P = 'ui/panel.js';
const SRC = fs.readFileSync(path.join(BASE, PANEL_P), 'utf8');
console.log('=== v38-op06-v2651: OPV38-06 传闻来路（找得到） ===');

function sliceFrom(startMark, endMark) {
  const i = SRC.indexOf(startMark);
  if (i < 0) return '';
  const j = endMark ? SRC.indexOf(endMark, i + startMark.length) : -1;
  return j < 0 ? SRC.slice(i) : SRC.slice(i, j);
}
const HANDLER = sliceFrom("on('#wa-ht-go'", "on('#wa-hs-go'");

a(SRC.indexOf('WA.hearsayTrace.trace({') >= 0, 'A1: 检索页里有**真调用** WA.hearsayTrace.trace({（说明文字里出现方法名不算消费点）');
a(SRC.indexOf('WA.hearsayTrace.list()') >= 0, 'A2: 还有真调用 list() —— 「账上有哪些」先让玩家有得选');
a(['wa-ht-ev', 'wa-ht-who', 'wa-ht-go', 'wa-ht-list', 'wa-ht-out'].every(function (k) { return SRC.indexOf('id="' + k + '"') >= 0; }),
  'A3: 五个 id 齐（哪件事 / 谁听说的 / 追这条 / 账上有哪些 / 结果区）');
a(SRC.indexOf("on('#wa-ht-go'") >= 0 && SRC.indexOf("on('#wa-ht-list'") >= 0, 'A4: 两处绑定都在（画了不接 = 点了什么都不发生）');
a(HANDLER.length > 200 && HANDLER.indexOf('transact') < 0, 'A5: 分派段里零 transact（溯源是只读面）');
a(SRC.indexOf('传闻来路') >= 0 && SRC.indexOf('追这条') >= 0 && SRC.indexOf('账上有哪些') >= 0,
  'A6: 界面上读得出「这一节在干什么」（标题 + 两个按钮的名字）');

// ── D 行为（源码切片）──────────────────────────────────────────
a(HANDLER.indexOf('WA.hearsayTrace.trace({ eventRef: ev, listener: who })') >= 0,
  'D1: 分派真调 trace()（不是自己拼一份链）');
a(HANDLER.indexOf('WA.hearsayTrace.list()') >= 0, 'D2: 「账上有哪些」走 list()');
a(HANDLER.indexOf('r.lines') >= 0, 'D3: 逐跳念（lines 一行一行摆出来，不是只有一个总数）');
a(HANDLER.indexOf('driftChars') >= 0 && HANDLER.indexOf('changed') >= 0,
  'D4: 失真读数摆出来（几人改口 + 合计差几字）');
a(HANDLER.indexOf("why === 'unheard'") >= 0, 'D5: 「他没听说过」单独一句');
a(HANDLER.indexOf('不是一回事') >= 0, 'D6: 明写 unheard 与 chain-broken 不是一回事（处置相反）');
a(HANDLER.indexOf("r.reason === 'chain-broken'") >= 0 && HANDLER.indexOf('brokenAt') >= 0,
  'D7: 缺环时把断点（第几轮、谁）念出来');
a(HANDLER.indexOf('本页不替你补一个') >= 0, 'D8: 明写不替玩家补环');
a(HANDLER.indexOf("why === 'owner-absent'") >= 0 && HANDLER.indexOf('hearsay-ledger.js') >= 0,
  'D9: 东家缺席 ⇒ 点名文件（不装成「没人传话」）');
a(HANDLER.indexOf('先有人听说') >= 0, 'D10: 账上没人传话时给一句「先有人听说」（不说「查不到」）');
a(HANDLER.indexOf('本页不自己走一遍链') >= 0 || SRC.indexOf('本页**不自己走一遍链**') >= 0,
  'D11: 界面上写明「链的规则只许有一份」—— 真源在 hearsay-ledger');

// ── N 负控制 ────────────────────────────────────────────────────
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
function bound(src) { return src.indexOf("on('#wa-ht-go'") >= 0 && src.indexOf('WA.hearsayTrace.trace({') >= 0; }
{
  const s = cut(SRC, "on('#wa-ht-go'", "on('#wa-ht-unused'", 'bind');
  a(bound(s) === false, 'N1: 按钮不绑 ⇒「画了不接」变红（点了什么都不发生）');
  a(bound(SRC) === true, 'N1b: 原版上同款判据为真');
}
function saysApart(src) { return src.indexOf('不是一回事') >= 0 && src.indexOf("why === 'unheard'") >= 0; }
{
  const s = cut(SRC, "if (why === 'unheard') {", 'if (false) {', 'unheard');
  a(saysApart(s) === false, 'N2: 抹掉 unheard 那一句 ⇒「没听说过」会落进通用分支（与断链混成一句）→ 判据变红');
  a(saysApart(SRC) === true, 'N2b: 原版上同款判据为真');
}
function reportsBreak(src) { return src.indexOf("r.reason === 'chain-broken'") >= 0 && src.indexOf('brokenAt') >= 0; }
{
  const s = cut(SRC, "const tail = (r.reason === 'chain-broken')", 'const tail = (false)', 'broken');
  a(reportsBreak(s) === false, 'N3: 缺环不报断点 ⇒ 玩家只看到「链断了」不知断在哪 → 判据变红');
  a(reportsBreak(SRC) === true, 'N3b: 原版上同款判据为真');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);