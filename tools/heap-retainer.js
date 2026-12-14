#!/usr/bin/env node
'use strict';
/**
 * tools/heap-retainer.js (v2.666.0 · R356) —— 堆快照里「是谁提着它」的定位器。
 *
 * 为什么要有它：全量回归的 OOM 已证到「真泄漏、+8.9 MB/节」，但**谁在持有**只靠读代码是
 *   猜出来的。本轮就是靠这条链定的性（/tmp/snapA.heapsnapshot）：
 *     (Strong root) → global.__triggerEvent → eventHandlers['msg_recv'][7]
 *       → listeners['backstage:started'][0] → closure → code:ui/panel.js → source 串 2.3MB
 *   即：V8 里一个闭包会连着它的整个 Script（含 2.3MB 源码串），所以「表里多挂一个回调」
 *   等于「多留一整代模块」——这是为什么 8.9 MB/节 这种量级能被几百个回调撑起来。
 *
 * 口径（写清做什么、不做什么）：
 *   ① 只找**强**持有链：`weak` 边跳过（弱引用不构成持有，V8 的 `script_list` 就是弱表，
 *      顺着它走会得到「谁都不持有」的假答案）；`(Stack roots)` 也跳过（那是当前栈上的
 *      局部变量，不是长活泄漏）。
 *   ② 只给**最短**链：BFS 从 `#0` 出发，第一次到达即最短。要给「所有副本各自的链」的人，
 *      改 `matches` 的过滤后逐个调用 pathToTarget 即可（本文件导出的就是它）。
 *   ③ 找不到就说找不到（返回 null），不编一条像样的路径 —— 「算不出来不得当作算过」。
 *
 * 用法：
 *   node tools/heap-retainer.js <file.heapsnapshot> ui/panel.js
 */
const fs = require('fs');

/** 把快照文本/对象整理成扁平节点表（不改原对象）。 */
function parse(textOrObj) {
  const j = typeof textOrObj === 'string' ? JSON.parse(textOrObj) : textOrObj;
  const f = j.snapshot.meta.node_fields, stride = f.length;
  const ef = j.snapshot.meta.edge_fields, estride = ef.length;
  const count = j.nodes.length / stride;
  const edgeStart = new Uint32Array(count + 1);
  let acc = 0;
  for (let i = 0; i < count; i++) { edgeStart[i] = acc; acc += j.nodes[i * stride + f.indexOf('edge_count')]; }
  edgeStart[count] = acc;
  return {
    j, f, stride, ef, estride, count, edgeStart,
    iType: f.indexOf('type'), iName: f.indexOf('name'), iSize: f.indexOf('self_size'),
    eType: ef.indexOf('type'), eName: ef.indexOf('name_or_index'), eTo: ef.indexOf('to_node'),
    nodeTypes: j.snapshot.meta.node_types[0], edgeTypes: j.snapshot.meta.edge_types[0],
    S: j.strings, N: j.nodes, E: j.edges
  };
}

function nodeName(m, ord) { return String(m.S[m.N[ord * m.stride + m.iName]] || ''); }
function nodeKind(m, ord) { return m.nodeTypes[m.N[ord * m.stride + m.iType]]; }
function edgeName(m, k) {
  const et = m.edgeTypes[m.E[k * m.estride + m.eType]];
  const raw = m.E[k * m.estride + m.eName];
  return et + '/' + (et === 'element' ? '[' + raw + ']' : String(m.S[raw] || '').slice(0, 40));
}

/**
 * 从 #0 出发做强持有 BFS，返回「root → 每个节点」的父指针与边。
 *   跳过 weak 边与 `(Stack roots)` 节点（理由见文件头口径①）。
 */
function strongParents(m) {
  const parent = new Int32Array(m.count).fill(-1);
  const pedge = new Int32Array(m.count).fill(-1);
  const q = new Int32Array(m.count);
  let qh = 0, qt = 0;
  parent[0] = 0; q[qt++] = 0;
  while (qh < qt) {
    const cur = q[qh++];
    if (nodeName(m, cur) === '(Stack roots)') continue;
    for (let k = m.edgeStart[cur]; k < m.edgeStart[cur + 1]; k++) {
      const et = m.edgeTypes[m.E[k * m.estride + m.eType]];
      if (et === 'weak') continue;
      const to = m.E[k * m.estride + m.eTo] / m.stride;
      if (parent[to] !== -1) continue;
      parent[to] = cur; pedge[to] = k; q[qt++] = to;
    }
  }
  return { parent, pedge };
}

/** 找代码节点（kind 为 code/closure）里名字含子串的那些 —— 也就是「一代模块的脚本对象」。 */
function matches(m, substr, kinds) {
  const ks = kinds || ['code', 'closure'];
  const out = [];
  for (let i = 0; i < m.count; i++) {
    if (ks.indexOf(nodeKind(m, i)) < 0) continue;
    if (nodeName(m, i).indexOf(substr) >= 0) out.push(i);
  }
  return out;
}

/** 返回 root → target 的路径（每项 {ord, kind, name, via}）；不可达 ⇒ null。 */
function pathToTarget(m, target, parentAndEdge) {
  const pe = parentAndEdge || strongParents(m);
  if (target < 0 || target >= m.count || pe.parent[target] === -1) return null;
  const path = [];
  let c = target, guard = 0;
  while (c !== 0 && guard++ < m.count) {
    path.push({ ord: c, kind: nodeKind(m, c), name: nodeName(m, c), via: pe.pedge[c] >= 0 ? edgeName(m, pe.pedge[c]) : '' });
    c = pe.parent[c];
  }
  path.push({ ord: 0, kind: nodeKind(m, 0), name: nodeName(m, 0), via: '' });
  return path.reverse();
}

/** 一句人读的链（kind:name 用 → 连起来），用于行输出。 */
function format(path) {
  if (!path) return '';
  return path.map(function (p) {
    const nm = String(p.name).replace(/\n/g, ' ').slice(0, 50);
    return (p.via ? p.via + '→' : '') + p.kind + ':' + nm;
  }).join(' ');
}

module.exports = { parse, strongParents, matches, pathToTarget, format, nodeName, nodeKind };

if (require.main === module) {
  const file = process.argv[2], want = process.argv[3] || 'ui/panel.js';
  if (!file) { console.error('用法：node tools/heap-retainer.js <file.heapsnapshot> [名字子串]'); process.exit(2); }
  const m = parse(fs.readFileSync(file, 'utf8'));
  const targets = matches(m, want);
  console.log('匹配 code/closure 节点 ' + targets.length + ' 个 · 节点 ' + m.count);
  if (!targets.length) process.exit(1);
  const pe = strongParents(m);
  targets.slice(0, 8).forEach(function (t) {
    const p = pathToTarget(m, t, pe);
    console.log((p ? '' : '(不可达) ') + format(p).slice(0, 400));
  });
  process.exit(0);
}