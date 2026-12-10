#!/usr/bin/env node
// WorldAxis tests/v39-ex11-v2653.js (v2.653.0) — EXV39-11 陌生人脸专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `elsewhere` 第 20 行：「必须有正文明确写出的姓名才建档（无名者不建档）」——
//   也就是说在有人说出他名字之前，世界对他一无所知。
//   可人先有脸，后有名字。本锁咬的六种假绿：
//     ① 本台自己发明名字（那等于绕过 elsewhere 的门槛）；
//     ② 名字可以随便改（第二次给名字就覆盖 —— 那「认错了」与「冒名」分不开）；
//     ③ 记号是自由文本（没法匹配、没法跨轮比较 —— 那等于没记）；
//     ④ 一个记号就能认定一个人（「那个有疤的」可能有三个人）；
//     ⑤ 匹配分不可复算（只给总分不给逐记号命中）；
//     ⑥ 匹配无界（几十万张脸逐张打分）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/stranger-face.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
const ELSE = fs.readFileSync(path.join(BASE, 'engines/elsewhere.js'), 'utf8');
console.log('=== v39-ex11-v2653: EXV39-11 陌生人脸 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.strangerFace') >= 0, 'A1: 引擎自述命名空间 WA.strangerFace');
a(SRC.indexOf("registerModule('engines/stranger-face.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/stranger-face.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/stranger-face.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/stranger-face.js': 'strangerFace'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('strangerFace:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'strangerFace'") >= 0, 'A9: 只写一个 store 键 strangerFace');
a(ELSE.indexOf('必须有正文明确写出的姓名') >= 0,
  'A10: elsewhere 的建档门槛仍在 —— 本台不越过它（只让脸先被记住）');
a(SRC.indexOf('WA.elsewhere') < 0 && SRC.indexOf('WA.registry') < 0,
  'A11: 本台不读 elsewhere/registry（不建档、不发 ID）');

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
  return { M: ctx.WorldAxis.strangerFace, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.meet({ face: 'f', marks: ['scar'] }).reason === 'disabled', 'D1: 关闭时 meet 回 disabled');
a(off.M.name({ face: 'f', name: '陈九' }).reason === 'disabled', 'D2: 关闭时 name 回 disabled');
a(off.M.recall({ mark: 'scar' }).reason === 'disabled', 'D3: 关闭时 recall 回 disabled');
a(off.M.match({ marks: ['scar'] }).reason === 'disabled', 'D4: 关闭时 match 回 disabled');
a(off.data.strangerFace === undefined, 'D5: 关闭时零 store 写');

// ── D6 记下一张没有名字的脸（核心 ①）───────────────────────────
const e = mk({});
const m1 = e.M.meet({ face: 'F1', marks: ['scar', 'indigo', 'lisp'] });
a(m1.ok === true && m1.name === '', 'D6: 记下 F1，**名字恒为空串**（本台不发明名字）');
a(m1.words.length === 3, 'D7: 三处记号都记下（' + m1.words.join('、') + '）');
a(m1.faceWord.indexOf('那个') === 0 && m1.faceWord.indexOf('的人') > 0,
  'D8: 给出「那个……的人」的叫法（' + m1.faceWord + '）—— 不靠名字也能指认');
a(m1.faceWord.indexOf('疤') >= 0, 'D9: 最抓眼的记号排在最前（' + m1.faceWord + '）');

// ── D10 后来知道名字（升格，核心 ②）──────────────────────────
const nm = e.M.name({ face: 'F1', name: '陈九' });
a(nm.ok === true && nm.name === '陈九', 'D10: F1 升格为「陈九」');
a(nm.wasAnonymous === true, 'D11: 回执标明「原本是无名的」（' + nm.wasAnonymous + '）');
a(nm.note.indexOf('elsewhere') >= 0, 'D12: 回执明说「建档仍须走 elsewhere 的门槛」');
const nm2 = e.M.name({ face: 'F1', name: '张四' });
a(nm2.reason === 'already-named', 'D13: 再给一次名字 ⇒ already-named（不许静默改名）');
a(nm2.existing === '陈九', 'D14: 拒收回执带回原名（' + nm2.existing + '）—— 认错与冒名分得开');
a(e.M.read({ face: 'F1' }).name === '陈九', 'D15: 名字仍是陈九（拒收不是执行）');
a(e.M.read({ face: 'F1' }).anonymous === false, 'D16: 升格后 anonymous=false');

// ── D17 记号必须认识（核心 ③）──────────────────────────────────
const badMark = e.M.meet({ face: 'F2', marks: ['帅'] });
a(badMark.reason === 'bad-mark', 'D17: 自由文本「帅」⇒ bad-mark（记号是封闭表，不是随口一说）');
a(badMark.allowed.length === 14, 'D18: 拒收回执列出 14 个可用记号');
a(e.M.meet({ face: 'F2', marks: [] }).reason === 'missing-marks', 'D19: 空记号 ⇒ missing-marks');
a(e.M.meet({ face: 'F2' }).reason === 'missing-marks', 'D20: 不给 marks ⇒ missing-marks');
a(e.M.meet({ marks: ['scar'] }).reason === 'missing-face', 'D21: 不给 face ⇒ missing-face');

// ── D22 记号去重与上限 ─────────────────────────────────────────
const dup = e.M.meet({ face: 'F3', marks: ['scar', 'scar', 'tall'] });
a(dup.marks.length === 2, 'D22: 重复记号去重（3 个输入 → 2 个）');
const capM = mk({});
capM.M.setSettings({ maxMarks: 2 });
const capped = capM.M.meet({ face: 'F4', marks: ['scar', 'tall', 'thin', 'old'] });
a(capped.marks.length === 2, 'D23: 记号数被压在上限 2（实际 ' + capped.marks.length + '）');

// ── D24 一个记号可能不止一个人（核心 ④）──────────────────────
const m2 = mk({});
m2.M.meet({ face: 'A', marks: ['scar', 'indigo'] });
m2.M.meet({ face: 'B', marks: ['scar', 'tall'] });
const rc = m2.M.recall({ mark: 'scar' });
a(rc.ok === true && rc.count === 2, 'D24: 凭「疤」找到 2 个人（' + rc.count + '）');
a(rc.ambiguous === true, 'D25: 如实报 ambiguous=true —— 「那个有疤的」说不清是谁');
a(rc.note.indexOf('不止一个人') >= 0, 'D26: 说明里点明「不止一个人」');
const rc2 = m2.M.recall({ mark: 'indigo' });
a(rc2.count === 1 && rc2.ambiguous === false, 'D27: 凭「靛蓝」只找到 1 个人（不误报歧义）');
a(m2.M.recall({ mark: 'blind' }).reason === 'no-match', 'D28: 没有的记号 ⇒ no-match（与 bad-mark 分开）');
a(m2.M.recall({ mark: '帅' }).reason === 'bad-mark', 'D29: 不认识的记号 ⇒ bad-mark');

// ── D30 匹配要可复算（核心 ⑤）────────────────────────────────
const cmp = m2.M.compare(['scar', 'indigo'], ['scar', 'indigo', 'tall']);
a(cmp.score > 0 && cmp.score < 1, 'D30: 部分命中时分数在 (0,1)（' + cmp.score + '）');
a(cmp.parts.length === 3, 'D31: 逐记号给出命中情况（' + cmp.parts.length + ' 条）');
a(cmp.parts.every(function (p) { return p.mark && typeof p.hit === 'boolean'; }),
  'D32: 每条都标明 mark 与 hit');
const manual = Math.round((cmp.hitWeight / cmp.totalWeight) * 10000) / 10000;
a(Math.abs(manual - cmp.score) < 0.0002,
  'D33: 人手把 hitWeight / totalWeight 除一遍，与引擎一致（' + manual + ' ≈ ' + cmp.score + '）');
a(m2.M.compare(['scar'], ['scar']).score === 1, 'D34: 完全相同时分数恰为 1');
a(m2.M.compare(['scar'], ['tall']).score === 0, 'D35: 毫无交集时分数为 0');
// 关键：只凭一个记号命中，不该得满分（分母是并集）
//   0.5455 = 3 / (3+1.5+1)：疤的权重 3 对并集权重 5.5。
//   **判据用 nameAt 阈值（0.6）而不是随手写的 0.5** —— 本台自己就是这么定「够不够认」的。
const oneHit = m2.M.compare(['scar'], ['scar', 'indigo', 'tall']);
a(oneHit.score < 0.6, 'D36: 只凭一个「疤」命中三记号的脸，分数只有 ' + oneHit.score + '（< nameAt 0.6）—— 别急着认');

// ── D37 match 的阈值判定 ─────────────────────────────────────
const m3 = mk({});
m3.M.meet({ face: 'X', marks: ['scar', 'indigo', 'lisp'] });
const hit = m3.M.match({ marks: ['scar', 'indigo', 'lisp'] });
a(hit.ok === true && hit.best.score === 1 && hit.confident === true,
  'D37: 三记号全中 ⇒ score 1 且 confident=true（阈值 ' + hit.threshold + '）');
const miss = m3.M.match({ marks: ['tall', 'thin', 'old'] });
a(miss.best.score === 0 && miss.confident === false, 'D38: 毫无交集 ⇒ score 0 且 confident=false');
a(miss.note.indexOf('别急着认') >= 0, 'D39: 不够像时说明写「别急着认」');
a(m3.M.match({ marks: ['scar'] }).confident === false,
  'D40: 只凭一个「疤」不足以认定（score ' + m3.M.match({ marks: ['scar'] }).best.score + ' < 阈值）');
const ranked = m3.M.match({ marks: ['scar', 'indigo', 'lisp'] }).ranked;
a(ranked.length === 1, 'D41: ranked 列出全部候选（' + ranked.length + ' 个）');
a(ranked[0].score >= ranked[ranked.length - 1].score, 'D42: ranked 按分数降序');

// ── D43 有界（核心 ⑥）────────────────────────────────────────
const capF = mk({});
capF.M.setSettings({ maxFaces: 4 });
['f1', 'f2', 'f3', 'f4'].forEach(function (f) { capF.M.meet({ face: f, marks: ['tall'] }); });
const overF = capF.M.meet({ face: 'f5', marks: ['tall'] });
a(overF.reason === 'too-many-faces', 'D43: 脸数超上限 ⇒ too-many-faces（' + overF.cap + '/' + overF.got + '）');
a(capF.M.meet({ face: 'f1', marks: ['tall', 'thin'] }).ok === true, 'D44: 给已有的脸补记号不受此限');

// ── D45 拒收码 ────────────────────────────────────────────────
const rr = mk({});
a(rr.M.name({ face: 'zzz', name: 'x' }).reason === 'not-tracked', 'D45: 给没见过的脸命名 ⇒ not-tracked');
a(rr.M.name({ name: '陈九' }).reason === 'missing-face', 'D46: 命名缺 face ⇒ missing-face（原先写错了：传了 face 却期望 missing-face）');
rr.M.meet({ face: 'q', marks: ['tall'] });
a(rr.M.name({ face: 'q' }).reason === 'missing-name', 'D47: 命名缺 name ⇒ missing-name');
a(rr.M.match({}).reason === 'missing-marks', 'D48: match 缺 marks ⇒ missing-marks');
a(rr.M.match({ marks: ['帅'] }).reason === 'bad-mark', 'D49: match 传不认识的记号 ⇒ bad-mark');
a(mk({}).M.match({ marks: ['scar'] }).reason === 'no-match', 'D50: 一张脸都没有时 match ⇒ no-match');

// ── D51 view ─────────────────────────────────────────────────
const vw = mk({});
vw.M.meet({ face: 'a', marks: ['scar', 'indigo'] });
vw.M.meet({ face: 'b', marks: ['scar', 'tall'] });
vw.M.name({ face: 'a', name: '陈九' });
const v = vw.M.view();
a(v.faces === 2 && v.named === 1 && v.anonymous === 1,
  'D51: view 报 2 张脸 / 1 有名 / 1 无名（' + v.faces + '/' + v.named + '/' + v.anonymous + '）');
a(v.common[0].mark === 'scar' && v.common[0].count === 2, 'D52: 最常见记号是「疤」（2 人）');
a(v.markWords.length === 14, 'D53: view 暴露 14 个记号及其权重');
a(v.storeKey === 'strangerFace', 'D54: view 暴露 storeKey');

// ── E 边界 ───────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ maxFaces: 9999, maxMarks: 99, nameAt: 99 });
a(st.ok === true && st.settings.maxFaces === 256 && st.settings.maxMarks === 12 && st.settings.nameAt === 0.95,
  'E1: settings 越界夹回（maxFaces 256 / maxMarks 12 / nameAt 0.95）');
const bad = mk({ data: { strangerFace: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 strangerFace 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.meet({ face: 'a', marks: ['tall'] });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.meet({ face: 'a', marks: ['tall'] });
a(clr.M.clear().ok === true && clr.M.view().faces === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 让 meet 自己编个名字 —— D6 应当当场变红
const n1src = broken("const out = { ok: true, face: face, marks: marks.slice(), words: wordsOf(marks),\n      name: (stored && stored.name) || '',",
  "const out = { ok: true, face: face, marks: marks.slice(), words: wordsOf(marks),\n      name: (stored && stored.name) || ('无名' + face),", 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  const r0 = nb.M.meet({ face: 'F1', marks: ['scar'] });
  a(r0.name !== '', 'N1: 破坏后 meet 自己编了名字（「' + r0.name + '」）—— D6 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.meet({ face: 'F1', marks: ['scar'] }).name === '', 'N1-反证: 真引擎上名字恒为空 —— 破坏与真值的差异是真的');
}

// N2 让名字可以随便改 —— D13/D15 应当当场变红
const n2src = broken("if (stored.name) {\n      stat.refused++; stat.lastReason = 'already-named';",
  "if (false) {\n      stat.refused++; stat.lastReason = 'already-named';", 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  nb.M.meet({ face: 'F1', marks: ['scar'] });
  nb.M.name({ face: 'F1', name: '陈九' });
  const r0 = nb.M.name({ face: 'F1', name: '张四' });
  a(r0.ok === true && nb.M.read({ face: 'F1' }).name === '张四',
    'N2: 破坏后名字被静默改成张四 —— D13/D15 当场变红，破坏有效');
  const nc = mk({});
  nc.M.meet({ face: 'F1', marks: ['scar'] });
  nc.M.name({ face: 'F1', name: '陈九' });
  a(nc.M.name({ face: 'F1', name: '张四' }).reason === 'already-named',
    'N2-反证: 真引擎回 already-named —— 破坏与真值的差异是真的');
}

// N3 让记号校验失效（自由文本也能进）—— D17 应当当场变红
const n3src = broken('if (bad.length) {', 'if (false) {', 'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  const r0 = nb.M.meet({ face: 'F2', marks: ['帅'] });
  a(r0.ok === true, 'N3: 破坏后自由文本「帅」也能当记号（ok=true）—— D17 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.meet({ face: 'F2', marks: ['帅'] }).reason === 'bad-mark',
    'N3-反证: 真引擎回 bad-mark —— 破坏与真值的差异是真的');
}

// N4 让分母变成「查询权重」（一个记号就能满分）—— D36 应当当场变红
const n4src = broken('const score = totalW > 0 ? Math.round((hitW / totalW) * 10000) / 10000 : 0;',
  'const score = hitW > 0 ? 1 : 0;', 'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  a(nb.M.compare(['scar'], ['scar', 'indigo', 'tall']).score === 1,
    'N4: 破坏后只凭一个「疤」就得了满分 1 —— D36 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.compare(['scar'], ['scar', 'indigo', 'tall']).score < 0.6,
    'N4-反证: 真引擎上只有 ' + nc.M.compare(['scar'], ['scar', 'indigo', 'tall']).score + ' —— 破坏与真值的差异是真的');
}

// N5 让 face 上限失效 —— D43 应当当场变红
const n5src = broken('if (!stored && cur.ok && cur.rows.length >= capF) {', 'if (false) {', 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  nb.M.setSettings({ maxFaces: 4 });
  ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'].forEach(function (f) { nb.M.meet({ face: f, marks: ['tall'] }); });
  a(nb.M.view().faces === 6, 'N5: 破坏后建了 6 张脸 —— D43 当场变红，破坏有效');
  const nc = mk({});
  nc.M.setSettings({ maxFaces: 4 });
  ['f1', 'f2', 'f3', 'f4', 'f5'].forEach(function (f) { nc.M.meet({ face: f, marks: ['tall'] }); });
  a(nc.M.view().faces === 4, 'N5-反证: 真引擎卡在 4 张 —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX11: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
