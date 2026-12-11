'use strict';
/**
 * V40 OPV40-17 专项锁（v2.654.0）· 第 36 期
 *   窄屏线总览（全局）：≤380px 下**全部线面**的折行规则只写一处；
 *   并且**不许靠折叠藏条数**（不 display:none、不 max-height + overflow 折叠、不缩字号蒙过去）。
 *
 * ── 它钉的六件事 ────────────────────────────────────────────────
 *   ① 线总览（期 18）那一块**扩成全局块**，而不是再写第二块（同一条规则写两处就会漂）；
 *   ② 断点真的是 ≤380px（写 480 / 600 的「窄屏」是假的）；
 *   ③ 覆盖清单必须点名七类线面：线总览 / 人物页 / 世间页 / 待办页 / 读感页 ×2 / 底账页 / 余绪页；
 *   ④ 窄屏**只做折行**：有 white-space:normal + word-break + overflow-wrap；
 *      负向三条：块内不 display:none、不 max-height、不 overflow:hidden/scroll；
 *   ⑤ 页面上真的挂了标记（世间页走**真渲染**，不是查字面）；
 *   ⑥ 真渲染里条数与引擎给的条数一致（窄屏不吞行），并且输出里没有 max-height。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const CSS_REL = 'ui/cyberpunk-responsive.js';
const PAGE_WORLD = 'ui/pages/player-world-page.js';
const PAGE_TODO = 'ui/pages/player-todo-page.js';
const PAGE_RF = 'ui/pages/player-readfeel-page.js';
const PAGE_LEDGER = 'ui/pages/player-ledger-page.js';
const PAGE_THREAD = 'ui/pages/player-thread-page.js';
const PAGE_PEOPLE = 'ui/pages/people-page.js';
const PAGE_AM = 'ui/pages/player-aftermath-page.js';
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

/** 从 CSS 里取出「≤380 的线面块」原文（判据都跑在这段文本上，负控制可喂假文本）。 */
function line380Block(css) {
  const at = css.indexOf('线面统一窄屏');
  if (at < 0) return '';
  const open = css.indexOf('@media (max-width: 380px) {', at);
  if (open < 0) return '';
  // 朴素括号配对：块里没有字符串里的花括号
  let depth = 0, i = open;
  for (; i < css.length; i++) {
    const ch = css[i];
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return css.slice(open, i);
}

/** 纯判据：给任意 CSS 文本，回答「这块窄屏规不规范」。负控制直接喂篡改过的文本。 */
function judge(css) {
  const blk = line380Block(css);
  return {
    has: !!blk,
    bp380: /@media\s*\(max-width:\s*380px\)/.test(blk),
    wrap: /white-space:\s*normal/.test(blk) && /word-break:\s*break-word/.test(blk) && /overflow-wrap:\s*anywhere/.test(blk),
    covers: ['.wa-line-surface', '.wa-people-threads', '.wa-aftermath-settled', '.wa-thread-overview']
      .every(function (s) { return blk.indexOf(s) >= 0; }),
    noNone: !/display\s*:\s*none/.test(blk),
    noMaxH: !/max-height/.test(blk),
    noFold: !/overflow\s*:\s*(hidden|scroll|auto)/.test(blk),
    noFont: !/font-size/.test(blk)
  };
}

function loadPage(rel, WA, code) {
  const sandbox = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code || read(rel), ctx, { filename: rel, timeout: 5000 });
  return WA;
}
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&]/g, c => c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;');
  return { esc: esc, sec: (t, body) => '<section><h3>' + esc(t) + '</h3>' + body + '</section>',
    empty: t => '<div class=wj-empty>' + esc(t) + '</div>' };
}

// ===== A CSS 面 =====
console.log('A CSS 面');
{
  const css = read(CSS_REL);
  const j = judge(css);
  a(j.has, 'A1 ≤380 的线面块存在');
  a(j.bp380, 'A2 断点就是 max-width: 380px（不是 480/600 那种「窄屏」）');
  a(j.wrap, 'A3 块内只做折行：white-space:normal + word-break + overflow-wrap 三件齐');
  a(j.covers, 'A4 覆盖清单点名线总览 / 人物页 / 余绪页 / 统一标记四类选择器');
  a(j.noNone, 'A5 负向：块内没有 display:none（窄屏不许少显示一条）');
  a(j.noMaxH, 'A6 负向：块内没有 max-height（不许折叠）');
  a(j.noFold, 'A7 负向：块内没有 overflow:hidden/scroll/auto（不许把它藏起来）');
  a(j.noFont, 'A8 负向：块内不动字号（不靠缩字蒙过去）');
  const times = (css.match(/线面统一窄屏/g) || []).length;
  a(times === 1, 'A9 全仓只有一处线面窄屏块（同一条规则写两处必然漂），实 ' + times);
  const old = css.indexOf('线总览窄屏（≤380px，V40 OPV40-01 收口）') < 0;
  a(old, 'A10 期 18 那块已并入全局块，没有留下第二份');
  const sm = css.match(/@media \(max-width: 380px\)/g) || [];
  a(sm.length >= 1, 'A11 380 断点仍挂在 CSS 里（实 ' + sm.length + ' 处）');
}

// ===== B 标记面 =====
console.log('B 标记面');
{
  // 三个面各有自己的专用类（期 18 起就存在，不许为了统一而改名 —— 改名会牵动既有锁）
  a(/wa-thread-overview/.test(read(PAGE_THREAD)), 'B1 线总览页用 wa-thread-overview');
  a(/wa-people-threads/.test(read(PAGE_PEOPLE)), 'B2 人物页用 wa-people-threads');
  a(/wa-aftermath-settled/.test(read(PAGE_AM)), 'B3 余绪页用 wa-aftermath-settled');
  // 四个面挂统一标记（标记写在**具体块**里，不是整页包一层）
  a(/paint\(ctx, TITLE, '<div class="wa-line-surface">' \+ body/.test(read(PAGE_WORLD)), 'B4 世间页「本地的线」挂统一标记');
  const todo = read(PAGE_TODO);
  a(/m === 'threadDeadline' \? ' wa-line-surface' : ''/.test(todo), 'B5 待办页只在「线的到期」这一源挂标记（其余待办不是线）');
  const rf = read(PAGE_RF);
  a((rf.match(/wa-line-surface/g) || []).length >= 2, 'B6 读感页两段都挂（读者看见几条 + 线注入预算），实 ' + (rf.match(/wa-line-surface/g) || []).length);
  a(/paint\(ctx, TITLE, '<div class="wa-line-surface">' \+ body/.test(read(PAGE_LEDGER)), 'B7 底账页「线账健康」挂统一标记');
}

// ===== C 真渲染：世间页本地线 =====
console.log('C 真渲染');
{
  const WA = {};
  WA.mainWin = { SillyTavern: { getContext: function () { return { name1: '林砚' }; } } };
  WA.whereabouts = { of: function () { return { place: '西门' }; } };
  const rows = [
    { lineKey: 'threads:t1', owner: 'threads', title: '那笔钱去哪了', stageWord: 'open' },
    { lineKey: 'foreshadow:f2', owner: 'foreshadow', title: '船头的裂纹', stageWord: 'triggered' },
    { lineKey: 'eccentric:e3', owner: 'eccentric', title: '半夜敲门的说书人后来怎么样了', stageWord: 'settled' }
  ];
  WA.threadTrace = { byPlace: function () { return { ok: true, matched: rows, withKey: 3, unjudged: 0, scanned: 3, cap: 3 }; } };
  loadPage(PAGE_WORLD, WA);
  const html = WA.playerWorldPage.page({}, makeCtx());
  a(html.indexOf('wa-line-surface') >= 0, 'C1 世间页真渲染出统一标记（不是查字面）');
  const seg = html.slice(html.indexOf('wa-line-surface'), html.indexOf('</ul>', html.indexOf('wa-line-surface')));
  a((seg.match(/<li>/g) || []).length === 3, 'C2 三条线就列三条（窄屏不吞行），实 ' + (seg.match(/<li>/g) || []).length);
  a(/半夜敲门的说书人后来怎么样了/.test(html), 'C3 长标题整条输出（不预先截成「半夜敲门…」）');
  a(html.indexOf('max-height') < 0, 'C4 渲染输出里没有 max-height（折叠不会从这里溜进来）');
  const WA2 = {};
  WA2.mainWin = { SillyTavern: { getContext: function () { return { name1: '林砚' }; } } };
  WA2.whereabouts = { of: function () { return { place: '西门' }; } };
  WA2.threadTrace = { byPlace: function () { return { ok: true, matched: [], withKey: 0, unjudged: 0, scanned: 0, cap: 3 }; } };
  loadPage(PAGE_WORLD, WA2);
  const empty = WA2.playerWorldPage.page({}, makeCtx());
  a(/这一栏空着，不是本地没有线/.test(empty), 'C5 空态照旧说「这一栏空着，不是本地没有线」（窄屏不改语义）');

  // 负控制：把标记从页面源码里摘掉，同一判据必须变假
  const broken = read(PAGE_WORLD).replace(/wa-line-surface/g, 'wa-x-broken');
  const WA3 = {};
  WA3.mainWin = { SillyTavern: { getContext: function () { return { name1: '林砚' }; } } };
  WA3.whereabouts = { of: function () { return { place: '西门' }; } };
  WA3.threadTrace = { byPlace: function () { return { ok: true, matched: rows, withKey: 3, unjudged: 0, scanned: 3, cap: 3 }; } };
  loadPage(PAGE_WORLD, WA3, broken);
  a(WA3.playerWorldPage.page({}, makeCtx()).indexOf('wa-line-surface') < 0,
    'C6 负控制：摘掉标记 ⇒ 同一判据变假（C1 不是恒真）');
}

// ===== N 负控制（纯判据上做） =====
console.log('N 负控制');
{
  const css = read(CSS_REL);
  const good = judge(css);
  a(good.has && good.noNone && good.noMaxH && good.noFold, 'N1 原版四判据全真（前提）');

  const no380 = css.replace(/@media \(max-width: 380px\)/, '@media (max-width: 480px)');
  const j2 = judge(no380);
  a(j2.has === false || j2.bp380 === false, 'N2 断点改成 480 ⇒ 判据假（A2 真看断点数值）');

  const withNone = css.replace('    @media (max-width: 380px) {', '    @media (max-width: 380px) {\n      .wa-line-surface { display: none; }');
  a(judge(withNone).noNone === false, 'N3 块里塞一条 display:none ⇒ 判据假（A5 真看块内容）');

  const withFold = css.replace('    @media (max-width: 380px) {', '    @media (max-width: 380px) {\n      .wa-line-surface { max-height: 3em; overflow: hidden; }');
  const j4 = judge(withFold);
  a(j4.noMaxH === false && j4.noFold === false, 'N4 塞 max-height + overflow:hidden ⇒ 两条判据同时假（折叠藏条数被挡住）');

  const noWrap = css.replace('word-break: break-word;', 'word-break: normal;');
  a(judge(noWrap).wrap === false, 'N5 把 word-break 退回 normal ⇒ 折行判据假');

  // 摘标记要摘干净：只删一行选择器时，`.wa-line-surface li` 仍会把子串留住（首版就是这么绿的）。
  const noMark = css.replace(/\.wa-line-surface/g, '.wa-x-gone');
  a(judge(noMark).covers === false, 'N6 覆盖清单摘掉统一标记（全部出现处）⇒ 覆盖判据假');
}

console.log('');
console.log('V40-OP17: ' + (fail ? 'FAIL ' + fail + ' / ' + (pass + fail) : 'pass（' + pass + ' 项）'));
process.exit(fail ? 1 : 0);