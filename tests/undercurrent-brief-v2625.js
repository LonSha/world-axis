'use strict';
/**
 * tests/undercurrent-brief-v2625.js — SNS-1 暗流口径面专锁
 *
 * 锁什么（三组判据，全部走**公开面** `backstage.buildPrompt()`）：
 *   A 口径文本：有暗流时，推演前缀里出现【暗流口径】块，四条按①②③④顺序排列，
 *     语义锚各自在位（待发生的方向 / 不能证明 / 有自己的目标 / 输出前），整块 ≤400 字。
 *   B 出块条件：无暗流 ⇒ 一个字都不出（零 token 空壳纪律）；四档 visibility
 *     （known/direct/public/trace）都出块；hidden/private 也出块（推演引擎看得到隐藏暗流，
 *     正因如此才最需要这句约束），但**块内不得带出该暗流的标题**。
 *   C 真接线与幂等：连跑两次块逐字节相同且只出现一次；构建不改 currents。
 *
 * 为什么全部走 buildPrompt：本批刻意**不为专锁新开导出** —— 新增的 `currentsRulesBlock`
 *   只被自己模块调用，一旦导出就会被 dead-export 判成 `self-only`（过度导出、静默增长的面）。
 *   于是锁只能咬「推演前缀里到底有没有这些字」，这也正好是产品侧的唯一致命点：
 *   常量写了但没接进 buildPrompt，在读数上与「已接」完全一样。
 *
 * 负控（人工做，做完还原）：
 *   ① 删掉 buildPrompt 里 `currentsRulesBlock(s)` 那一行 ⇒ A1/C2 红（前缀里不再有块）；
 *   ② 删掉 currentsRulesBlock 的 `if (!cs.length) return ''` ⇒ B1 红（无暗流也出块）；
 *   ③ 让块把暗流标题拼进去 ⇒ B3 红（口径块携带了暗流数据）。
 */
const assert = require('assert');
const env = require('./ui-gate-sync.js').fresh();
const W = env.WA;
const store = W.store;
store.init();
const BS = W.backstage;

let pass = 0;
function ok(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { console.log('  ✗ ' + name + ' :: ' + e.message); throw e; }
}
function setCurrents(rows) {
  store.transact(function (d) { d.currents = rows; }, 'test:sns1-currents');
}
function promptText() {
  const r = BS.buildPrompt({ idx: 3, id: 'm3' }, '');
  if (typeof r === 'string') return r;
  const arr = Array.isArray(r) ? r : [r];
  return arr.map(function (x) {
    return typeof x === 'string' ? x : String((x && (x.content || x.text)) || '');
  }).join('\n');
}
const TAG = '【暗流口径】';
// 块 = 从 TAG 到该行结束（块是 system 里的独立一行）
function blockOf(p) {
  const i = p.indexOf(TAG);
  if (i < 0) return '';
  const j = p.indexOf('\n', i);
  return p.slice(i, j < 0 ? i + 400 : j);
}
const KNOWN = { id: 'c1', title: '盐帮在码头踩点', summary: '打算夜里摸进仓房', visibility: 'known', stage: 'latent' };
const HIDDEN = { id: 'c9', title: '密室里换人', summary: '无人知晓', visibility: 'hidden', stage: 'latent' };

// ── A 口径文本
ok('A1 有暗流时前缀里出现【暗流口径】块', function () {
  setCurrents([KNOWN]);
  const p = promptText();
  assert.ok(p.length > 1000, '提示词本体应当非空（现场=' + p.length + '）');
  assert.ok(p.indexOf(TAG) >= 0, '推演前缀里没有口径块');
});
ok('A2 四条按①②③④顺序排列（顺序即编号，不许乱序不代表立场）', function () {
  setCurrents([KNOWN]);
  const b = blockOf(promptText());
  const pos = ['①', '②', '③', '④'].map(function (k) { return b.indexOf(k); });
  assert.ok(pos[0] >= 0 && pos[1] >= 0 && pos[2] >= 0 && pos[3] >= 0, '缺编号：' + JSON.stringify(pos));
  assert.ok(pos[0] < pos[1] && pos[1] < pos[2] && pos[2] < pos[3], '编号顺序漂移：' + JSON.stringify(pos));
});
ok('A3 四句话的语义锚各自在位（不许退化成同义重复）', function () {
  setCurrents([KNOWN]);
  const b = blockOf(promptText());
  ['待发生的方向', '不能证明', '有自己的目标', '输出前逐条复核'].forEach(function (k) {
    assert.ok(b.indexOf(k) >= 0, '缺语义锚：' + k);
  });
});
ok('A4 整块预算 ≤400 字（注入税不许悄悄膨胀）', function () {
  setCurrents([KNOWN]);
  const b = blockOf(promptText());
  assert.ok(b.length > 0 && b.length <= 400, '块长=' + b.length);
});

// ── B 出块条件
ok('B1 无暗流 ⇒ 一个字都不出（零 token 空壳纪律）', function () {
  setCurrents([]);
  const p = promptText();
  assert.ok(p.length > 1000, '提示词本体应当非空');
  assert.strictEqual(p.indexOf(TAG), -1, '空暗流不该出现口径块');
});
ok('B2 四档可见性都出块（口径不挑 visibility）', function () {
  ['known', 'direct', 'public', 'trace'].forEach(function (v) {
    setCurrents([{ id: 'cx', title: 't', visibility: v }]);
    assert.ok(promptText().indexOf(TAG) >= 0, v + ' 档应当出块');
  });
});
ok('B3 隐藏暗流同样出块，但块内不带该标题（约束到位且不剧透）', function () {
  setCurrents([HIDDEN]);
  const p = promptText();
  assert.ok(p.indexOf(TAG) >= 0, '隐藏暗流也必须受口径约束');
  assert.strictEqual(blockOf(p).indexOf('密室里换人'), -1, '口径块带出了隐藏标题');
  assert.strictEqual(blockOf(p).indexOf('无人知晓'), -1, '口径块带出了隐藏摘要');
});

// ── C 真接线与幂等
ok('C1 有暗流时块恰好出现一次（不叠块）', function () {
  setCurrents([KNOWN, HIDDEN]);
  const p = promptText();
  assert.strictEqual((p.match(new RegExp(TAG, 'g')) || []).length, 1, '块出现了多次');
});
ok('C2 连跑两次块逐字节相同', function () {
  setCurrents([KNOWN]);
  const a = blockOf(promptText());
  const b = blockOf(promptText());
  assert.ok(a.length > 0, '块为空');
  assert.strictEqual(a, b, '两次块内容不一致');
});
ok('C3 构建不改 currents（生成提示词不是结算）', function () {
  setCurrents([KNOWN]);
  const c0 = JSON.stringify(store.get().currents);
  promptText();
  assert.strictEqual(JSON.stringify(store.get().currents), c0, 'buildPrompt 改了 currents');
});

console.log('\nundercurrent-brief-2625: pass (' + pass + ' 段：口径文本 / 出块条件 / 真接线与幂等)');