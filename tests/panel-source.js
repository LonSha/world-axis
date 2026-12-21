'use strict';
/**
 * tests/panel-source.js — 面板源码面的**单一真源**（v2.400.0 · V22 OPV22-4）
 *
 * ── 它治什么（缺口，先用现场说清）────────────────────────────────
 *   OPV22-4 把 `ui/panel.js` 的一段（原 517–851 行，335 行 / 7 个函数：foldCard +
 *   容量收纳 / 随机源 / 时间源 / 对外桥 / 记忆桥 / 引擎心跳）搬到了
 *   `ui/pages/overview-blocks.js`。搬完 panel.js 从 17420 行降到 17115 行，语法通过，
 *   ui-gate 55/0 全绿 —— 但**三把既有专锁当场红了**：
 *     · overview-fold-v2254  17 项红（A1b / A2×6 / A3×6 / A8 / D3 / D3b / N0）
 *     · delete-gate-v2124     3 项红（C 面三条：dryRun 档位结构 / gateStat / 「未上报」）
 *     · ui-wire-audit         直接 ENOENT 崩溃（另有独立缺陷，见下）
 *   红的原因不是产品坏了，而是**它们的输入面变窄了**：这三把锁读的是
 *   `ui/panel.js` 单文件，而它们要断言的语义（六块各走折叠壳、挂载行逐字未动、
 *   心跳块只读一次因果链、宿主耗时无上报时照实写「未上报」）现在散在两个文件里。
 *
 *   本仓对这一族已有八次裁决，措辞一致：**判据的输入面比事实窄，结论就会稳定地错**。
 *   治法不是逐条去改那三把锁的断言（那等于把判据一条条打哑，把红改成绿），
 *   而是给「面板源码」这个面立一份单一真源：**按原位置重组拼接**，
 *   于是全部文本锚点在重组面上逐字可见，三把锁的断言**一条都不用改**。
 *
 * ── 重组怎么做（为什么能逐字还原）────────────────────────────────
 *   `ui/panel.js` 在拆走的位置留了一段被标记包裹的转发块：
 *       // <<<OPV22-4 OVERVIEW-BLOCKS BEGIN>>>
 *       function __ob() { ... }
 *       function foldCard(...) { return __ob().foldCard(...); }
 *       ... 共 7 个一行转发 ...
 *       // <<<OPV22-4 OVERVIEW-BLOCKS END>>>
 *   `overviewBlocksBody()` 从 `ui/pages/overview-blocks.js` 里切出段体
 *   （两条 `══ 段体开始/结束 ══` 标记之间、去掉两端各一行标记）；
 *   `panelSource()` 把 panel.js 里**标记之间的行**整段换成段体。
 *
 *   拆的时候落盘脚本已经做过一次 round-trip 校验（重组面 === 拆前面，逐字相等），
 *   本文件把这个校验**变成常驻判据**（见 tests/segment-extract-v2400.js 的 D 段）：
 *   任何人改动标记、改动转发形态、或改动段体首尾，重组面就会与
 *   `tests/panel-source-baseline.txt` 里冻结的拆前面不符，当场红。
 *
 * ── 三条口径（每条都是「换个写法就会出错」的那种）──────────────────
 *   1 **按行拼接，不按字符下标**。拆的时候真踩过：标记写成 `  // <<<...BEGIN>>>`
 *      （两个空格缩进），用 `index()` 找到的是 `//` 的位置，于是 `p2[:bs]` 末尾
 *      残留那两个空格，拼上段体首行 `  function foldCard(` 就变成四个空格 ——
 *      差两个空格，肉眼极难发现，round-trip 红但指不出原因。
 *   2 **标记必须恰 1 对、且 BEGIN 在 END 之前**。多一对就会拼出两份段体，
 *      于是「foldCard 定义恰 1 处」这类计数断言会读成 2；少一对则整体失败。
 *      这里不猜「第一个/最后一个」，而是要求恰 1 对 —— 与既有锁的 must1 同规。
 *   3 **段体标记缺失即抛**，不返回「尽力而为」的半成品。返回一份不完整的源码，
 *      会让读它的锁读到一个「看起来能跑」的面，而错误结论会比崩溃更难查。
 *
 * ── 为什么 ui-wire-audit 是另一件事（顺带记在这里）──────────────────
 *   它崩溃的原因是**自己的**遍历器（tests/ui-wire-audit.js 的 uiFiles()）是
 *   非递归的：`fs.readdirSync('ui')` 拿到 `pages` 这个目录名，当成文件拼成
 *   `ui/overview-blocks.js` 去 readFileSync ⇒ ENOENT。这与 v2.42.0/v2.43.0
 *   治过的「四处各写一份遍历器」是同一家族（本仓第九次）。它的修法是把
 *   `tests/product-files.js` 的 `discoverUIFiles()` 转出来用，而不是在这里
 *   给它做特殊照顾 —— 见该文件本版改动。
 */
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const PANEL_REL = 'ui/panel.js';
const BLOCKS_REL = 'ui/pages/overview-blocks.js';
const MARK_BEGIN = '// <<<OPV22-4 OVERVIEW-BLOCKS BEGIN>>>';
const MARK_END = '// <<<OPV22-4 OVERVIEW-BLOCKS END>>>';
// 段体在新文件里的起止标记（各占一行，且**不含**在段体内）。
//   OPV23（v2.401.0）起本文件是**四段**重组器：每个段文件的段体首标记都以
//   `  // ══ 段体开始（原 ui/panel.js` 开头（后面的行号区间各段不同），
//   故前缀匹配；结束标记统一 `  // ══ 段体结束 ══`。
const BODY_OPEN = '  // ══ 段体开始（原 ui/panel.js 517–851 行，逐字搬迁，一个字符未改）══';
const BODY_CLOSE = '  // ══ 段体结束 ══';
// v2.401.0（OPV23 三段拆分）：四对标记 → 段文件的登记表。
//   顺序**无关**：panelSource() 按每个标记在自己文本里的位置就地替换，
//   从后往前只是避免下标漂移的实现细节（见 panelSource 内注释）。
const SEGMENTS = [
  { tag: 'OPV22-4 OVERVIEW-BLOCKS', rel: 'ui/pages/overview-blocks.js', ns: 'panelOverviewBlocks' },
  { tag: 'OPV23-1 OVERVIEW-MAIN',   rel: 'ui/pages/overview-main.js',   ns: 'panelOverviewMain' },
  { tag: 'OPV23-2 TOOLS-PAGE',      rel: 'ui/pages/tools-page.js',      ns: 'panelToolsPage' },
  { tag: 'OPV23-3 DASHBOARDS',      rel: 'ui/pages/dashboards.js',      ns: 'uiDashboards' },
  // v2.670.0（A 方案第二阶段）：运行日志页段体。与 OPV22-4/23 同一契约 ——
  //   标记块整段换回段体，重组面逐字等于拆前面；标记必须恰 1 对（panelSource 不猜首尾）。
  { tag: 'OPV2670-LOGS LOGS-PAGE', rel: 'ui/pages/panel-seg-logs.js', ns: 'panelSegLogs' },
  // v2.670.0（A 方案第二阶段）：六组页面段体。与 OPV22-4/23 同一契约 ——
  //   标记块整段换回段体，重组面逐字等于拆前面；每对标记在 panel.js 里恰 1 处。
  { tag: 'OPV2670-PAGES1', rel: 'ui/pages/panel-seg-pages1.js', ns: 'panelSegPages1' },
  { tag: 'OPV2670-PAGES2', rel: 'ui/pages/panel-seg-pages2.js', ns: 'panelSegPages2' },
  { tag: 'OPV2670-PAGES3', rel: 'ui/pages/panel-seg-pages3.js', ns: 'panelSegPages3' },
  { tag: 'OPV2670-PAGES4', rel: 'ui/pages/panel-seg-pages4.js', ns: 'panelSegPages4' },
  { tag: 'OPV2670-PAGES5', rel: 'ui/pages/panel-seg-pages5.js', ns: 'panelSegPages5' },
  { tag: 'OPV2670-PAGES6', rel: 'ui/pages/panel-seg-pages6.js', ns: 'panelSegPages6' }
];
function rd(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
/**
 * 从任意一个段文件里切出**段体**（不含起止标记行）。
 *   为什么要有起止标记而不是「从第一个 function 到文件尾」：
 *   新文件尾部还有 API 汇总与 registerModule，那些**不是**原段体的一部分；
 *   靠「第一个 function 起」会把它们一并切进来，于是重组面上多出一段拆前没有的
 *   代码 —— round-trip 会红，而且红得莫名其妙。标记把边界变成显式事实。
 */
function segmentBody(rel) {
  const src = rd(rel);
  const lines = src.split('\n');
  const open = lines.findIndex(function (l) { return l.indexOf('  // ══ 段体开始（原 ui/panel.js') === 0; });
  const close = lines.findIndex(function (l) { return l === BODY_CLOSE; });
  if (open < 0) throw new Error('panel-source: ' + rel + ' 缺少段体起始标记（拆段的边界被改动过）');
  if (close < 0) throw new Error('panel-source: ' + rel + ' 缺少段体结束标记（拆段的边界被改动过）');
  if (close <= open) throw new Error('panel-source: ' + rel + ' 段体标记顺序颠倒（open L' + (open + 1) + ' / close L' + (close + 1) + '）');
  return lines.slice(open + 1, close).join('\n');
}
/** 旧名保留：OPV22-4 段体（三把既有专锁的调用面不因此变）。 */
function overviewBlocksBody() { return segmentBody(BLOCKS_REL); }
/**
 * 面板源码面 = panel.js 里**每一对**标记之间的转发块，整段换成对应段体。
 *
 *   v2.401.0（OPV23）起是四段：重组时逐段替换，结果仍与「拆段之前的
 *   ui/panel.js」**逐字相等**（这一点由 segment-extract-v2400 的 D 段用冻结基线钉住）。
 *   既有锁只需把 `fs.readFileSync('ui/panel.js')` 换成 `panelSource()`，
 *   断言一条都不用改。
 *
 *   按行拼接（不按字符下标）：见文件头口径 1。多处替换从标记**位置**起算、
 *   每段独立定位（不依赖其它标记的相对位置），从后往前做只为避免下标漂移。
 */
function panelSource() {
  const src = rd(PANEL_REL);
  let lines = src.split('\n');
  const found = [];
  SEGMENTS.forEach(function (seg) {
    const b = '  // <<<' + seg.tag + ' BEGIN>>>';
    const bTight = '// <<<' + seg.tag + ' BEGIN>>>';
    const eTight = '// <<<' + seg.tag + ' END>>>';
    const begins = [], ends = [];
    lines.forEach(function (l, i) {
      if (l.indexOf(bTight) >= 0) begins.push(i);
      if (l.indexOf(eTight) >= 0) ends.push(i);
    });
    if (begins.length !== 1) throw new Error('panel-source: ' + PANEL_REL + ' 的 ' + seg.tag + ' BEGIN 标记应恰 1 处，实 ' + begins.length + ' 处');
    if (ends.length !== 1) throw new Error('panel-source: ' + PANEL_REL + ' 的 ' + seg.tag + ' END 标记应恰 1 处，实 ' + ends.length + ' 处');
    if (ends[0] <= begins[0]) throw new Error('panel-source: ' + seg.tag + ' 标记顺序颠倒（BEGIN L' + (begins[0] + 1) + ' / END L' + (ends[0] + 1) + '）');
    found.push({ b: begins[0], e: ends[0], rel: seg.rel });
  });
  //   从后往前替换：先替换文本上靠后的段，靠前段的下标不受影响。
  found.sort(function (x, y) { return y.b - x.b; }).forEach(function (f) {
    const body = segmentBody(f.rel).split('\n');
    lines = lines.slice(0, f.b).concat(body, lines.slice(f.e + 1));
  });
  return lines.join('\n');
}
// -- page modules outside the split: the other half of the host wire face (v2.518.0 UI-P1) --
//   ui/panel.js is the panel HOST face. Its rendering is split in two kinds of files:
//     1) SEGMENTS: bodies re-inlined by panelSource(), already inside the panel face;
//     2) page modules without OPV markers: separate files, pulled in by panel.js calling
//        WA.panelXxx.render() (overview-world-pulse / now-page / people-page).
//   kind 2 ids are REFERENCED in panel.js but RENDERED elsewhere -- if their sources are
//   not part of the face, the reference-vs-render audit reports every such control as a ghost.
//   v2.413.0 patched this for overview-world-pulse only (PULSE_REL); v2.518.0 added
//   now-page / people-page and it broke at once: wa-now-back-chat became a ghost.
//   A single-point fix does not grow with the repo, so this is dynamic discovery now:
//   every ui/pages/*.js not in SEGMENTS joins the host face.
//   This is not a pass-through: it only states WHERE something is rendered.
const SEGMENT_RELS = SEGMENTS.map(function (s) { return s.rel; });
function pageModuleRels(dir) {
  const d = dir || BASE;
  let names = [];
  try { names = fs.readdirSync(path.join(d, 'ui/pages')); } catch (e) { return []; }
  return names.filter(function (n) { return /\.js$/.test(n); }).sort()
    .map(function (n) { return 'ui/pages/' + n; })
    .filter(function (rel) { return SEGMENT_RELS.indexOf(rel) < 0; });
}
/** Host wire face = recombined panel face + every page module outside SEGMENTS. */
function panelWireFace(dir) {
  const d = dir || BASE;
  const parts = [panelSource()];
  pageModuleRels(d).forEach(function (rel) {
    try { parts.push(fs.readFileSync(path.join(d, rel), 'utf8')); } catch (e) {}
  });
  return parts.join('\n');
}
/** 面板源码面的行数（拆段前 17577 行；用于「面没塌」的粗读数）。 */
function panelSourceLines() { return panelSource().split('\n').length; }
/** 拆段之后 panel.js 自己的行数（不含重组）。 */
function panelFileLines() { return rd(PANEL_REL).split('\n').length; }
// R373 把渲染函数按页分组，原页标题仍在宿主；不能再用相邻标题切渲染段。
// 只取同级函数体，拒绝重名、缺尾及跨到下一函数的切片。
function rendererBody(src, start) {
  const pos = src.indexOf(start);
  if (pos < 0 || pos !== src.lastIndexOf(start)) throw new Error('panel-source: 渲染器不唯一 ' + start);
  const tail = src.slice(pos);
  const end = /^  }[ \t]*$/m.exec(tail);
  if (!end || /\n  function /.test(tail.slice(0, end.index))) throw new Error('panel-source: 渲染器边界不明 ' + start);
  return tail.slice(0, end.index + end[0].length);
}
module.exports = {
  rendererBody: rendererBody,
  BASE: BASE,
  PANEL_REL: PANEL_REL,
  BLOCKS_REL: BLOCKS_REL,
  MARK_BEGIN: MARK_BEGIN,
  MARK_END: MARK_END,
BODY_OPEN: BODY_OPEN,
  BODY_CLOSE: BODY_CLOSE,
  SEGMENTS: SEGMENTS,
  segmentBody: segmentBody,
  overviewBlocksBody: overviewBlocksBody,
  pageModuleRels: pageModuleRels,
  panelWireFace: panelWireFace,
  panelSource: panelSource,
  panelSourceLines: panelSourceLines,
  panelFileLines: panelFileLines
};