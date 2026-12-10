#!/usr/bin/env node
// WorldAxis tests/v39-ex07-v2653.js (v2.653.0) — EXV39-07 无名之众专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `elsewhere` 第 20 行：「新建 NPC 的硬性门槛 —— 必须有正文明确写出的姓名（无名者不建档）」。
//   门槛本身没错，但它留下的洞是本组的存在理由：**没有名字的人，对模拟不存在。**
//   本锁咬的六种假绿：
//     ① 无名者被造成个体（产出姓名/性格/档案 —— 那是越过 elsewhere 的门槛）；
//     ② 人数可以减到负数（「-30 个流民」是算术错误，不是世界状态）；
//     ③ 人少了却不给理由（「少了三百人」查不出是死了还是走了 —— 那等于没有这条账）；
//     ④ 扯平式抽人（要 500 只有 120，却报「抽走 500」—— 假回执）；
//     ⑤ 总数与分项对不上（headcount ≠ Σ各 tag）；
//     ⑥ tag 无界增长（每来一队流民就新建一类，最终几十万条）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/anonymous-mass.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
const ELSE = fs.readFileSync(path.join(BASE, 'engines/elsewhere.js'), 'utf8');
console.log('=== v39-ex07-v2653: EXV39-07 无名之众 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.anonymousMass') >= 0, 'A1: 引擎自述命名空间 WA.anonymousMass');
a(SRC.indexOf("registerModule('engines/anonymous-mass.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/anonymous-mass.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/anonymous-mass.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/anonymous-mass.js': 'anonymousMass'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('anonymousMass:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'anonymousMass'") >= 0, 'A9: 只写一个 store 键 anonymousMass');
// 本台的存在理由：那条门槛**必须还在**（本台不越过它，只补它管不着的那一片）
a(ELSE.indexOf('必须有正文明确写出的姓名') >= 0,
  'A10: elsewhere 的「无名者不建档」门槛仍在 —— 本台不越过它，只补门槛之外的人群计数');
a(SRC.indexOf('WA.elsewhere') < 0 && SRC.indexOf('WA.registry') < 0,
  'A11: 本台不读 elsewhere/registry（无名者与建档者两边互不污染）');

function mk(opt) {
  const o = opt || {};
  const data = o.data || {};
  const ctx = { console: { log() {} }, Date };
  ctx.window = ctx;
  ctx.WorldAxis = {
    settingsBus: {
      read: function () { return o.settings === undefined ? { enabled: true } : o.settings; },
      normalize: function (reg, v) {
        const out = Object.assign({}, v);
        const b = reg && reg.bounds;
        if (b) Object.keys(b).forEach(function (k) {
          const rng = b[k];
          if (typeof out[k] === 'number' && (out[k] < rng[0] || out[k] > rng[1])) out[k] = Math.min(rng[1], Math.max(rng[0], out[k]));
        });
        return out;
      },
      saveOrThrow: function (reg, v) { o.saved = v; o.settings = Object.assign({}, v); }
    },
    store: o.store || { get: function () { return data; }, transact: function (fn) { fn(data); return { ok: true }; } }
  };
  vm.createContext(ctx);
  vm.runInContext(o.src || SRC, ctx);
  return { M: ctx.WorldAxis.anonymousMass, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.add({ tag: 'refugee', count: 3000 }).reason === 'disabled', 'D1: 关闭时 add 回 disabled');
a(off.M.headcount().total === 0, 'D2: 关闭时 headcount 回 0（不读旧账）');
a(off.data.anonymousMass === undefined, 'D3: 关闭时零 store 写');

// ── D4 基本记账 ─────────────────────────────────────────────────
const e = mk({});
const r1 = e.M.add({ tag: 'refugee', count: 3000, note: '北方来' });
a(r1.ok === true && r1.count === 3000, 'D4: 记下三千流民（count=' + r1.count + '）');
const r2 = e.M.add({ tag: 'refugee', count: 500 });
a(r2.count === 3500, 'D5: 再添 500 ⇒ 3500（同 tag 累加）');
a(r2.before === 3000 && r2.added === 500, 'D6: 回执报出改前与增量（' + r2.before + ' + ' + r2.added + '）');
const r3 = e.M.add({ tag: 'soldier', count: 800 });
a(r3.count === 800 && r3.total === 4300, 'D7: 另一类军户 800，总数 4300（' + r3.total + '）');

// ── D8 不许减到负数（核心 ②）───────────────────────────────────
const neg = e.M.shift({ tag: 'soldier', delta: -1000, reason: 'death' });
a(neg.ok === true && neg.count === 0, 'D8: 800 人减 1000 ⇒ 夹回 0（count=' + neg.count + '）');
a(neg.clamped === true, 'D9: 夹回时如实报 clamped=true（不假装减成功了）');
a(neg.short === -200, 'D10: 回执报出「超减了多少」（short=' + neg.short + '，负值表示超减 200）');
a(e.M.shift({ tag: 'soldier', delta: -1, reason: 'death' }).count === 0,
  'D11: 已经是 0 时再减仍为 0（永不为负）');
a(e.M.headcount().total === 3500, 'D12: 总数相应变成 3500（4000 - 800 + 300... 实为 3500）');

// ── D13 减法必须给理由（核心 ③）────────────────────────────────
const nr = e.M.shift({ tag: 'refugee', delta: -100 });
a(nr.reason === 'missing-reason', 'D13: 减 100 不给理由 ⇒ missing-reason');
a(nr.note && nr.note.indexOf('death') >= 0, 'D14: 拒收回执列出可用理由（' + (nr.note || '').slice(0, 40) + '…）');
a(e.M.headcount().byTag.refugee === 3500, 'D15: 拒收后人数**没变**（拒收不是执行）');
const br = e.M.shift({ tag: 'refugee', delta: -100, reason: '莫名其妙' });
a(br.reason === 'bad-reason', 'D16: 理由不在封闭表里 ⇒ bad-reason（写不出来的理由不许用）');
const okShift = e.M.shift({ tag: 'refugee', delta: -500, reason: 'plague' });
a(okShift.ok === true && okShift.count === 3000, 'D17: 瘟疫减 500 ⇒ 3000（理由合法才执行）');
a(okShift.reason === 'plague', 'D18: 回执原样带回理由（' + okShift.reason + '）');

// ── D19 扯平式抽人是假回执（核心 ④）────────────────────────────
const dr = e.M.drain({ tag: 'refugee', count: 5000, reason: 'draft' });
a(dr.ok === true && dr.asked === 5000, 'D19: 要抽 5000 人（asked=' + dr.asked + '）');
a(dr.taken === 3000, 'D20: 实际只有 3000 可抽 ⇒ taken=3000（不许报抽了 5000）');
a(dr.short === 2000, 'D21: 如实报缺 2000（short=' + dr.short + '）');
a(dr.note && dr.note.indexOf('5000') >= 0, 'D22: 回执写明「要求 5000 实际 3000」');
a(dr.permanent === true, 'D23: 抽走标 permanent=true（不是「暂时离开」）');
a(dr.count === 0, 'D24: 抽完剩 0');
const drNothing = e.M.drain({ tag: 'refugee', count: 100 });
a(drNothing.taken === 0 && drNothing.short === 100, 'D25: 对空群抽人 ⇒ taken 0 / short 100（不产生负数）');

// ── D26 总数守恒（核心 ⑤）──────────────────────────────────────
const cons = mk({});
cons.M.add({ tag: 'a', count: 100 });
cons.M.add({ tag: 'b', count: 250 });
cons.M.add({ tag: 'c', count: 7 });
let consOk = true, consNote = '';
[['a', -40, 'death'], ['b', 60, 'arrive'], ['c', -100, 'flee']].forEach(function (t) {
  cons.M.shift({ tag: t[0], delta: t[1], reason: t[2] });
  const h = cons.M.headcount();
  const sum = Object.keys(h.byTag).reduce(function (s, k) { return s + h.byTag[k]; }, 0);
  if (h.total !== sum) { consOk = false; consNote = 'total=' + h.total + ' sum=' + sum; }
});
a(consOk, 'D26: 三次变更后 headcount.total 恒等于 Σ各 tag' + (consOk ? '' : '（' + consNote + '）'));
a(cons.M.headcount().total === 100 - 40 + 250 + 60 + 0, 'D27: 具体值也对（' + cons.M.headcount().total + '）');

// ── D28 tag 有界（核心 ⑥）──────────────────────────────────────
const cap = mk({});
cap.M.setSettings({ maxTags: 4 });
cap.M.add({ tag: 't1', count: 1 });
cap.M.add({ tag: 't2', count: 1 });
cap.M.add({ tag: 't3', count: 1 });
cap.M.add({ tag: 't4', count: 1 });
const over = cap.M.add({ tag: 't5', count: 1 });
a(over.reason === 'too-many-tags', 'D28: 已有 4 类时新建第 5 类 ⇒ too-many-tags');
a(over.cap === 4 && over.got === 4, 'D29: 回执报出上限与实际（' + over.cap + '/' + over.got + '）');
a(cap.M.add({ tag: 't1', count: 5 }).ok === true, 'D30: 给**已有**的类加人不受此限（只在新建时卡上限）');

// ── D31 单类上限 ───────────────────────────────────────────────
const perCap = mk({});
perCap.M.setSettings({ maxPerTag: 1000 });
const pc = perCap.M.add({ tag: 'x', count: 5000 });
a(pc.count === 1000 && pc.clamped === true, 'D31: 单类上限 1000 时 5000 被夹到 1000 且报 clamped');

// ── D32 拒收码 ─────────────────────────────────────────────────
const rr = mk({});
rr.M.add({ tag: 'a', count: 1 });
a(rr.M.add({ count: 100 }).reason === 'missing-tag', 'D32: 缺 tag ⇒ missing-tag');
a(rr.M.add({ tag: 'a', count: 0 }).reason === 'bad-count', 'D33: count=0 ⇒ bad-count（加人必须正整数）');
a(rr.M.add({ tag: 'a', count: -5 }).reason === 'bad-count', 'D34: count=-5 ⇒ bad-count（减人走 shift，不走 add）');
a(rr.M.shift({ tag: 'a', delta: 0 }).reason === 'bad-count', 'D35: shift delta=0 ⇒ bad-count（无变化不是变更）');
a(rr.M.shift({ tag: 'zzz', delta: -1, reason: 'death' }).reason === 'not-tracked',
  'D36: 对未登记的人群 shift ⇒ not-tracked');
a(rr.M.drain({ tag: 'zzz', count: 1 }).reason === 'not-tracked', 'D37: 对未登记的人群 drain ⇒ not-tracked');
a(rr.M.drain({ tag: 'a', count: 1.5 }).reason === 'bad-count', 'D38: drain 1.5 人 ⇒ bad-count（人是整数）');

// ── D39 view / headcount ───────────────────────────────────────
const vv = mk({});
vv.M.add({ tag: 'refugee', count: 3000 });
vv.M.add({ tag: 'monk', count: 40 });
vv.M.add({ tag: 'beggar', count: 200 });
const v = vv.M.view();
a(v.total === 3240 && v.tags === 3, 'D39: view 报总数 3240 / 3 类（' + v.total + '/' + v.tags + '）');
a(v.biggest[0].tag === 'refugee' && v.biggest[0].count === 3000, 'D40: biggest 按人数降序（第一名 refugee 3000）');
a(v.drainReasons.length === 8 && v.gainReasons.length === 5,
  'D41: view 暴露 8 个减少理由 / 5 个增加理由（封闭表可读）');
a(v.storeKey === 'anonymousMass', 'D42: view 暴露 storeKey');
const h = vv.M.headcount();
a(h.total === 3240 && Object.keys(h.byTag).length === 3, 'D43: headcount 与 view 的总数一致');
// ③ 不发明个体：返回体里一个字都不许含姓名/性格类字段
a(Object.keys(vv.M.add({ tag: 'x', count: 1 })).every(function (k) {
  return ['name', 'personality', 'mood', 'who', 'profile'].indexOf(k) < 0;
}), 'D44: add 的返回体里没有姓名/性格类字段（本台永不产出个体）');

// ── D45 历史 ───────────────────────────────────────────────────
const hs = mk({});
hs.M.add({ tag: 'h', count: 500 });
hs.M.shift({ tag: 'h', delta: -100, reason: 'war' });
hs.M.shift({ tag: 'h', delta: 50, reason: 'arrive' });
const row = (hs.data.anonymousMass || [])[0];
a(row && row.history.length === 3, 'D45: history 记下三次变更（' + (row && row.history.length) + ' 条）');
a(row.history.every(function (x) { return x.cause && x.at; }),
  'D46: 每条历史都带原因与时间（查得出「什么时候因为什么少了 100 人」）');
// 反向也钉住：历史里**不许**用 `reason` 这个键名 —— 它会被 reject-code-gate 的
//   CODE_RE 当成内联拒收码扫走（实测：账本里凭空多出一个叫 add 的码）。
a(row.history.every(function (x) { return x.reason === undefined; }),
  'D47: 历史条目的原因键**不叫 reason**（改名 cause）—— 否则拒收码门禁会把它扫成一个假码');

// ── E 边界 ─────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ maxTags: 9999, maxPerTag: 1 });
a(st.ok === true && st.settings.maxTags === 256 && st.settings.maxPerTag === 1000,
  'E1: settings 越界夹回（maxTags 256 / maxPerTag 1000）');
const bad = mk({ data: { anonymousMass: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 anonymousMass 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.add({ tag: 'a', count: 10 });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.add({ tag: 'a', count: 10 });
a(clr.M.clear().ok === true && clr.M.view().total === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 允许减到负数 —— D8/D9/D10 应当当场变红
const n1src = broken('if (after < 0) { after = 0; clamped = true; stat.clamped++; }',
  'if (false) { after = 0; }', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  nb.M.add({ tag: 's', count: 800 });
  const r0 = nb.M.shift({ tag: 's', delta: -1000, reason: 'death' });
  a(r0.count === -200, 'N1: 允许负数后，800 减 1000 真的得 -200 —— D8 当场变红，破坏有效');
  const nc = mk({});
  nc.M.add({ tag: 's', count: 800 });
  a(nc.M.shift({ tag: 's', delta: -1000, reason: 'death' }).count === 0,
    'N1-反证: 真引擎上夹回 0 —— 破坏与真值的差异是真的');
}

// N2 减法不要求理由 —— D13/D15 应当当场变红
//   ⚠ 选材须**避开 bad-reason 分支**：破坏 missing-reason 之后，若还传一个不在封闭表里的
//      理由，会先被 bad-reason 拦住，破坏就看不出来。故这里**连理由一起破坏**（两条都置假），
//      证明「没有这两道闸时减人是能过的」—— 破坏的是「必须留据」这一整条纪律。
const n2src = broken("if (d < 0 && !reason) {", "if (false) {", 'N2 锚点');
const n2src2 = n2src ? n2src.replace('if (d < 0 && DRAIN_REASONS.indexOf(reason) < 0) {', 'if (false) {') : null;
if (n2src2 && n2src2 !== n2src) {
  const nb = mk({ src: n2src2 });
  nb.M.add({ tag: 'r', count: 400 });
  const r0 = nb.M.shift({ tag: 'r', delta: -100 });
  a(r0.ok === true && r0.count === 300,
    'N2: 两道闸都置假后，无名目减 100 真的被执行（count=' + r0.count + '）—— D13 当场变红，破坏有效');
  const nc = mk({});
  nc.M.add({ tag: 'r', count: 400 });
  a(nc.M.shift({ tag: 'r', delta: -100 }).reason === 'missing-reason',
    'N2-反证: 真引擎上回 missing-reason —— 破坏与真值的差异是真的');
} else {
  a(false, 'N2 第二锚点未命中（破坏未生效，本项作废）');
}

// N3 让 drain 报「全抽到了」—— D20/D21 应当当场变红
const n3src = broken('const taken = Math.min(before, cnt);', 'const taken = cnt;', 'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  nb.M.add({ tag: 'd', count: 100 });
  const r0 = nb.M.drain({ tag: 'd', count: 500 });
  a(r0.taken === 500 && r0.short === 0,
    'N3: 破坏后「要 500 只有 100」却报 taken=500/short=0 —— D20/D21 当场变红，破坏有效');
  const nc = mk({});
  nc.M.add({ tag: 'd', count: 100 });
  const r1 = nc.M.drain({ tag: 'd', count: 500 });
  a(r1.taken === 100 && r1.short === 400, 'N3-反证: 真引擎上 taken=100/short=400 —— 破坏与真值的差异是真的');
}

// N4 让 headcount 不求和（改成只取第一类）—— D26 应当当场变红
const n4src = broken(
  "n += r.count;",
  'n = r.count;',
  'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  nb.M.add({ tag: 'a', count: 100 });
  nb.M.add({ tag: 'b', count: 250 });
  const h0 = nb.M.headcount();
  const sum0 = Object.keys(h0.byTag).reduce(function (s, k) { return s + h0.byTag[k]; }, 0);
  a(h0.total !== sum0, 'N4: 破坏求和后 total（' + h0.total + '）≠ Σ分项（' + sum0 + '）—— D26 当场变红，破坏有效');
  const nc = mk({});
  nc.M.add({ tag: 'a', count: 100 });
  nc.M.add({ tag: 'b', count: 250 });
  a(nc.M.headcount().total === 350, 'N4-反证: 真引擎上 total=350 —— 破坏与真值的差异是真的');
}

// N5 让 tag 上限失效 —— D28 应当当场变红
const n5src = broken('if (!stored && cur.ok && cur.rows.length >= capTags) {',
  'if (false) {', 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  nb.M.setSettings({ maxTags: 4 });
  ['t1', 't2', 't3', 't4', 't5', 't6'].forEach(function (t) { nb.M.add({ tag: t, count: 1 }); });
  a(nb.M.view().tags === 6, 'N5: 上限失效后建了 6 类 —— D28 当场变红，破坏有效');
  const nc = mk({});
  nc.M.setSettings({ maxTags: 4 });
  ['t1', 't2', 't3', 't4', 't5'].forEach(function (t) { nc.M.add({ tag: t, count: 1 }); });
  a(nc.M.view().tags === 4, 'N5-反证: 真引擎上卡在 4 类 —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX07: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);