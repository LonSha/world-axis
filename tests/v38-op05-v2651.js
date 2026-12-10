#!/usr/bin/env node
// WorldAxis tests/v38-op05-v2651.js (v2.651.0) — OPV38-05 打探 / 辟谣（做得到）专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   EXV38-06 让 `probeWrite.probe/deny` 能写，但那只是**写口存在**。玩家要的是
//   「在行动桌上填两个格子就能去打听、能当众否认」—— 这一族此前在界面上完全不存在。
//   本锁咬的三种假绿：
//     ① 按钮画出来了、点了什么都不发生（页面画了但 journal 没分派）；
//     ② 打探不到被渲染成「打听到了」（`target-unheard` 被抹平）；
//     ③ 成功就说「全城都知道了」（`rebroadcast:'pending'` 被吞）。
//
// ── 判据 ───────────────────────────────────────────────────────
//   A 接线：页面有块与两个按钮、**页面零写**、写全在 ui/journal.js 的分派里、
//     输入按人取、回执 pending 照实说。
//   D 行为（真渲染）：两块各就位、缺席点名、没接上照念、关掉如实、
//     四种拒收各有一句、成功三种各有一句、名单按中文逗号/空格拆。
//   N 负控制：按钮不接分派 / 抹掉 unheard 那一句 / 抹掉 pending 那一句（各恰中 1 次）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const PAGE_P = 'ui/pages/player-action-page.js';
const JRN_P = 'ui/journal.js';
const PAGE = fs.readFileSync(path.join(BASE, PAGE_P), 'utf8');
const JRN = fs.readFileSync(path.join(BASE, JRN_P), 'utf8');
console.log('=== v38-op05-v2651: OPV38-05 打探 / 辟谣（做得到） ===');

// ── A 接线面 ────────────────────────────────────────────────────
a(PAGE.indexOf('function probeBlock(') >= 0
  && (PAGE.split('probeBlock(s, esc, sec, who)').length - 1) === 4,
  'A1: 页面有 probeBlock（1 处定义 + 3 处调用：正常 / 0 项 / 有项没投影）');
a(['data-wj="do-probe"', 'data-wj="do-deny"'].every(function (k) { return PAGE.split(k).length - 1 === 1; }),
  'A2: 两个按钮各一个（去打听 / 当众否认），且各带 data-wj —— 没有它就没有分派');
a(PAGE.indexOf('data-wd-field="ptarget"') >= 0 && PAGE.indexOf('data-wd-field="pevent"') >= 0
  && PAGE.indexOf('data-wd-field="devent"') >= 0 && PAGE.indexOf('data-wd-field="dtext"') >= 0
  && PAGE.indexOf('data-wd-field="daudience"') >= 0,
  'A3: 五个输入框各带 data-wd-field（问谁 / 问哪件事 / 否认哪件事 / 怎么说 / 说给谁听）');
a(PAGE.indexOf('WA.probeWrite.view(') >= 0
  && PAGE.indexOf('WA.probeWrite.probe(') < 0
  && PAGE.indexOf('WA.probeWrite.deny(') < 0,
  'A4: **页面零写**：只 view()，两个写口径都不在页面里（写归点击回调那一层）');
a(JRN.indexOf('WA.probeWrite.probe({ asker: who') >= 0 && JRN.indexOf('WA.probeWrite.deny({ who: who') >= 0,
  'A5: ui/journal.js 的分派真调了两个写口');
a(JRN.indexOf("a === 'do-probe' || a === 'do-deny'") >= 0, 'A6: 两个按钮都有分派（画了不接 = 点了什么都不发生）');
a(JRN.indexOf("split(/[，,、\\s]+/)") >= 0, 'A7: 广播名单按中文逗号 / 顿号 / 空格拆（玩家不会写英文逗号）');
a(JRN.indexOf("rebroadcast === 'pending'") >= 0,
  'A8: 成功也不说「全城都知道了」：回执带 pending 时照实说「传开还要时间」');

// ── 夹具：真装载页面模块 ────────────────────────────────────────
function mkWA(opt) {
  const o = opt || {};
  const WA = {
    registerModule: function () {},
    actionDesk: { board: function () { return o.board || { ok: true, rows: [], counts: { total: 0 } }; } },
    world: { where: function () { return { place: '渡口' }; } }
  };
  if (!o.noProbe) {
    WA.probeWrite = {
      view: function () {
        if (o.viewThrows) throw new Error('boom-view');
        if (o.unwired) return { ok: true, enabled: true, wired: false, text: '写口没接上：hearsay-ledger 不在场（engines/hearsay-ledger.js）—— 这是接线缺口，不是「没人可问」' };
        if (o.disabled) return { ok: true, enabled: false, reason: 'disabled', text: '打探/辟谣休眠（开关关着）' };
        return { ok: true, enabled: true, wired: true, maxAudience: 8, text: '可打探（向某人问某事）· 可辟谣（本人否认 + 逐人广播）' };
      },
      probe: function () { throw new Error('页面不许自己写'); },
      deny: function () { throw new Error('页面不许自己写'); }
    };
  }
  return WA;
}
function render(opt) {
  const o = opt || {};
  const WA = mkWA(o);
  const win = { WorldAxis: WA };
  if (!o.noHost) win.SillyTavern = { getContext: function () { return { name1: o.who || '阿岚' }; } };
  vm.runInNewContext(o.src || PAGE, { window: win, console: { log: function () {} } }, { filename: PAGE_P });
  const ctx = {
    esc: function (x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },
    sec: function (t, b) { return '<section><h4>' + t + '</h4>' + b + '</section>'; },
    empty: function (t) { return '<p class="wj-empty">' + t + '</p>'; }
  };
  let html = '';
  try { html = WA.playerActionPage.page({}, ctx) || ''; } catch (e) { html = 'THREW:' + (e && e.message); }
  return { html: html, WA: WA };
}

// ── D 行为 ──────────────────────────────────────────────────────
{
  const r = render({ who: '阿岚' });
  a(r.html.indexOf('打听 · 辟谣') >= 0 && r.html.indexOf('去打听') >= 0 && r.html.indexOf('当众否认') >= 0,
    'D1: 页面上真有那一块：标题 + 两个按钮');
  a(r.html.indexOf('data-wd-who="阿岚"') >= 0, 'D2: 输入标着人（阿岚），分派才敢只取这一行的格子');
  a(r.html.indexOf('打听不到就是打听不到') >= 0,
    'D3: 先把「打听不到也照实说」摆在界面上（不是点了才发现）');
  a(r.html.indexOf('rebroadcast=pending') >= 0, 'D4: 页面上就写明「传开要靠事件总线，本版没做」');
}
{
  const r = render({ noProbe: true });
  a(r.html.indexOf('engines/probe-write.js') >= 0 && r.html.indexOf('这项功能暂不可用') >= 0,
    'D5: 写口缺席 ⇒ 点名文件并说接线缺口（不装成「没人可问」）');
}
{
  const r = render({ unwired: true });
  a(r.html.indexOf('hearsay-ledger 不在场') >= 0, 'D6: 引擎自己报「没接上」时，页面照念它的原话');
}
{
  const r = render({ disabled: true });
  a(r.html.indexOf('在设置里被关掉了') >= 0 && r.html.indexOf('关掉不等于没人') >= 0, 'D7: 关掉 ⇒ 如实说「关掉不等于没人可问」');
}
{
  const r = render({ viewThrows: true });
  a(r.html.indexOf('这一面暂时没有给出状态说明') >= 0 && r.html.indexOf('THREW') < 0, 'D8: 读口抛错 ⇒ 只坏这一节，整页照常');
}
{
  a(['target-unheard', "'missing-fields'", "'owner-absent'", "'disabled'", "'too-many-versions'"]
    .every(function (k) { return JRN.indexOf(k) >= 0; }),
    'D9: 五种拒收各有一句回话（他也没听过 / 缺字段 / 没接上 / 关掉了 / 版本记满）');
  a(["r.reason === 'identical'", "r.reason === 'probed'", "r.reason === 'denied'"]
    .every(function (k) { return JRN.indexOf(k) >= 0; }),
    'D10: 三种成功各有一句（同一版不重记 / 打听到了原文 / 否认已记下并说给谁听）');
  a(JRN.indexOf('「」'.slice(0, 0) + '」说的是') >= 0 || JRN.indexOf("'」说的是「'") >= 0,
    'D11: 打探成功时把他那一版原文念出来（不是只说「成功」）');
  a(JRN.indexOf('没填说给谁听') >= 0, 'D12: 没填名单时明说「没填说给谁听」（不是静默成功）');
}

// ── N 负控制 ────────────────────────────────────────────────────
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
function dispatched(src) {
  return src.indexOf("a === 'do-probe' || a === 'do-deny'") >= 0
    && src.indexOf('WA.probeWrite.probe({ asker: who') >= 0;
}
{
  const s = cut(JRN, "a === 'do-probe' || a === 'do-deny'", "a === 'do-nothing'", 'dispatch');
  a(dispatched(s) === false, 'N1: 按钮不接分派 ⇒「画了不接」变红（那正是这一族最初的病）');
  a(dispatched(JRN) === true, 'N1b: 原版上同款判据为真');
}
function hasUnheardLine(src) { return src.indexOf("why === 'target-unheard'") >= 0; }
{
  const s = cut(JRN, "if (why === 'target-unheard') {", 'if (false) {', 'unheard');
  a(hasUnheardLine(s) === false, 'N2: 抹掉 unheard 那一句 ⇒「打探不到照实说」变红（会落进通用分支）');
  a(hasUnheardLine(JRN) === true, 'N2b: 原版上同款判据为真');
}
function hasPending(src) { return src.indexOf('别人暂时还当你没听说') >= 0; }
{
  // 判据盯的是「玩家读到的那句话」，不是某个变量名：pending 在源码里出现三次
  //   （注释两处 + 分支三处），按变量名拆会拆不干净，也证明不了界面会说错话。
  const s = cut(JRN, "+ (r.rebroadcast === 'pending' ? '。但别人暂时还当你没听说。' : '。')", "+ '。'", 'pending');
  a(hasPending(s) === false, 'N3: 抹掉「别人还当你没听说」这一句 ⇒ 成功会被念成「全城都知道了」→ 判据变红');
  a(hasPending(JRN) === true, 'N3b: 原版上同款判据为真');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);