#!/usr/bin/env node
// WorldAxis tests/v37-op18-v2649.js (v2.649.0) — OPV37-18 空态与引导 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   手札二十四页，空着的时候一律印「暂无」。玩家看到「暂无」只能得出一个结论：
//   坏了。而真相通常有三种，长相完全一样：
//     ① 本来就没到（还没认识人 / 还没挣到钱）—— 该等；
//     ② 得先做点什么（得先问一句 / 得先答应谁）—— 该动；
//     ③ 真的接错了（引擎没装载）—— 该找开发者。
//   四处假绿都能骗过读源码：
//     ① **只写了几页**：24 页里补了 5 页，剩下 19 页照旧「暂无」；
//     ② **文案是空的 / 一句话顶十页**：「暂无」换了个说法，还是没告诉玩家怎么才会有；
//     ③ **把开发者的诊断抄给玩家**：引导句里写「engines/xxx.js 未装载」——
//        玩家读不懂，只会以为自己弄坏了什么；
//     ④ **有东西的页也贴引导**：页面塞满了还补一句「这里该有什么」，纯噪音。
//   本锁对四面各咬一条，并且**真装载 ui/journal.js + 真 mini-DOM + 真点页签**渲染。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：表存在 / 取句函数 / render 接了一行 / 有「只补空态」的判据 / 有术语黑名单。
//   D 页面行为：24 页键集合与 PAGES 逐字相等、每句够长、每句不含内部术语、
//               真空态页真出现引导、有内容的页不出现。
//   N 负控制：缺一页 / 塞内部术语 / 去掉空态判断。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const J_REL = 'ui/journal.js';
const J = fs.readFileSync(path.join(BASE, J_REL), 'utf8');
console.log('=== v37-op18-v2649: OPV37-18 空态与引导 ===');

// ── 表与页签的真源（都从源码里读，不抄第二份）──────────────
function keysOf(block) {
  const out = [];
  const re = /^\s{4}([a-z][\w]*): '/gm;
  let m; while ((m = re.exec(block))) out.push(m[1]);
  return out;
}
const G0 = J.indexOf('const EMPTY_GUIDE = {');
const G1 = J.indexOf('const GUIDE_INTERNAL =');
const GBLK = (G0 >= 0 && G1 > G0) ? J.slice(G0, G1) : '';
const GUIDE_KEYS = keysOf(GBLK);
const P0 = J.indexOf('const PAGES = {');
const P1 = J.indexOf('\n', P0);
const PBLK = (P0 >= 0 && P1 > P0) ? J.slice(P0, P1) : '';
const PAGE_KEYS = (PBLK.match(/([a-z][\w]*):\s*page/g) || []).map(function (s) { return s.split(':')[0]; });
const ENTRIES = {};
(GBLK.match(/^\s{4}([a-z][\w]*): '([^']*)'/gm) || []).forEach(function (line) {
  const m = line.match(/^\s{4}([a-z][\w]*): '([^']*)'/);
  if (m) ENTRIES[m[1]] = m[2];
});

// ── A 装载面 ────────────────────────────────────────────────────
a(G0 >= 0 && G1 > G0 && GBLK.length > 300, 'A1: ui/journal.js 里有 EMPTY_GUIDE 表（不是散在各页里的一句话）');
a(J.indexOf('function emptyGuide(') >= 0, 'A2: 有「取这一页的引导句」的函数');
a(J.indexOf("+ (allHit ? '' : emptyGuide(pref.tab))") >= 0,
  'A3: 引导句接在 `empty()` 里（一处生效，24 页只要走 empty 就都带上）');
a(J.indexOf('const empty = t =>') >= 0
  && J.indexOf("+ (allHit ? '' : emptyGuide(pref.tab))") > J.indexOf('const empty = t =>')
  && J.indexOf("+ (allHit ? '' : emptyGuide(pref.tab))") < J.indexOf('function emptyGuide('),
  'A4: 接的正是空态出口（不是页面尾部硬拼一行）');
a(J.indexOf('const GUIDE_INTERNAL = [') >= 0 && GBLK.indexOf('engines/') < 0,
  'A5: 有内部术语黑名单，且表里一句都不含（表本身先自查一次）');
a(J.indexOf("allHit ? '' : emptyGuide") >= 0,
  'A6: 搜索结果不补引导（搜索空结果是「没搜到」，不是「这一页还没东西」）');

// ── D 页面行为 ──────────────────────────────────────────────────
a(PAGE_KEYS.length === 24, 'D1a: 手札页签真源是 24 页（实 ' + PAGE_KEYS.length + '）');
a(GUIDE_KEYS.length === PAGE_KEYS.length && PAGE_KEYS.every(function (k) { return GUIDE_KEYS.indexOf(k) >= 0; }),
  'D1b: 引导表键集合与 24 页逐字相等（缺一即红；实 ' + GUIDE_KEYS.length + '/' + PAGE_KEYS.length + '）');
const tooShort = Object.keys(ENTRIES).filter(function (k) { return String(ENTRIES[k]).length < 12; });
a(tooShort.length === 0, 'D2a: 每一句都够长（<12 字的：' + (tooShort.join(',') || '无') + '）');
// 「怎么才会有」的判据：每句都必须带「才会 / 就会」这个语式（文案统一成这一式，
//   判据才咬得住；否则「一句话说得像那么回事」和「真说清了怎么才会有」无法分辨）。
const noHow = Object.keys(ENTRIES).filter(function (k) { return !/才会|就会/.test(ENTRIES[k]); });
a(noHow.length === 0, 'D2b: 每一句都说到「怎么才会有」（缺：' + (noHow.join(',') || '无') + '）');
const BAN = ['engines/', '.js', 'WA.', 'ns', '未装载', 'store'];
const dirty = Object.keys(ENTRIES).filter(function (k) {
  return BAN.some(function (w) { return String(ENTRIES[k]).indexOf(w) >= 0; });
});
a(dirty.length === 0, 'D3: 没有一句把开发者的诊断抄给玩家（脏：' + (dirty.join(',') || '无') + '）');

// ── 真渲染（真 ui/journal.js + 真 mini-DOM + 真点页签）────────────
function mkEnv(srcOverride) {
  try { if (global.localStorage && global.localStorage.clear) global.localStorage.clear(); } catch (e) { }
  const ov = srcOverride ? { srcOverride: srcOverride } : {};
  const env = gate.fresh(ov);
  env.WA.store.init();
  try { if (global.localStorage && global.localStorage.clear) global.localStorage.clear(); } catch (e) { }
  const dom = env.dom;
  if (typeof dom.createDocumentFragment !== 'function') {
    dom.createDocumentFragment = function () { return dom.createElement('div'); };
  }
  const proto = Object.getPrototypeOf(dom.createElement('div'));
  if (proto && typeof proto.prepend !== 'function') {
    proto.prepend = function (x) {
      if (typeof this.insertBefore === 'function') { try { this.insertBefore(x, this.firstChild || null); return; } catch (e) { } }
      if (typeof this.appendChild === 'function') this.appendChild(x);
    };
  }
  const orbEl = dom.getElementById('wa-orb');
  if (orbEl && typeof orbEl.toggleAttribute !== 'function') orbEl.toggleAttribute = function () { };
  env.WA.mainDoc = dom;
  env.WA.mainWin = { SillyTavern: { getContext: function () { return { name1: '你' }; } } };
  const src = (srcOverride && srcOverride[J_REL]) ? srcOverride[J_REL] : J;
  const ctx = {
    window: { WorldAxis: env.WA }, document: dom, console: console,
    setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
    Date: Date, JSON: JSON, Math: Math, String: String, Object: Object, Array: Array, RegExp: RegExp,
    Number: Number, Boolean: Boolean, Error: Error, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
    MutationObserver: undefined
  };
  vm.runInNewContext(src, ctx, { filename: 'journal.js' });
  env.WA.journal.open(true);
  env.root = dom.getElementById('wa-journal');
  return env;
}
require(path.join(BASE, 'tests/mock.js'));
const gate = require(path.join(BASE, 'tests/ui-gate-sync.js'));
function goPage(env, id) {
  const btn = env.root ? env.root.querySelector('[data-tab="' + id + '"]') : null;
  if (!btn) return '';
  if (typeof btn.closest !== 'function') btn.closest = function () { return btn; };
  env.root.dispatchEvent({ type: 'click', target: btn, preventDefault: function () { } });
  const body = env.root.querySelector('.wj-body');
  return String((body && body.innerHTML) || '');
}
{
  const env = mkEnv(null);
  const h = goPage(env, 'act');
  a(h.indexOf('data-wj-guide="act"') >= 0, 'D4a: 「行动」页空着时真跳出这一页的引导句（真 DOM）');
  a(h.indexOf(ENTRIES.act) >= 0 || h.indexOf(String(ENTRIES.act).replace(/&/g, '&amp;')) >= 0,
    'D4b: 跳出来的就是表里那一句（不是别处的通用话）');
  // 逐页扫一遍：空态页各自跳**自己那一页**的引导（串页 = 表接错了页签）。
  let shown = 0, crossed = 0;
  PAGE_KEYS.forEach(function (k) {
    const hh = goPage(env, k);
    if (hh.indexOf('wj-guide') < 0) return;
    shown++;
    if (hh.indexOf('data-wj-guide="' + k + '"') < 0) crossed++;
  });
  a(shown >= 3 && crossed === 0,
    'D4c: 空态页各自跳自己那一页的引导（实 ' + shown + ' 页跳了，串页 ' + crossed + '）');
}
{
  // 有内容的页不补：给「人物」页种一个联系人，页面有列表 ⇒ 不该出现引导
  const env2 = mkEnv(null);
  env2.WA.store.transact(function (d) {
    d.people = d.people || {};
    d.people['p_阿吉'] = { id: 'p_阿吉', name: '阿吉', bond: 30 };
  }, 'v37op18:seed');
  const h = goPage(env2, 'people');
  a(h.indexOf('wj-guide') < 0, 'D5: 有东西的页不补引导（补了是噪音）');

  // 搜索时不补（结果是另一回事）
  const env3 = mkEnv(null);
  const input = env3.root.querySelector('[data-wj="findall"]');
  if (input) {
    input.value = '绝不存在的词';
    env3.root.dispatchEvent({ type: 'input', target: input });
    const body = env3.root.querySelector('.wj-body');
    const hh = String((body && body.innerHTML) || '');
    a(hh.indexOf('wj-guide') < 0, 'D6: 搜索结果页不补引导（搜索不是空态）');
  } else { a(false, 'D6: 找不到搜索框（夹具失效）'); }
}

// ── N 负控制 ───────────────────────────────────────────────────
function broken(oldS, newS, tag) {
  if (J.indexOf(oldS) < 0) { a(false, tag + ': 破坏点没找到（负控制本身无效）'); return null; }
  const ov = {}; ov[J_REL] = J.replace(oldS, newS);
  return { ov: ov };
}
// N1 缺一页 ⇒ D1b 红
{
  const b = broken("    stitch: '还没有可编的线。", "    __gone: '还没有可编的线。", 'N1');
  if (b) {
    const g0 = b.ov[J_REL].indexOf('const EMPTY_GUIDE = {');
    const g1 = b.ov[J_REL].indexOf('const GUIDE_INTERNAL =');
    const gk = keysOf(b.ov[J_REL].slice(g0, g1));
    a(gk.indexOf('stitch') < 0, 'N1: 破坏「某一页的引导」⇒ 表键集合不再等于 24 页（D1b 确实咬得住）');
  }
}
// N2 塞内部术语 ⇒ D3 红
{
  const b = broken("    ledger: '账上还没有进出。", "    ledger: 'engines/ledger.js 未装载。", 'N2');
  if (b) {
    const bb = String(b.ov[J_REL]);
    const q0 = bb.indexOf('const EMPTY_GUIDE = {');
    const q1 = bb.indexOf('const GUIDE_INTERNAL =');
    const t = bb.slice(q0, q1).match(/ledger: '([^']*)'/);
    a(!!t && BAN.some(function (w) { return t[1].indexOf(w) >= 0; }),
      'N2: 破坏「禁内部术语」⇒ 那句话里出现了引擎文件名（D3 确实咬得住）');
  }
}
// N3 去掉空态判断（总是追加）⇒ D5 红
{
  const b = broken("(allHit ? '' : emptyGuide(pref.tab))", "emptyGuide(pref.tab)", 'N3');
  if (b) {
    const env = mkEnv(b.ov);
    const input = env.root.querySelector('[data-wj="findall"]');
    let hh = '';
    if (input) {
      input.value = '绝不存在的词';
      env.root.dispatchEvent({ type: 'input', target: input });
      const body = env.root.querySelector('.wj-body');
      hh = String((body && body.innerHTML) || '');
    }
    a(hh.indexOf('wj-guide') >= 0, 'N3: 破坏「搜索不补」⇒ 搜索空结果页也贴上引导（D6 确实咬得住）');
  }
}

console.log('\n=== v37-op18-v2649: ' + pass + '/' + (pass + fail) + ' ===');
process.exit(fail ? 1 : 0);