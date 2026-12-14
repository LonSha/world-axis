#!/usr/bin/env node
/**
 * WorldAxis tests/heap-retainer-v2666.js — 「堆快照持有链定位器」的判据（v2.666.0 · R356）
 *
 * 为什么要有这把锁：`tools/heap-retainer.js` 的结论只有一个 —— **谁提着那 2.3MB 源码串**。
 *   两处「看起来也对、其实是假答案」的路径必须在它这里钉死：
 *     · `weak` 边（V8 的 `script_list` 就是弱表）：顺它走会得到「谁都不持有」；
 *     · `(Stack roots)`：那是当前栈上的局部变量，不是长活泄漏（跟着它走会指到快照那一刻的局部变量上）。
 *   两者都在下面的夹具里做了**负控制**：夹具里故意放一条更短的假路径，断言走出来的不是它。
 * 夹具是一份**手写的极简快照**（不是从真快照裁的）：判据要考的是「走哪条边」，
 *   真快照的体量只会把「错在哪」埋进几百万节点里。
 */
'use strict';
const R = require('../tools/heap-retainer.js');

/** 手写极简快照：节点按 (type,name,edges) 顺序铺，边按 from 顺序追加。 */
function fixture() {
  const nodeFields = ['type', 'name', 'id', 'self_size', 'edge_count'];
  const edgeFields = ['type', 'name_or_index', 'to_node'];
  const nodeTypes = [['synthetic', 'object', 'code', 'closure']];
  const edgeTypes = [['element', 'property', 'weak']];
  const strings = ['', '(GC roots)', '(Stack roots)', 'global', 'document', 'ui/panel.js', 'leak', 'handles'];
  // 节点：0 root / 1 GC roots / 2 Stack roots / 3 global / 4 doc / 5 target / 6 不可达孤点
  const defs = [
    { type: 0, name: 0, edges: [['element', 1, 1]] },                 // 0 → 1
    { type: 0, name: 1, edges: [['element', 2, 3], ['element', 3, 2], ['weak', 1, 5]] }, // 1 → global(3), Stack roots(2), 弱→target
    { type: 0, name: 2, edges: [['element', 4, 5]] },                 // 2 (Stack roots) → target（假捷径）
    { type: 1, name: 3, edges: [['property', 4, 4]] },                // 3 global --document→ 4
    { type: 1, name: 4, edges: [['property', 5, 5]] },                // 4 doc --leak→ 5
    { type: 2, name: 5, edges: [] },                                  // 5 code:ui/panel.js
    { type: 1, name: 7, edges: [] }                                   // 6 孤点（不可达）
  ];
  const nodes = [], edges = [];
  const ET = { element: 0, property: 1, weak: 2 };   // 与 edgeTypes[0] 同序
  defs.forEach(function (d, i) {
    nodes.push(d.type, d.name, i + 1, 0, d.edges.length);
    d.edges.forEach(function (e) { edges.push(ET[e[0]], e[1], e[2] * nodeFields.length); });
  });
  return {
    snapshot: { meta: { node_fields: nodeFields, node_types: nodeTypes, edge_fields: edgeFields, edge_types: edgeTypes } },
    nodes: nodes, edges: edges, strings: strings,
    // 名字表与边类型表的索引与本夹具一致：edge 表里第 3 项是 'weak'，第 1 项是 'element'
  };
}

function runAll(assert) {
  // 备注：本夹具的 edge_types 数组只放了三种，而 V8 真快照里 weak 在同一张表的别处；
  //   判据只看「类型名是不是 'weak'」，故这里用下标 2 指 weak 也能考到同一件事。
  const m = R.parse(fixture());
  const tk = R.matches(m, 'ui/panel.js');
  assert(tk.length === 1, 'H1 matches 只认 code/closure 且按名字子串命中（实 ' + tk.length + '）');
  const target = tk[0];
  const pe = R.strongParents(m);
  const path = R.pathToTarget(m, target, pe);
  assert(!!path && path.length > 0, 'H2 目标可达 ⇒ 返回非空路径');
  const kinds = path.map(function (p) { return p.kind + ':' + p.name; }).join(' ');
  assert(kinds.indexOf('global') >= 0 && kinds.indexOf('document') >= 0,
    'H3 走的是强路径（经 global → document → leak），实得：' + kinds);
  assert(kinds.indexOf('(Stack roots)') < 0,
    'H4 **不走** (Stack roots) —— 夹具里那条更短的假捷径必须被跳过');
  const fromRoot = path.map(function (p) { return p.ord; });
  assert(fromRoot[0] === 0, 'H5 路径从 #0（synthetic root）起头');
  assert(!R.format(path).match(/weak\//) && R.format(path).indexOf('document') > 0,
    'H6 **不走** weak 边 —— 夹具里 root→target 的弱边更短，必须不选它');
  assert(R.pathToTarget(m, 6, pe) === null, 'H7 不可达（孤点）⇒ null，不编路径');
  assert(R.format(null) === '', 'H8 format(null) ⇒ 空串（不给假读法）');

  // 两向：把夹具里那条强路径掐掉 ⇒ 同一目标必须变成「不可达」而不是退回弱边/栈
  const f2 = fixture();
  f2.nodes[4 * 5 + 4] = 0;           // 把 3(global) 的 edge_count 置 0（掐断强路径）
  f2.edges.length = 4 * 3;           // 同步截掉后面那些边（保持边表自洽）
  f2.nodes[1 * 5 + 4] = 2;           // 1 只剩 [element→global, element→StackRoots]
  const m2 = R.parse(f2);
  assert(R.pathToTarget(m2, target, R.strongParents(m2)) === null,
    'H9 强路径掐断后 ⇒ null（不许退回去走 weak 或 Stack roots）');
}

module.exports = { runAll };

if (require.main === module) {
  let pass = 0, fail = 0;
  const A = function (c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
  runAll(A);
  console.log('\nHEAP-RETAINER-V2666: ' + (fail ? 'FAIL ' + fail + '/' + (pass + fail) : 'pass (' + pass + ')'));
  process.exitCode = fail ? 1 : 0;
}