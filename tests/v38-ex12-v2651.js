#!/usr/bin/env node
// WorldAxis tests/v38-ex12-v2651.js (v2.651.0) — EXV38-12 计划落地专锁
//   咬四件事：① 同一份方案提交两次长出两行（幂等失效）；② 空方案也写一行空账；
//   ③ 自己碰 settingsBus（把「登记」说成「已生效」）；④ 指纹撞车 / 拿第二套 hash 顶替。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/setup-commit.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const STORE = fs.readFileSync(path.join(BASE, 'core/store.js'), 'utf8');
console.log('=== v38-ex12-v2651: EXV38-12 计划落地 ===');

a(SRC.indexOf('WA.setupCommit') >= 0, 'A1: 自述命名空间 WA.setupCommit');
a(SRC.indexOf("registerModule('engines/setup-commit.js'") >= 0, 'A2: 尾部 registerModule');
a(SRC.indexOf('settingsWrites: 0') >= 0
  && SRC.slice(SRC.indexOf('function commit(plan, opts)'), SRC.indexOf('function markApplied(')).indexOf('saveOrThrow') < 0,
  'A3: 计划账的 commit 不写 settingsBus（settingsWrites 恒 0，提交函数体里没有 saveOrThrow）');
a(SRC.indexOf('fnv1a') >= 0 && SRC.indexOf('charCodeAt') < 0,
  'A4: 指纹只认 store.fnv1a（没有自造第二套 hash）');
a(IDX.indexOf("'engines/setup-commit.js'") >= 0 && RUN.indexOf("'engines/setup-commit.js'") >= 0
  && DIAG.indexOf("'engines/setup-commit.js': 'setupCommit'") >= 0, 'A5: 三处装载登记齐');
a(STORE.indexOf('setupCommits: { rows: [] }') >= 0, 'A6: store 骨架里有这个顶层键（不是写野键）');

function mkStore(state, opt) {
  const o = opt || {};
  const st = {
    get: function () { return state; },
    transact: function (fn) { try { fn(state); } catch (e) { return { ok: false }; } return { ok: true }; }
  };
  if (!o.noHash) {
    st.fnv1a = function (s) {
      let h = 0;
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
      return String(h);
    };
  }
  if (o.noTransact) delete st.transact;
  return st;
}
function mk(src, opt) {
  const o = opt || {};
  const state = o.state === undefined ? { setupCommits: { rows: [] } } : JSON.parse(JSON.stringify(o.state));
  const WA = { registerModule: function () {}, __settingsRegs: [] };
  WA.settingsBus = {
    read: function () { return o.settings || {}; },
    normalize: function (r, v) { return Object.assign({}, v); },
    saveOrThrow: function () { a(false, '不该被调用：本模块不写 settingsBus'); }
  };
  WA.store = mkStore(state, o);
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array, Math: Math,
    String: String, Number: Number, JSON: JSON, isFinite: isFinite, Date: Date };
  vm.createContext(ctx);
  vm.runInContext(o.src || src, ctx, { filename: REL });
  return WA;
}

{
  const WA = mk(SRC);
  const r1 = WA.setupCommit.commit({ restore: { a: 1, b: 2 }, save: { c: 3 } }, { at: 1000, note: '离卡' });
  a(r1.ok === true && r1.deduped === false && r1.size.restore === 2 && r1.size.save === 1,
    'D1: 第一次提交 ⇒ 登记成功，逐项报 restore/save 数');
  a(WA.store.get().setupCommits.rows.length === 1, 'D2: 账上真有一行');
  const r2 = WA.setupCommit.commit({ restore: { b: 2, a: 1 }, save: { c: 3 } }, { at: 2000 });
  a(r2.ok === true && r2.deduped === true && r2.tries === 2, 'D3: 同内容（键序不同）⇒ 幂等命中，tries 记 2');
  a(WA.store.get().setupCommits.rows.length === 1, 'D4: 重复提交不长第二行（幂等是真的）');
  const r3 = WA.setupCommit.commit({ save: { c: 999 } }, { at: 3000 });
  a(r3.ok === true && r3.deduped === false && WA.store.get().setupCommits.rows.length === 2,
    'D5: 内容不同 ⇒ 新一行（不是「一律不许提交」）');
}
{
  const WA = mk(SRC);
  const r = WA.setupCommit.commit({ restore: {}, save: {} });
  a(r.ok === false && r.reason === 'empty-plan', 'D6: 空方案 ⇒ 拒收');
  a(WA.store.get().setupCommits.rows.length === 0, 'D7: 空方案一行都没写（不留噪声）');
}
{
  const WA = mk(SRC, { noHash: true });
  const r = WA.setupCommit.commit({ save: { a: 1 } });
  a(r.ok === false && r.reason === 'no-hash' && r.owner === 'core/store.js',
    'D8: 缺 fnv1a ⇒ 拒收并点名（不拿第二套 hash 顶替）');
}
{
  const WA = mk(SRC, { noTransact: true });
  const r = WA.setupCommit.commit({ save: { a: 1 } });
  a(r.ok === false && r.reason === 'store-absent', 'D9: 没 store ⇒ 直接说没有（不假装记下了）');
}
{
  const WA = mk(SRC);
  WA.setupCommit.commit({ save: { a: 1 } }, { at: 1000 });
  WA.setupCommit.commit({ save: { b: 2 } }, { at: 2000 });
  const h = WA.setupCommit.history(8);
  a(h.ok === true && h.total === 2 && h.pending === 2, 'D10: history 报 total / pending');
  a(h.rows.length === 2 && h.rows[0].id.indexOf('2000') >= 0, 'D11: 最新那条在最前（倒序）');
  a(h.rows[0].applied === false, 'D12: 没人去落 ⇒ applied 保持 false（不替人写「已生效」）');
  const m = WA.setupCommit.markApplied(h.rows[0].id, '接线的那个');
  a(m.ok === true && m.already === false, 'D13: 谁去落了谁留名');
  const h2 = WA.setupCommit.history(8);
  a(h2.pending === 1 && h2.rows[0].applied === true && h2.rows[0].appliedBy === '接线的那个',
    'D14: 留名之后 pending 减一、appliedBy 有人');
  const m2 = WA.setupCommit.markApplied(h.rows[0].id, '另一个人');
  a(m2.ok === true && m2.already === true && m2.appliedBy === '接线的那个',
    'D15: 二次留名不覆盖第一个留名人（already）');
}
{
  const WA = mk(SRC, { settings: { enabled: false } });
  const r = WA.setupCommit.commit({ save: { a: 1 } });
  a(r.ok === false && r.reason === 'disabled', 'D16: 关掉 ⇒ 直接说关掉');
}
{
  const WA = mk(SRC);
  a(WA.setupCommit.stat().settingsWrites === 0, 'D17: stat.settingsWrites 恒 0（不碰设置账的读数）');
}
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  // 负控制：去掉指纹比对 ⇒ 同一份方案提交两次长两行。
  const s = cut(SRC, "        if (rows[i] && rows[i].fp === fp) {", "        if (rows[i] && rows[i].fp === fp + 'x') {", 'idem');
  const WA = mk(s);
  WA.setupCommit.commit({ save: { a: 1 } }, { at: 1000 });
  const r2 = WA.setupCommit.commit({ save: { a: 1 } }, { at: 2000 });
  a(r2.deduped === false, 'N1: 去掉指纹比对 ⇒ 幂等失效（这条断言真能咬）');
  a(WA.store.get().setupCommits.rows.length === 2, 'N2: 账上确实长出了第二行');
}
{
  const WA = mk(SRC);
  const r2a = WA.setupCommit.commit({ save: { a: 1 } }, { at: 1000 });
  const r2b = WA.setupCommit.commit({ save: { a: 1 } }, { at: 2000 });
  a(r2a.deduped === false && r2b.deduped === true, 'N3: 原版上同款判据为真（不与负控制同红）');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);