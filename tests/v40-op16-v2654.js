'use strict';
/**
 * V40 OPV40-16 专项锁（v2.654.0）· 第 34 期
 *   工具页（诊断与维护 · 工具）「线账诊断」折叠段：孤儿线 / 合不上的源。
 *
 * ── 它钉的五件事 ────────────────────────────────────────────────
 *   ① **零新判据**：本段只切 `threadHealth.scan()` 的同一份扫描，源码里不出现
 *      第二份阶段表、不出现任何 `reason:` 内联码、不调 store 写面；
 *   ② 四态不同形：模块缺席 / 抛错 / 无返回 / `ok:false` 各有自己的话，
 *      且**没有一句**说成「孤儿线为零」（那是判过之后的证词）；
 *   ③ 孤儿线（`no-ref`）与合不上的源（`source-absent`）**分开列**，并各带一句
 *      「这不是另一件事」的说明 —— 二者不是同一个缺陷；
 *   ④ 其余三类**只报数**，逐条明细归底账页第九段（本段不重复一遍）；
 *   ⑤ 边界自查：段内明说「真正的悬空指针要因果锚，本段不越界」，且源码里
 *      **没有** `threadMergeGuard` / `threadAnchor` 调用（不偷偷越界）。
 *
 * ── 为什么能「真跑」──
 *   panel.js 太大不能整装，但这一段处理器是**自足**的：只依赖 `$ / esc / on / WA`
 *   四个注入。下面把它从 `const thdOut` 切到 `thdOut(html);\n    });`，
 *   用 `new Function` 装起来真调一次，读出口节点 —— 不是字面 grep。
 */
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const TOOLS_REL = 'ui/pages/tools-page.js';
const PANEL_REL = 'ui/panel.js';
const BIND_REL = 'engines/tool-diag-tables.js';
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

/** 从 panel.js 切出诊断处理器，mock 四个依赖真跑一次，返回出口节点的 innerHTML。 */
function runHandler(health) {
  const panel = read(PANEL_REL);
  const START = 'const thdOut = (html) =>';
  const END = 'thdOut(html);\n    });';
  const i = panel.indexOf(START);
  if (i < 0) throw new Error('anchor-start-missing');
  const j = panel.indexOf(END, i);
  if (j < 0) throw new Error('anchor-end-missing');
  const slice = panel.slice(i, j + END.length);
  if (panel.indexOf(END, j + 1) >= 0) throw new Error('anchor-end-ambiguous');

  const node = { innerHTML: '' };
  const $ = function () { return node; };
  const esc = function (s) {
    return String(s == null ? '' : s).replace(/[<>&]/g, function (c) {
      return c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;';
    });
  };
  const handlers = {};
  const on = function (sel, fn) { handlers[sel] = fn; };
  const WA = {};
  if (health !== null) WA.threadHealth = health;
  new Function('$', 'esc', 'on', 'WA', slice)($, esc, on, WA);
  const h = handlers['#wa-thd-scan'];
  if (typeof h !== 'function') throw new Error('handler-not-registered');
  node.innerHTML = '';
  h();
  return node.innerHTML;
}
function healthOf(r) { return { scan: function () { return r; } }; }
/** 构造一份真返回体（形状严格按 engines/thread-health.js 的 scan()）。 */
function scanBody(o) {
  const p = o || {};
  const counts = p.counts || { dupLine: 0, noRef: 0, stageOut: 0, capHit: 0, absent: 0 };
  const faults = p.faults || [];
  const total = counts.dupLine + counts.noRef + counts.stageOut + counts.capHit + counts.absent;
  return {
    ok: true, version: '2.654.0', at: 1700000000000,
    scanned: p.scanned == null ? 0 : p.scanned,
    indexTotal: p.scanned == null ? 0 : p.scanned,
    counts: counts, total: total, faults: faults,
    dropped: p.dropped || 0,
    unjudged: p.unjudged || [], absent: p.absent || [],
    cap: 200, clean: total === 0,
    truncated: !!p.truncated, hidden: p.hidden || 0
  };
}

// ===== A 接线面 =====
console.log('A 接线面');
{
  const tp = read(TOOLS_REL);
  a(tp.indexOf("foldSec('tools', 'threaddiag'") >= 0, 'A1 工具页有 threaddiag 折叠段');
  a(tp.indexOf('id="wa-thd-scan"') >= 0, 'A2 段内有诊断按钮');
  a(tp.indexOf('id="wa-thd-out"') >= 0, 'A3 段内有出口节点');
  const posThx = tp.indexOf("foldSec('tools', 'threadaxis'");
  const posThd = tp.indexOf("foldSec('tools', 'threaddiag'");
  const posRec = tp.indexOf("foldSec('tools', 'recovery'");
  a(posThx >= 0 && posThx < posThd && posThd < posRec, 'A4 段序：线轴导出 → 线账诊断 → 恢复与撤销');
  a(read(PANEL_REL).indexOf("on('#wa-thd-scan'") >= 0, 'A5 panel 有真处理器');
  a(/'wa-thd-scan', 'wa-thd-out'/.test(read(BIND_REL)), 'A6 UI_BINDINGS 已登记两枚 id（渲染↔绑定↔守卫三件齐做）');
}

// ===== B 四态（缺席 / 抛错 / 无返回 / 没判）=====
console.log('B 四态');
{
  const h1 = runHandler(null);
  a(/engines\/thread-health\.js/.test(h1), 'B1 模块缺席 ⇒ 点名文件');
  a(/没有孤儿线/.test(h1), 'B2 缺席时明说「不是没有孤儿线」');
  a(h1.indexOf('五类缺陷一条都没有') < 0, 'B3 缺席时绝不说「五类缺陷一条都没有」');

  const h2 = runHandler({ scan: function () { throw new Error('boom-thd'); } });
  a(/boom-thd/.test(h2) && /没判，不是没病/.test(h2), 'B4 抛错 ⇒ 念原文且说「没判，不是没病」');

  const h3 = runHandler({ scan: function () { return null; } });
  a(/这一面没有返回内容/.test(h3) && /不是孤儿线为零/.test(h3), 'B5 返回 null ⇒ 说没有返回内容，不说孤儿线为零');

  const h4 = runHandler(healthOf({ ok: false, reason: 'index-absent' }));
  a(/index-absent/.test(h4) && /没判 ≠ 没病/.test(h4), 'B6 ok:false ⇒ 念码并说「没判 ≠ 没病」');
  a(h4.indexOf('五类缺陷一条都没有') < 0, 'B7 没判时绝不说「五类缺陷一条都没有」');
}

// ===== C 孤儿线 =====
console.log('C 孤儿线');
{
  const body = scanBody({
    scanned: 5,
    counts: { dupLine: 0, noRef: 2, stageOut: 0, capHit: 0, absent: 0 },
    faults: [
      { code: 'no-ref', sub: '', lineKey: 'foreshadow:?', owner: 'foreshadow', detail: '没有编号' },
      { code: 'no-ref', sub: '', lineKey: 'current:?', owner: 'current', detail: '没有编号' }
    ]
  });
  const h = runHandler(healthOf(body));
  a(/孤儿线/.test(h) && /2 条/.test(h), 'C1 孤儿线计数上屏');
  a(h.indexOf('foreshadow:?') >= 0 || /current:\?/.test(h), 'C2 孤儿线逐条点名 lineKey');
  a(/归属不明/.test(h), 'C3 孤儿线明说是「归属不明」（不是「对象不在了」）');
  a(/扫过 5 条线/.test(h), 'C4 扫过几条线上屏');
}

// ===== D 合不上的源 =====
console.log('D 合不上的源');
{
  const body = scanBody({
    scanned: 3,
    counts: { dupLine: 0, noRef: 0, stageOut: 0, capHit: 0, absent: 1 },
    faults: [{ code: 'source-absent', owner: 'threads', detail: 'WA.threads.listView 缺席' }],
    absent: [{ source: 'threads', why: 'WA.threads.listView 缺席' }]
  });
  const h = runHandler(healthOf(body));
  a(/合不上的源/.test(h) && /1 处/.test(h), 'D1 合不上的源计数上屏');
  a(/threads/.test(h) && /listView 缺席/.test(h), 'D2 逐处点名源与理由');
}

// ===== E 其余三类只报数 =====
console.log('E 其余三类');
{
  const body = scanBody({
    scanned: 9,
    counts: { dupLine: 2, noRef: 0, stageOut: 3, capHit: 1, absent: 0 },
    faults: [
      { code: 'dup-line', lineKey: 'threads:t1', owner: 'threads', detail: 'x' },
      { code: 'dup-line', lineKey: 'threads:t1', owner: 'threads', detail: 'x' },
      { code: 'stage-out', sub: 'unlisted', lineKey: 'threads:t2', owner: 'threads', detail: 'x' },
      { code: 'stage-out', sub: 'empty', lineKey: 'threads:t3', owner: 'threads', detail: 'x' },
      { code: 'stage-out', sub: 'unlisted', lineKey: 'threads:t4', owner: 'threads', detail: 'x' },
      { code: 'cap-hit', owner: '', detail: 'x' }
    ]
  });
  const h = runHandler(healthOf(body));
  a(/重复 lineKey 2/.test(h), 'E1 重复只报数');
  a(/阶段词表外 3/.test(h), 'E2 阶段词表外只报数');
  a(/超上限 1/.test(h), 'E3 超上限只报数');
  a(/逐条明细见「底账」页第九段/.test(h), 'E4 明说逐条明细归底账页（本段不重复一遍）');
  a(h.indexOf('threads:t2（stage-out）') < 0, 'E5 本段不逐条列 stage-out（那是底账页的活）');
}

// ===== F 干净 =====
console.log('F 干净');
{
  const h = runHandler(healthOf(scanBody({ scanned: 4 })));
  a(/五类缺陷一条都没有/.test(h), 'F1 干净时明说五类缺陷一条都没有');
  a(/判过之后的证词/.test(h), 'F2 并说明这是判过之后的证词（不是「没看过」）');
}

// ===== G 没判的账本 =====
console.log('G unjudged');
{
  const h = runHandler(healthOf(scanBody({ scanned: 2, unjudged: ['current'] })));
  a(/不归本口判/.test(h) && /current/.test(h), 'G1 点名哪本账不归本口判');
  a(/不造第二份阶段表/.test(h), 'G2 明说不造第二份阶段表');
}

// ===== H 边界自查 =====
console.log('H 边界');
{
  const tp = read(TOOLS_REL);
  const panel = read(PANEL_REL);
  const seg = panel.slice(panel.indexOf('const thdOut = (html) =>'), panel.indexOf('thdOut(html);\n    });') + 24);
  a(/因果锚/.test(seg) && /本段不越界/.test(seg), 'H1 段内明说悬空指针归因果锚、本段不越界');
  a(seg.indexOf('threadMergeGuard') < 0 && seg.indexOf('threadAnchor') < 0,
    'H2 段内不偷偷调 merge-guard / anchor（不越界判悬空）');
  a(/只切「线账健康」的同一份扫描/.test(seg), 'H3 段内明说零新判据');
  // 本段不出现第二份阶段表：一个中文阶段名都不许有
  ['埋下', '还在查', '已结案', '风声起端', '噪点', '候选'].forEach(function (w, i) {
    a(seg.indexOf(w) < 0 && tp.indexOf(w) < 0, 'H' + (4 + i) + ' 源码里没有阶段词：' + w);
  });
}

// ===== I 零写 / 零码 =====
console.log('I 零写');
{
  const panel = read(PANEL_REL);
  const i = panel.indexOf('const thdOut = (html) =>');
  const END = 'thdOut(html);\n    });';
  const seg = panel.slice(i, panel.indexOf(END, i) + END.length);
  a(seg.indexOf('store.transact') < 0 && seg.indexOf('WA.store') < 0, 'I1 段内不碰 store（零写）');
  a(seg.indexOf('.set(') < 0, 'I2 段内无 set 写口');
  a(!/reason:\s*'/.test(seg), 'I3 段内无内联拒收码（码只来自 threadHealth，本段不造）');
  a(seg.indexOf('createElement') < 0 && seg.indexOf('appendChild') < 0, 'I4 段内不建 DOM');
  a(/threadHealth\.scan/.test(seg), 'I5 真读 threadHealth.scan（真读者，不是零读 ns）');
}

// ===== N 负控制（两向）=====
console.log('N 负控制');
{
  const panel = read(PANEL_REL);
  function makeCode(from, to) {
    const n = panel.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 40));
    return panel.split(from).join(to);
  }
  /** 用任意 panel 源码跑一次处理器（与 runHandler 同法，但源码可注入）。 */
  function runWith(panelCode, health) {
    const START = 'const thdOut = (html) =>';
    const END = 'thdOut(html);\n    });';
    const i = panelCode.indexOf(START);
    const j = panelCode.indexOf(END, i);
    const slice = panelCode.slice(i, j + END.length);
    const node = { innerHTML: '' };
    const $ = function () { return node; };
    const esc = function (s) {
      return String(s == null ? '' : s).replace(/[<>&]/g, function (c) {
        return c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;';
      });
    };
    const handlers = {};
    const on = function (sel, fn) { handlers[sel] = fn; };
    const WA = {};
    if (health !== null) WA.threadHealth = health;
    new Function('$', 'esc', 'on', 'WA', slice)($, esc, on, WA);
    handlers['#wa-thd-scan']();
    return node.innerHTML;
  }

  const orphanBody = scanBody({
    scanned: 2,
    counts: { dupLine: 0, noRef: 1, stageOut: 0, capHit: 0, absent: 0 },
    faults: [{ code: 'no-ref', lineKey: 'foreshadow:?', owner: 'foreshadow', detail: 'x' }]
  });
  const orphanCrit = function (code) {
    try { return /归属不明）：1 条/.test(runWith(code, healthOf(orphanBody))); }
    catch (e) { return false; }
  };
  a(orphanCrit(panel) === true, 'N1a 原版：孤儿线 1 条上屏');
  a(orphanCrit(makeCode("pick('no-ref')", "pick('nope')")) === false,
    'N1b 破坏后：孤儿线判据必须红（否则这条判据什么都没看）');

  const notJudgedCrit = function (code) {
    try {
      const h = runWith(code, healthOf({ ok: false, reason: 'index-absent' }));
      return /没判 ≠ 没病/.test(h) && h.indexOf('五类缺陷一条都没有') < 0;
    } catch (e) { return false; }
  };
  a(notJudgedCrit(panel) === true, 'N2a 原版：没判与没病分开说');
  a(notJudgedCrit(makeCode("if (r.ok !== true) { thdOut(", 'if (false) { thdOut(')) === false,
    'N2b 破坏后：没判分支塌了 ⇒ 判据必须红');

  const cleanCrit = function (code) {
    try { return /五类缺陷一条都没有/.test(runWith(code, healthOf(scanBody({ scanned: 1 })))); }
    catch (e) { return false; }
  };
  a(cleanCrit(panel) === true, 'N3a 原版：干净时明说五类缺陷一条都没有');
  a(cleanCrit(makeCode('五类缺陷一条都没有 —— 这是判过之后的证词。', '（略）')) === false,
    'N3b 破坏后：干净证词判据必须红');
}

console.log('\nV40-OP16: ' + (fail ? 'FAIL ' + fail + ' / ' : 'pass（') + pass + (fail ? '' : ' 项）'));
process.exitCode = fail ? 1 : 0;
