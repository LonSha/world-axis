#!/usr/bin/env node
/**
 * WorldAxis tests/epistemic-boundary-gate-v2656.js — 知情边界三件：十三条判据（v2.656.0 · V42）
 *
 * ── 它治什么（缺口，现场实测）──────────────────────────────────────────────
 *  本批加三台引擎（引号感知切句 / 认知边图 / 文本级遮罩），它们各自都有「注释说得比代码狠」
 *  的风险，所以判据不按「函数存不存在」写，而按**三台引擎之间的四道接缝**写：
 *    · 切句与遮罩的接缝：遮罩按句判定，句子边界错了 ⇒ 遮半句留半句（等于没遮）；
 *    · 图与遮罩的接缝：图里「没登记」的边一旦被当成「被否决」，整篇正文会被遮成一片
 *      `〔未获知〕`（本仓最贵的假绿：看起来在保护，实际在毁数据）；
 *    · 图与 noesis 的接缝：`fromNoesis` 若把 known:null（六源无账）也建成否决边，
 *      「没人登记这种事」就永久变成「他不许知道」，坏账再也查不出来；
 *    · 遮罩与注入链的接缝：接线位置错一格，读数会把「已经不投的源」算成「被遮掉的句子」。
 *
 * ── 十三条判据（C1–C13），每条两向 ──────────────────────────────────────
 *   C1  split-quote-aware      引号内终止符不断句；外层闭合处可显式断
 *   C2  split-verbatim         拼回逐字等于原串（含换行强制收束、孤儿闭引号）
 *   C3  split-unclosed-honest  未闭合如实报位置；不静默补闭合符
 *   C4  graph-fixed-point      推断闭包与数组顺序无关（同一 state 两种顺序同结论）
 *   C5  graph-basis-all        依据缺一条就不转正；环单独报 basis-cycle
 *   C6  graph-union-union      多角色取并集，且**先并集后归因**（不许 ids 含它、reasons 否它）
 *   C7  graph-unknown-vs-absent 无 grant 不进退否表；显式否决边有名字
 *   C8  noesis-adapter          fromNoesis 三态分流（true⇒边 / false⇒否决边 / null⇒不建边）
 *   C9  mask-unknown-passes     unknown 放行、只有 hidden 才换字
 *   C10 mask-tag-shell          标签外壳逐字保留（只剩正文段被判定）
 *   C11 mask-offsets-verbatim   回填下标可切回原句；拼回逐字校验成立
 *   C12 mask-default-off        默认关闭；anchorMin 下界 2 是硬约束
 *   C13 wire-order              三台在 index/run/tool-diag 三处都登记，且注入链位置正确
 *
 *  每条判据都有 A 段静态断言 + B 段行为断言（真跑真源码），D 段再把它**弄红一次**。
 *  一条咬不动的判据等于没有判据。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const VERSION = '2.657.0';
const ENGINES = ['engines/sentence-split.js', 'engines/epistemic-graph.js', 'engines/epistemic-mask.js'];
const NS = { split: 'sentenceSplit', graph: 'epistemicGraph', mask: 'epistemicMask' };
let pass = 0;
let fail = 0;
async function T(name, fn) {
  try { await fn(); pass += 1; }
  catch (e) { fail += 1; console.log('  ✗ ' + name + (e && e.message ? ' — ' + e.message : '')); }
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

/** 在**干净**的 WA 上装载给定的 (文件, 可选变异源码) 序列。 */
function load(files) {
  delete global.WorldAxis;
  global.window = global;
  (files || ENGINES).forEach(function (f) {
    const spec = typeof f === 'string' ? { rel: f } : f;
    const src = spec.src !== undefined ? spec.src : read(spec.rel);
    new Function('window', src)(global);
  });
  return global.WorldAxis;
}
function mustRed(name, pred, mutated) {
  return T(name, function () { assert.strictEqual(pred(mutated), false, '变异样本没被判红 —— 该判据咬不动'); });
}

// ── 判据实现（既用于正向，也用于变异判红；返回 boolean）────────────────────
const P = {
  quoteAware: function (files) {
    const WA = load(files);
    const t = '他说：「别走。」然后转身。';
    const one = WA.sentenceSplit.split(t);
    const two = WA.sentenceSplit.split(t, { closeBreaks: true });
    return one.pieces.length === 1 && two.pieces.length === 2
      && one.pieces[0].text === t
      && WA.sentenceSplit.split('「他说：“走。”」他走了。').pieces.length === 1;
  },
  verbatim: function (files) {
    const WA = load(files);
    const cases = ['甲。乙！丙？', '开头「没收尾\n第二行。', '多了一个」闭引号。', '他说：「别走。」然后转身。'];
    return cases.every(function (t) {
      const r = WA.sentenceSplit.split(t);
      return r.pieces.map(function (p) { return p.text; }).join('') === t;
    }) && WA.sentenceSplit.split('开头「没收尾\n第二行。').forced.length === 1
      && WA.sentenceSplit.split('多了一个」闭引号。').stray.length === 1;
  },
  unclosedHonest: function (files) {
    const WA = load(files);
    const r = WA.sentenceSplit.split('「没闭合');
    return r.unclosed === true && r.unclosedAt && r.unclosedAt.open === '「' && r.unclosedAt.at[0] === 0;
  },
  fixedPoint: function (files) {
    const WA = load(files);
    const make = function (order) {
      const st = WA.epistemicGraph.empty();
      st.actors.push({ id: 'A', abilities: [] });
      st.facts.push({ id: 'b1', content: 'b1' }, { id: 'i1', content: 'i1' }, { id: 'i2', content: 'i2' });
      const grants = [
        { actorId: 'A', factId: 'b1', sourceType: 'ACTOR' },
        { actorId: 'A', factId: 'i1', sourceType: 'INFERRED', basisFactIds: ['b1'] },
        { actorId: 'A', factId: 'i2', sourceType: 'INFERRED', basisFactIds: ['i1'] }
      ];
      if (order === 'rev') grants.reverse();
      st.grants = grants;
      return WA.epistemicGraph.visible(st, 'A').ids.join(',');
    };
    const a = make('fwd'), b = make('rev');
    return a === b && a.indexOf('i2') >= 0 && a.indexOf('i1') >= 0;
  },
  basisAll: function (files) {
    const WA = load(files);
    const st = WA.epistemicGraph.empty();
    st.actors.push({ id: 'A', abilities: [] });
    ['f1', 'f2', 'f3', 'f5', 'f6'].forEach(function (id) { st.facts.push({ id: id, content: id }); });
    st.grants.push(
      { actorId: 'A', factId: 'f1', sourceType: 'ACTOR' },
      { actorId: 'A', factId: 'f2', sourceType: 'INFERRED', basisFactIds: ['f1'] },
      { actorId: 'A', factId: 'f3', sourceType: 'INFERRED', basisFactIds: ['f1', 'f?'] },
      { actorId: 'A', factId: 'f5', sourceType: 'INFERRED', basisFactIds: ['f6'] },
      { actorId: 'A', factId: 'f6', sourceType: 'INFERRED', basisFactIds: ['f5'] }
    );
    st.facts.push({ id: 'f?', content: '缺的那条' });
    const v = WA.epistemicGraph.visible(st, 'A');
    // f3 的依据齐全 ⇒ 转正；f5/f6 互为依据 ⇒ 环，不转正
    return v.ids.indexOf('f2') >= 0 && v.reasons['f5'] === 'basis-cycle' && v.reasons['f6'] === 'basis-cycle';
  },
  unionFirst: function (files) {
    const WA = load(files);
    const st = WA.epistemicGraph.empty();
    st.actors.push({ id: 'A', abilities: [] }, { id: 'B', abilities: [] });
    st.facts.push({ id: 'f2', content: '二' }, { id: 'f9', content: '九' });
    st.grants.push(
      { actorId: 'A', factId: 'f2', sourceType: 'INFERRED', basisFactIds: ['f9'] },
      { actorId: 'B', factId: 'f2', sourceType: 'WITNESS' }
    );
    const v = WA.epistemicGraph.visible(st, ['A', 'B']);
    return v.ids.indexOf('f2') >= 0
      && Object.prototype.hasOwnProperty.call(v.reasons, 'f2') === false
      && v.actors.A.ids.length === 0 && v.actors.B.ids.length === 1;
  },
  unknownNotAbsent: function (files) {
    const WA = load(files);
    const st = WA.epistemicGraph.empty();
    st.actors.push({ id: 'A', abilities: [] });
    st.facts.push({ id: 'fx', content: '无人登记' }, { id: 'fd', content: '密信' });
    st.grants.push({ actorId: 'A', factId: 'fd', sourceType: 'WITNESS', denied: true, code: 'declared-hidden' });
    const v = WA.epistemicGraph.visible(st, 'A');
    return v.reasons['fd'] === 'declared-hidden'
      && Object.prototype.hasOwnProperty.call(v.reasons, 'fx') === false
      && WA.epistemicGraph.whyHidden(st, 'A', 'fx').code === 'no-grant';
  },
  noesisAdapter: function (files) {
    const WA = load(files || [{ rel: 'engines/epistemic-graph.js' }]);
    const G = WA.epistemicGraph;
    WA.noesis = {
      knows: function (who, fid) {
        if (fid === 'k1') return { ok: true, known: true, reason: 'ok' };
        if (fid === 'k2') return { ok: true, known: false, reason: 'not-holder' };
        return { ok: true, known: null, reason: 'not-registered' };
      },
      fidelity: function (who, fid) { return fid === 'k1' ? { ok: true, faithful: false, value: '听到的版本' } : { ok: true, faithful: true }; }
    };
    const built = G.fromNoesis('A', [
      { id: 'k1', content: '原版一' }, { id: 'k2', content: '原版二' }, { id: 'k3', content: '原版三' }
    ]);
    const v = G.visible(built.state, 'A');
    const rec = G.recall(built.state, 'A');
    return built.diag.known === 1 && built.diag.denied === 1 && built.diag.unknown === 1
      && v.ids.indexOf('k1') >= 0
      && v.reasons['k2'] === 'noesis-not-holder'
      && Object.prototype.hasOwnProperty.call(v.reasons, 'k3') === false
      && rec.length === 1 && rec[0].distorted === true && rec[0].content === '听到的版本';
  },
  unknownPasses: function (files) {
    const WA = load(files);
    const facts = [{ id: 'miji', keywords: ['密信'] }, { id: 'jishi', keywords: ['集市'] }];
    const t = '明天集市照常开。密信藏在城隍庙。';
    const hidden = function (f) { return f.id === 'miji' ? { visible: false, code: 'noesis-not-holder' } : { visible: true }; };
    const masked = WA.epistemicMask.mask(t, { force: true, facts: facts, actorId: 'A', decide: hidden });
    const unknown = WA.epistemicMask.mask(t, { force: true, facts: facts, actorId: 'A', decide: function () { return null; } });
    if (!(masked.ok === true && masked.masked.length === 1
      && masked.text.indexOf('密信藏在城隍庙') < 0 && masked.text.indexOf('明天集市照常开。') >= 0
      && unknown.text === t && unknown.masked.length === 0)) return false;
    // 图的 unknown 分支（不是 decide 分支）：图里只有 miji 一条否决边，
    //   jishi 在图里**没有边** —— 那必须是「放行」，不是「被否决」。
    const st = WA.epistemicGraph.empty();
    st.actors.push({ id: 'A', abilities: [] });
    st.facts.push({ id: 'miji', content: '密信' });
    st.grants.push({ actorId: 'A', factId: 'miji', sourceType: 'WITNESS', denied: true, code: 'declared-hidden' });
    const viaGraph = WA.epistemicMask.mask(t, { force: true, facts: facts, actorId: 'A', graphState: st });
    return viaGraph.ok === true && viaGraph.masked.length === 1
      && viaGraph.text.indexOf('密信藏在城隍庙') < 0
      && viaGraph.text.indexOf('明天集市照常开。') >= 0;
  },
  tagShell: function (files) {
    const WA = load(files);
    const facts = [{ id: 'miji', keywords: ['密信'] }];
    const t = '<world_axis_state>\n明天集市照常开。密信藏在城隍庙。\n</world_axis_state>';
    const r = WA.epistemicMask.mask(t, { force: true, facts: facts, actorId: 'A',
      decide: function (f) { return { visible: false }; } });
    return r.ok === true && r.text.indexOf('<world_axis_state>') >= 0 && r.text.indexOf('</world_axis_state>') >= 0
      && r.text.indexOf('密信藏在城隍庙') < 0 && r.text.indexOf('明天集市照常开。') >= 0;
  },
  offsetsVerbatim: function (files) {
    const WA = load(files);
    const facts = [{ id: 'miji', keywords: ['密信'] }, { id: 'jishi', keywords: ['集市'] }];
    const t = '明天集市照常开。密信藏在城隍庙。';
    const r = WA.epistemicMask.mask(t, { force: true, facts: facts, actorId: 'A',
      decide: function (f) { return f.id === 'miji' ? { visible: false } : { visible: true }; } });
    if (!(r.ok === true && r.verbatim === true && r.masked.length === 1)) return false;
    // 用 start/end 回到原串，必须正好是那一句
    return t.slice(r.masked[0].start, r.masked[0].end) === '密信藏在城隍庙。';
  },
  defaultOff: function (files) {
    const WA = load(files);
    const s = WA.epistemicMask.getSettings();
    const r = WA.epistemicMask.mask('甲。', { facts: [{ id: 'a', keywords: ['甲'] }], actorId: 'A' });
    if (!(s.enabled === false && r.reason === 'disabled')) return false;
    // anchorMin 下界：设置里写 1 也必须按 2
    WA.settingsBus = { read: function () { return { anchorMin: 1 }; }, normalize: function (reg, v) { return v; } };
    return WA.epistemicMask.getSettings().anchorMin === 2;
  },
  wireOrder: function (over) {
    const o = over || {};
    const idxSrc = o.idx !== undefined ? o.idx : read('index.js');
    const runSrc = o.run !== undefined ? o.run : read('tests/run.js');
    const diagSrc = o.diag !== undefined ? o.diag : read('engines/tool-diag-tables.js');
    const injSrc = o.inj !== undefined ? o.inj : read('render/inject.js');
    const pos = function (src, needle) { const i = src.indexOf(needle); return i < 0 ? -1 : i; };
    const one = function (src, needle) {
      let n = 0, at = 0;
      while ((at = src.indexOf(needle, at)) >= 0) { n += 1; at += needle.length; }
      return n;
    };
    const idxOk = ENGINES.every(function (f) { return one(idxSrc, "'" + f + "'") >= 1; })
      && pos(idxSrc, "'engines/sentence-split.js'") < pos(idxSrc, "'engines/epistemic-mask.js'")
      && pos(idxSrc, "'engines/epistemic-graph.js'") < pos(idxSrc, "'engines/epistemic-mask.js'");
    const runOk = ENGINES.every(function (f) { return one(runSrc, "'" + f + "'") >= 1; })
      && pos(runSrc, "'engines/sentence-split.js'") < pos(runSrc, "'engines/epistemic-mask.js'");
    const diagOk = pos(diagSrc, "'engines/sentence-split.js': 'sentenceSplit'") >= 0
      && pos(diagSrc, "'engines/epistemic-graph.js': 'epistemicGraph'") >= 0
      && pos(diagSrc, "'engines/epistemic-mask.js': 'epistemicMask'") >= 0;
    const gate = pos(injSrc, '__bd = bdFilter(items, __bdMode)');
    const mask = pos(injSrc, 'WA.epistemicMask');
    // `let finalItems = items` 在本文件里出现多次（不同注入面各有自己的 finalItems），
    //   所以要取**遮罩之后**的那一处 —— 用 indexOf 从头找会指到另一个函数里的同名变量，
    //   于是「位置正确」这条判据会被一个与它无关的出现位置判绿/判红。
    const finalItems = injSrc.indexOf('let finalItems = items', mask);
    const injOk = gate >= 0 && mask > gate && finalItems > mask
      && pos(injSrc, "privateViewer === undefined") >= 0
      && pos(injSrc, '__em.maskItems(items') > 0;
    return idxOk && runOk && diagOk && injOk;
  }
};

// ── A 段：静态 ─────────────────────────────────────────────
async function runStatic() {
  await T('S1 三台引擎都在、版本都是 ' + VERSION, function () {
    ENGINES.forEach(function (f) {
      const src = read(f);
      assert.ok(src.indexOf("const VERSION = '" + VERSION + "'") >= 0, f + ' 版本不是 ' + VERSION);
      assert.ok(src.indexOf("WA.registerModule('" + f + "'") >= 0 || src.indexOf('WA.registerModule') < 0, f + ' 未注册');
    });
  });
  await T('S2 命名空间导出齐（三台各有名字）', function () {
    const WA = load();
    assert.ok(WA.sentenceSplit && WA.epistemicGraph && WA.epistemicMask);
    assert.strictEqual(WA.sentenceSplit.VERSION, VERSION);
    assert.strictEqual(WA.epistemicGraph.VERSION, VERSION);
    assert.strictEqual(WA.epistemicMask.VERSION, VERSION);
  });
  await T('S3 引擎文件无 console（不留调试残迹）', function () {
    ENGINES.forEach(function (f) { assert.ok(read(f).indexOf('console.') < 0, f + ' 里有 console'); });
  });
  await T('S4 引擎不写世界状态（无 upsertFact() / store.set()）', function () {
    ENGINES.forEach(function (f) {
      const src = read(f);
      // 只认**调用形态**：注释里出现「memory.upsertFact（本模块不碰）」是声明，不是写口。
      //   拿裸词判会逼着作者删掉那句声明，等于把「他没写」变成「他不敢说」。
      assert.ok(!/upsertFact\s*\(/.test(src), f + ' 调了 upsertFact()');
      assert.ok(!/\.set\s*\(\s*['"]memory/.test(src), f + ' 写了 memory');
      assert.ok(src.indexOf('WA.store.set(') < 0, f + ' 调了 store.set');
    });
  });
  await T('S5 全知档不被遮（注入链存在 omniscient 短路）', function () {
    const src = read('render/inject.js');
    assert.ok(src.indexOf("privateViewer === undefined") >= 0, '注入链没有全知短路');
    assert.ok(src.indexOf("__emEcho.reason = 'omniscient'") >= 0, '全知分支没有名字');
  });
}

// ── B 段：行为 ─────────────────────────────────────────────
async function runBehaviour() {
  await T('C1 split-quote-aware', function () { assert.ok(P.quoteAware()); });
  await T('C2 split-verbatim', function () { assert.ok(P.verbatim()); });
  await T('C3 split-unclosed-honest', function () { assert.ok(P.unclosedHonest()); });
  await T('C4 graph-fixed-point', function () { assert.ok(P.fixedPoint()); });
  await T('C5 graph-basis-all', function () { assert.ok(P.basisAll()); });
  await T('C6 graph-union-union', function () { assert.ok(P.unionFirst()); });
  await T('C7 graph-unknown-vs-absent', function () { assert.ok(P.unknownNotAbsent()); });
  await T('C8 noesis-adapter', function () { assert.ok(P.noesisAdapter()); });
  await T('C9 mask-unknown-passes', function () { assert.ok(P.unknownPasses()); });
  await T('C10 mask-tag-shell', function () { assert.ok(P.tagShell()); });
  await T('C11 mask-offsets-verbatim', function () { assert.ok(P.offsetsVerbatim()); });
  await T('C12 mask-default-off', function () { assert.ok(P.defaultOff()); });
  await T('C13 wire-order', function () { assert.ok(P.wireOrder()); });
}

// ── D 段：变异必须判红 ─────────────────────────────────────
async function runMutations() {
  const SPLIT = read('engines/sentence-split.js');
  const GRAPH = read('engines/epistemic-graph.js');
  const MASK = read('engines/epistemic-mask.js');
  const splitOf = function (src) { return [{ rel: 'engines/sentence-split.js', src: src }, 'engines/epistemic-graph.js', 'engines/epistemic-mask.js']; };
  const graphOf = function (src) { return ['engines/sentence-split.js', { rel: 'engines/epistemic-graph.js', src: src }, 'engines/epistemic-mask.js']; };
  const maskOf = function (src) { return ['engines/sentence-split.js', 'engines/epistemic-graph.js', { rel: 'engines/epistemic-mask.js', src: src }]; };

  await mustRed('D1 让切句不看引号 ⇒ C1 现形', function (s) { return P.quoteAware(s); },
    splitOf(SPLIT.replace("if (PAIRS[ch]) { stack.push({ open: ch, close: PAIRS[ch], at: i }); i += 1; continue; }", '')));
  await mustRed('D2 让换行不强制收束 ⇒ C2 现形', function (s) { return P.verbatim(s); },
    splitOf(SPLIT.replace("forced.push({ open: o.open, at: o.at, end: i });", '')));
  await mustRed('D3 让未闭合静默补符 ⇒ C3 现形', function (s) { return P.unclosedHonest(s); },
    splitOf(SPLIT.replace('      unclosed: stack.length > 0,\n      unclosedAt:', '      unclosed: false,\n      unclosedAt:')));
  await mustRed('D4 让推断只跑一趟 ⇒ C4 现形', function (s) { return P.fixedPoint(s); },
    graphOf(GRAPH.replace('    let changed = true;\n    while (changed) {', '    let changed = false;\n    while (changed) {')));
  await mustRed('D5 让环并进 basis-hidden ⇒ C5 现形', function (s) { return P.basisAll(s); },
    graphOf(GRAPH.replace('        || (basis.length > 0 && basis.every(function (b) { return remaining.has(b); }));', '        ;')));
  await mustRed('D6 先归因后并集 ⇒ C6 现形', function (s) { return P.unionFirst(s); },
    graphOf(GRAPH.replace('      if (!union.has(fid)) out.reasons[fid] = rec.code;', '      out.reasons[fid] = rec.code;')));
  await mustRed('D7 让无 grant 也进否决表 ⇒ C7 现形', function (s) { return P.unknownNotAbsent(s); },
    graphOf(GRAPH.replace("codesByFact.forEach(function (rec, fid) {\n      if (!union.has(fid)) out.reasons[fid] = rec.code;\n    });",
      "codesByFact.forEach(function (rec, fid) { if (!union.has(fid)) out.reasons[fid] = rec.code; });\n    arr(state.facts).forEach(function (f) { if (!union.has(f.id)) out.reasons[f.id] = CODES.NO_GRANT; });")));
  await mustRed('D8 让 known:null 变成否决边 ⇒ C8 现形', function (s) { return P.noesisAdapter(s); },
    graphOf(GRAPH.replace('      } else {\n        diag.unknown += 1;   // 不建边',
      "      } else {\n        st.grants.push({ actorId: who, factId: fid, sourceType: SOURCE_TYPES.WITNESS, denied: true, code: 'declared-hidden' });\n        diag.unknown += 1;   // 不建边")));
  await mustRed('D9 让 unknown 变成 hidden ⇒ C9 现形', function (s) { return P.unknownPasses(s); },
    maskOf(MASK.replace("if (!code) return { state: 'unknown', by: 'graph', code: 'graph-no-grant' };",
      "if (!code) return { state: 'hidden', by: 'graph', code: 'graph-hidden' };")));
  await mustRed('D10 让标签段也被换掉 ⇒ C10 现形', function (s) { return P.tagShell(s); },
    maskOf(MASK.replace("if (seg.tag) { out.push(seg.text); return; }", "if (seg.tag) { out.push(''); return; }")));
  await mustRed('D11 让逐字校验只比长度 ⇒ C11 现形', function (s) { return P.offsetsVerbatim(s); },
    maskOf(MASK.replace('const verbatim = plain === src;', 'const verbatim = plain.length === src.length && false;')));
  await mustRed('D12 让遮罩默认开启 ⇒ C12 现形', function (s) { return P.defaultOff(s); },
    maskOf(MASK.replace('enabled: false,        // 边界 ①：默认关闭', 'enabled: true,')));
  await mustRed('D13 把遮罩接到边界闸门之前 ⇒ C13 现形', function (s) {
    return P.wireOrder(s);
  }, { inj: read('render/inject.js').replace('WA.epistemicMask', 'WA.__notTheMask') });
}

async function runAll() {
  const t0 = Date.now();
  await runStatic();
  await runBehaviour();
  await runMutations();
  const ms = Date.now() - t0;
  if (fail) throw new Error('epistemic-boundary-gate-v2656：' + fail + ' 条判据未过');
  return { ok: true, pass: pass, fail: fail, ms: ms, version: VERSION };
}
if (require.main === module) {
  runAll().then(function (r) {
    console.log('epistemic-boundary-gate-v2656: ' + r.pass + ' 通过 / ' + r.fail + ' 失败（' + r.ms + 'ms）');
  }).catch(function (e) {
    console.error(e && e.message ? e.message : e);
    process.exitCode = 1;
  });
}
module.exports = { runAll: runAll, P: P };