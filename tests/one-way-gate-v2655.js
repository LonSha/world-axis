'use strict';
/**
 * WorldAxis tests/one-way-gate-v2655.js (v2.655.0 / V41) — 单向边界三把锁
 *
 * 锁什么：**正文 → 插件 只读；插件 → 正文 只有一个口，且那个口受玩家开关控制。**
 *   这条边界此前是本仓最像「已实现」的一条不变量 —— 全仓 grep 出来确实没有改正文的代码，
 *   但那是**今天没写**，不是**写不进来**。本节把它变成能咬人的判据。
 *
 * 四段：
 *   A 静态（生产面）：无改正文 / 无插楼 / 无代笔；setExtensionPrompt 唯一道；闸门位置。
 *   B 行为（真源码 eval）：三档过滤、no-supply、默认档、off 清槽。
 *   C 契约：echo 三字段 / 档位枚举 ↔ UI 选项 / UI_BINDINGS 登记 / 保存出口。
 *   D 负控制：五个变异各喂一个**该被判红**的样本，五条判据必须红。
 *     —— 只有单向通过的判据等于没有判据（本仓 v2.603.0 起的既有口径）。
 *
 * 为什么闸门位置要用**行号判据**而不是「源码里出现过」：闸门放在 `let finalItems = items`
 *   之后、或放在 `c.setExtensionPrompt('WorldAxis', combined…)` 之后，字符串一样能搜到，
 *   但那一批 items 已经绕过开关送进宿主了 —— 这正是「假绿」的标准形态，故 D1 专门喂这个变异。
 *
 * 为什么 B 段 eval 真源码而不是照抄一份逻辑：抄一份之后，源码改了而抄本不改，本节永远绿。
 *   做法是从 render/inject.js 里**切出 `bdFilter` 的真字节**再执行，抄本不存在。
 */
function runAll() {
  const assert = require('assert');
  const fs = require('fs');
  const path = require('path');
  const BASE = path.join(__dirname, '..');
  let pass = 0, fail = 0;
  function T(name, fn) {
    try { fn(); pass++; }
    catch (e) { fail++; console.log('✗ ' + name + ' — ' + (e && e.message ? e.message : e)); }
  }

  // ── 工具：读生产面源码（engines / ui / render / core） ────────────────────
  const PROD_DIRS = ['engines', 'ui', 'render', 'core'];
  function walk(dir, acc) {
    if (!fs.existsSync(dir)) return acc;
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, acc);
      else if (e.name.endsWith('.js')) acc[p] = fs.readFileSync(p, 'utf8');
    });
    return acc;
  }
  function loadProd() {
    const map = {};
    PROD_DIRS.forEach(function (d) { walk(path.join(BASE, d), map); });
    return map;
  }
  // 剥注释：engines/inject-channel.js 在**头注里**声明「不调用 setExtensionPrompt」，
  //   不剥注释的话它会被当成第二个写点（本仓 v2.655.0 实测的第一次假红）。
  function stripComments(s) {
    return String(s).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  }
  const rel = p => p.replace(BASE + path.sep, '').replace(/\\/g, '/');

  // ── A 段：静态判据（写成纯函数，D 段要用它咬变异） ───────────────────────
  const CHAT_WRITE = /setMessages\s*\(|chat\s*\[[^\]]*\]\s*\.mes\s*=|addOneMessage\s*\(|createMessage\s*\(|generateQuietPrompt\s*\(|generateRaw\s*\(/;
  function chatWriteOffenders(map) {
    return Object.keys(map).filter(function (p) { return CHAT_WRITE.test(stripComments(map[p])); }).map(rel);
  }
  function setExtProducers(map) {
    return Object.keys(map).filter(function (p) { return /setExtensionPrompt\s*\(/.test(stripComments(map[p])); }).map(rel);
  }
  const INJECT = path.join(BASE, 'render/inject.js');
  function gateOrder(src) {
    return {
      filter: src.indexOf('const __bd = bdFilter(items, __bdMode);'),
      finalItems: src.indexOf('let finalItems = items;'),
      main: src.indexOf("c.setExtensionPrompt('WorldAxis', combined, 1, 0, false);")
    };
  }
  function orderOk(src) {
    const g = gateOrder(src);
    return g.filter > 0 && g.finalItems > 0 && g.main > 0 && g.filter < g.finalItems && g.finalItems < g.main;
  }
  const HINT_EXPECT = ['长线伏笔', '因果结算', '暗线阶梯', '该来的事', '说好的事', '悬念簿'];
  function hintLabels(src) {
    const m = src.match(/const BD_HINT_LABELS = \[([^\]]*)\];/);
    if (!m) return [];
    return m[1].split(',').map(function (x) { return x.trim().replace(/^'|'$/g, ''); }).filter(Boolean);
  }
  function hintOk(src) {
    const got = hintLabels(src);
    if (got.join('|') !== HINT_EXPECT.join('|')) return false;
    // 每一条都必须在本文件里**真有生产点**（`source: 'X'`），否则就是「登记了却永不生效」。
    return got.every(function (l) { return src.indexOf("source: '" + l + "'") > 0; });
  }
  const defaultOk = src => /const BD_DEFAULT = 'facts';/.test(src);
  const modesOk = src => /const BD_MODES = \['off', 'facts', 'facts\+hints'\];/.test(src);
  const clearOk = src => /if \(__bdMode === 'off'\) \{[\s\S]{0,240}bdClearLanded\(c\)/.test(src);
  const echoOk = src => /boundaryEcho\(\) \{ return \{ mode: __bdEcho\.mode, supplied: __bdEcho\.supplied\.slice\(\)/.test(src);

  const PROD = loadProd();
  const SRC = fs.readFileSync(INJECT, 'utf8');

  T('A1 生产面零改正文 / 零插楼 / 零代笔', function () {
    const bad = chatWriteOffenders(PROD);
    assert.deepStrictEqual(bad, [], '生产面出现越界写点：' + bad.join(', '));
  });
  T('A2 setExtensionPrompt 唯一生产道 = render/inject.js', function () {
    const got = setExtProducers(PROD);
    assert.deepStrictEqual(got, ['render/inject.js'], '写提示的道不止一处：' + got.join(', '));
  });
  T('A3 闸门位置：全部 items 之后、finalItems 之前、主写入之前', function () {
    const g = gateOrder(SRC);
    assert(orderOk(SRC), '闸门顺序不成立（filter@' + g.filter + ' finalItems@' + g.finalItems + ' main@' + g.main + '）');
  });
  T('A4 off 档显式清槽（不是 early-return）', function () { assert(clearOk(SRC), 'off 档没有 bdClearLanded(c)'); });
  T('A5 默认档 = facts（默认关会让玩家以为插件坏了）', function () { assert(defaultOk(SRC), 'BD_DEFAULT 不是 facts'); });
  T('A6 档位枚举三态', function () { assert(modesOk(SRC), 'BD_MODES 不是 off/facts/facts+hints'); });
  T('A7 hint 清单六个标签逐一有生产点', function () { assert(hintOk(SRC), 'hint 清单与生产点不一致：' + hintLabels(SRC).join('/')); });

  // ── B 段：行为（切真源码执行，不存在抄本） ──────────────────────────────
  function makeFilter(src) {
    const a = src.indexOf('function bdFilter');
    const b = src.indexOf('function bdClearLanded');
    assert(a > 0 && b > a, '切不出 bdFilter 源码（锚点被改？）');
    const body = src.slice(a, b);
    const labels = hintLabels(src);
    return new Function('BD_HINT_LABELS', body + '\nreturn bdFilter;')(labels);
  }
  const SAMPLE = [
    { source: '世界状态', content: 'x' },
    { source: '人物生活', content: 'y' },
    { source: '长线伏笔', content: 'z' },
    { source: '悬念簿', content: 'w' }
  ];
  const filter = makeFilter(SRC);

  T('B1 facts：投事实、抑「尚未发生」', function () {
    const r = filter(SAMPLE, 'facts');
    assert.deepStrictEqual(r.supplied, ['世界状态', '人物生活']);
    assert.deepStrictEqual(r.suppressed.map(x => x.source + ':' + x.why), ['长线伏笔:hint-in-facts', '悬念簿:hint-in-facts']);
  });
  T('B2 facts+hints：全投', function () {
    const r = filter(SAMPLE, 'facts+hints');
    assert.strictEqual(r.items.length, 4);
    assert.strictEqual(r.suppressed.length, 0);
  });
  T('B3 off：一条不投，且理由逐条可查', function () {
    const r = filter(SAMPLE, 'off');
    assert.strictEqual(r.items.length, 0);
    assert.deepStrictEqual(r.suppressed.map(x => x.why), ['mode-off', 'mode-off', 'mode-off', 'mode-off']);
  });
  T('B4 账本自标 no-supply：最高档也不投它', function () {
    // no-supply 是**账本侧标记**（it.noSupply === true），不是玩家逐条编辑的名单 ——
    //   本仓有 180 个源，让玩家手写标签去禁投等于不给这个功能。
    const marked = SAMPLE.map(function (x) { return Object.assign({}, x); });
    marked[0].noSupply = true;
    const r = filter(marked, 'facts+hints');
    assert.deepStrictEqual(r.supplied, ['人物生活', '长线伏笔', '悬念簿']);
    assert.deepStrictEqual(r.suppressed, [{ source: '世界状态', why: 'no-supply' }]);
  });
  T('B5 空/脏入参不抛', function () {
    assert.strictEqual(filter(null, 'facts').items.length, 0);
    assert.strictEqual(filter([null, undefined, {}], 'facts').items.length, 3);
  });

  // ── C 段：契约与接线 ──────────────────────────────────────────────────
  T('C1 echo 三字段齐（mode / supplied / suppressed / cleared）', function () { assert(echoOk(SRC), 'boundaryEcho 结构变了'); });
  T('C2 设置页四个控件字面量在源码里（H2 采集面看得见）', function () {
    const s = fs.readFileSync(path.join(BASE, 'ui/settings.js'), 'utf8');
    ['wa-bd-mode', 'wa-bd-save', 'wa-bd-out', 'wa-bd-echo'].forEach(function (id) {
      assert(s.indexOf('id="' + id + '"') > 0, '缺控件 ' + id);
    });
  });
  T('C3 UI_BINDINGS 已登记四个控件（无僵尸条目）', function () {
    const t = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
    ['wa-bd-mode', 'wa-bd-save', 'wa-bd-out', 'wa-bd-echo'].forEach(function (id) {
      assert(t.indexOf("'" + id + "'") > 0, 'UI_BINDINGS 缺 ' + id);
    });
  });
  T('C4 保存出口真的接了 setBoundaryMode', function () {
    const s = fs.readFileSync(path.join(BASE, 'ui/settings.js'), 'utf8');
    assert(/bdSave\.onclick/.test(s) && /WA\.render\.setBoundaryMode\(/.test(s), '保存按钮没接 setBoundaryMode');
  });

  // ── D 段：负控制（每条都必须被判红） ──────────────────────────────────
  function mustRed(name, green, mutated) {
    T(name, function () { assert.strictEqual(green(mutated), false, '变异样本没被判红 —— 该判据咬不动'); });
  }
  mustRed('D1 闸门挪到 finalItems 之后必须判红', orderOk,
    (function () {
      const line = 'const __bd = bdFilter(items, __bdMode);';
      const i = SRC.indexOf(line);
      const stripped = SRC.slice(0, i) + SRC.slice(i + line.length);
      return stripped.replace('let finalItems = items;', 'let finalItems = items;\n      ' + line);
    })());
  mustRed('D2 默认档改成 off 必须判红', defaultOk, SRC.replace("const BD_DEFAULT = 'facts';", "const BD_DEFAULT = 'off';"));
  mustRed('D3 hint 清单少一条必须判红', hintOk, SRC.replace("'说好的事', ", ''));
  mustRed('D4 生产面出现 setMessages 必须判红', function (m) { return chatWriteOffenders(m).length === 0; },
    Object.assign({}, PROD, { 'engines/evil.js': 'function f(){ setMessages([1,2,3]); }' }));
  mustRed('D5 第二个写提示道必须判红', function (m) { return setExtProducers(m).length === 1; },
    Object.assign({}, PROD, { 'engines/evil2.js': "function g(c){ c.setExtensionPrompt('X', 'y', 1, 0, false); }" }));
  mustRed('D6 off 档不清槽必须判红', clearOk,
    SRC.replace(/__bdEcho\.cleared = bdClearLanded\(c\);/, '__bdEcho.cleared = 0;'));

  console.log('\n' + (fail ? ('X 单向边界三把锁：' + pass + ' 通过 / ' + fail + ' 失败') : ('\u2713 单向边界三把锁全绿：' + pass + ' 项')));
  // 被 run.js 的 runLock require 时不许杀宿主进程（v2.653.0 口径）：失败抛给挂载点，成功静默。
  if (fail) throw new Error('单向边界三把锁：' + fail + ' 项失败');
}
if (require.main === module) runAll();
module.exports = { runAll: runAll };
