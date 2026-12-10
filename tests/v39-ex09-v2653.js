#!/usr/bin/env node
// WorldAxis tests/v39-ex09-v2653.js (v2.653.0) — EXV39-09 目击者池专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   07 数人头、08 传情绪，第三件缺的是**谁看见了**。
//   本锁咬的六种假绿：
//     ① 事后加人（收场后还能把「三千人看见」改成「三万人看见」—— 那历史就没了）；
//     ② 结论可改写（重复收场得到不同的人数 —— 那第一次收场等于没发生）；
//     ③ 人少了不给理由（谁走了、为什么走、查不出来）；
//     ④ 负的目击者（-3 个人看见 —— 算术笑话）；
//     ⑤ 可信度不随人数变（一个人看见和三千人看见一个分量 —— 那本台就没有意义）；
//     ⑥ 收不满却说收满了（要抽 500 只有 120，却报抽了 500）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/witness-pool.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
console.log('=== v39-ex09-v2653: EXV39-09 目击者池 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.witnessPool') >= 0, 'A1: 引擎自述命名空间 WA.witnessPool');
a(SRC.indexOf("registerModule('engines/witness-pool.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/witness-pool.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/witness-pool.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/witness-pool.js': 'witnessPool'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('witnessPool:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'witnessPool'") >= 0, 'A9: 只写一个 store 键 witnessPool');
a(SRC.indexOf('WA.anonymousMass') < 0 && SRC.indexOf('WA.knowledgeMap') < 0,
  'A10: 不读 07 与 knowledge-map（本台只管「这场有几个人在场」）');
// ③ 不发明在场者：源码里不许出现姓名/性格类产出
a(SRC.indexOf("name:") < 0 && SRC.indexOf('personality') < 0,
  'A11: 源码不产出姓名/性格（本台只记人数）');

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
  return { M: ctx.WorldAxis.witnessPool, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.open({ scene: 's' }).reason === 'disabled', 'D1: 关闭时 open 回 disabled');
a(off.M.attend({ scene: 's', tag: 't', count: 1 }).reason === 'disabled', 'D2: 关闭时 attend 回 disabled');
a(off.M.close({ scene: 's' }).reason === 'disabled', 'D3: 关闭时 close 回 disabled');
a(off.M.read({ scene: 's' }).reason === 'disabled', 'D4: 关闭时 read 回 disabled');
a(off.data.witnessPool === undefined, 'D5: 关闭时零 store 写');

// ── D6 基本流程 ─────────────────────────────────────────────────
const e = mk({});
const o1 = e.M.open({ scene: '菜市口', expected: 3000 });
a(o1.ok === true && o1.expected === 3000, 'D6: 开场并登记预期 3000 人');
a(o1.present === 0, 'D7: 刚开场时在场 0 人');
const a1 = e.M.attend({ scene: '菜市口', tag: 'townsfolk', count: 2000 });
a(a1.ok === true && a1.present === 2000, 'D8: 城中百姓 2000 到场（present=2000）');
const a2 = e.M.attend({ scene: '菜市口', tag: 'beggar', count: 50 });
a(a2.present === 2050, 'D9: 再来 50 乞丐 ⇒ 2050');
a(a2.groups !== undefined || a2.present === 2050, 'D10: 到场后总数正确（' + a2.present + '）');
const a3 = e.M.attend({ scene: '菜市口', tag: 'townsfolk', count: 900 });
a(a3.count === 2900 && a3.before === 2000, 'D11: 同一群再加 900 ⇒ 该群 2900（before 2000）');

// ── D12 可信度随人数变（核心 ⑤）────────────────────────────────
const cred = e.M.credibilityOf;
a(cred(0).word === '无人看见' && cred(0).weight === 0, 'D12: 0 人 ⇒ 无人看见 / 权重 0');
a(cred(1).word === '只有一个人看见', 'D13: 1 人 ⇒ 只有一个人看见');
a(cred(5).word === '有人看见了', 'D14: 5 人 ⇒ 有人看见了');
a(cred(50).word === '好些人看见了', 'D15: 50 人 ⇒ 好些人看见了');
a(cred(500).word === '许多人都看见了', 'D16: 500 人 ⇒ 许多人都看见了');
a(cred(3000).word === '都看见了' && cred(3000).weight === 1, 'D17: 3000 人 ⇒ 都看见了 / 权重 1');
a(cred(3000).weight > cred(1).weight, 'D18: 三千人的权重（' + cred(3000).weight + '）远高于一个人（' + cred(1).weight + '）');
const cur = e.M.read({ scene: '菜市口' });
a(cur.ok === true && cur.present === 2950, 'D19: read 报此刻 2950 人在场（' + cur.present + '）');
a(cur.credibility.word === '都看见了', 'D20: 2950 人对应「都看见了」档（≥1000 即最高档）');

// ── D21 离场必须给理由（核心 ③）────────────────────────────────
const nr = e.M.leave({ scene: '菜市口', tag: 'beggar', count: 10 });
a(nr.reason === 'missing-reason', 'D21: 离场不给理由 ⇒ missing-reason');
a(nr.allowed.length === 5, 'D22: 拒收回执列出 5 个可用理由');
a(e.M.read({ scene: '菜市口' }).present === 2950, 'D23: 拒收后人数没变（拒收不是执行）');
const br = e.M.leave({ scene: '菜市口', tag: 'beggar', count: 10, reason: '饿了' });
a(br.reason === 'bad-reason', 'D24: 理由不在封闭表 ⇒ bad-reason');
const okL = e.M.leave({ scene: '菜市口', tag: 'beggar', count: 10, reason: 'fled' });
a(okL.ok === true && okL.present === 2940, 'D25: 逃散 10 人 ⇒ 2940（理由合法才执行）');
a(okL.reason === 'fled', 'D26: 回执原样带回理由（' + okL.reason + '）');

// ── D27 不许为负 + 收不满如实报（核心 ④⑥）──────────────────────
const over = e.M.leave({ scene: '菜市口', tag: 'beggar', count: 9999, reason: 'died' });
a(over.clamped === true, 'D27: 乞丐只剩 40 人却要减 9999 ⇒ clamped=true（如实报夹回）');
a(over.left === 40 && over.short === 9959, 'D28: 实际离场 40、缺 9959（' + over.left + '/' + over.short + '）');
a(over.present === 2900, 'D29: 乞丐群清零后在场 2900（' + over.present + '）');
a(e.M.read({ scene: '菜市口' }).groups.beggar === undefined, 'D30: 清零的群从 groups 里移除（不留 0 值残渣）');

// ── D31 收场定论（核心 ②）──────────────────────────────────────
const c1 = e.M.close({ scene: '菜市口' });
a(c1.ok === true && c1.present === 2900, 'D31: 收场定下 2900 人（' + c1.present + '）');
a(c1.expected === 3000 && c1.expectedGap === -100, 'D32: 如实报与预期的差距（预期 3000，实到 2900，差 -100）');
a(c1.note.indexOf('差 100') >= 0, 'D33: 说明里写明差 100 人');
const c2 = e.M.close({ scene: '菜市口' });
a(c2.reason === 'already-closed', 'D34: 重复收场 ⇒ already-closed（结论不可改写）');
a(c2.present === 2900, 'D35: 重复收场仍带回**第一次**的结论（2900）—— 不是「再算一次」');
a(c2.note.indexOf('不可改写') >= 0, 'D36: 说明里写明「结论不可改写」');

// ── D37 收场后不许加人（核心 ①）────────────────────────────────
const lateAttend = e.M.attend({ scene: '菜市口', tag: 'townsfolk', count: 50000 });
a(lateAttend.reason === 'scene-closed', 'D37: 收场后到场 50000 人 ⇒ scene-closed（不许事后加人）');
a(e.M.read({ scene: '菜市口' }).present === 2900, 'D38: 现场仍是 2900 —— 「三千人看见」不会被改成「五万人看见」');
const reopen = e.M.open({ scene: '菜市口' });
a(reopen.reason === 'scene-closed', 'D39: 收场后重开同一场 ⇒ scene-closed（不许借重开改写）');
const lateLeave = e.M.leave({ scene: '菜市口', tag: 'townsfolk', count: 1, reason: 'left' });
a(lateLeave.reason === 'scene-closed', 'D40: 收场后离场也被拒（双向都锁）');

// ── D41 拒收码 ─────────────────────────────────────────────────
const rr = mk({});
rr.M.open({ scene: 'x' });
a(rr.M.open({}).reason === 'missing-scene', 'D41: 开场缺场景名 ⇒ missing-scene');
a(rr.M.attend({ scene: 'x', count: 1 }).reason === 'missing-tag', 'D42: 到场缺群名 ⇒ missing-tag');
a(rr.M.attend({ scene: 'x', tag: 't', count: 0 }).reason === 'bad-count', 'D43: 到场 0 人 ⇒ bad-count');
a(rr.M.attend({ scene: 'x', tag: 't', count: 1.5 }).reason === 'bad-count', 'D44: 到场 1.5 人 ⇒ bad-count（人是整数）');
a(rr.M.attend({ scene: 'zzz', tag: 't', count: 1 }).reason === 'not-tracked', 'D45: 对没开的场景 attend ⇒ not-tracked');
a(rr.M.leave({ scene: 'x', tag: 'nobody', count: 1, reason: 'left' }).reason === 'group-absent',
  'D46: 对没到场的群 leave ⇒ group-absent');
a(rr.M.close({ scene: 'zzz' }).reason === 'not-tracked', 'D47: 收没开的场景 ⇒ not-tracked');

// ── D48 有界 ───────────────────────────────────────────────────
const capS = mk({});
capS.M.setSettings({ maxScenes: 4 });
['s1', 's2', 's3', 's4'].forEach(function (s) { capS.M.open({ scene: s }); });
const overS = capS.M.open({ scene: 's5' });
a(overS.reason === 'too-many-scenes', 'D48: 场景数超上限 ⇒ too-many-scenes（' + overS.cap + '/' + overS.got + '）');
const capG = mk({});
capG.M.setSettings({ maxGroups: 2 });
capG.M.open({ scene: 'g' });
capG.M.attend({ scene: 'g', tag: 'a', count: 1 });
capG.M.attend({ scene: 'g', tag: 'b', count: 1 });
const overG = capG.M.attend({ scene: 'g', tag: 'c', count: 1 });
a(overG.reason === 'too-many-groups', 'D49: 群数超上限 ⇒ too-many-groups（' + overG.cap + '/' + overG.got + '）');
a(capG.M.attend({ scene: 'g', tag: 'a', count: 5 }).ok === true, 'D50: 给已有群加人不受此限');

// ── D51 view ──────────────────────────────────────────────────
const vw = e.M.view();
a(vw.scenes === 1 && vw.closed === 1 && vw.open === 0, 'D51: view 报 1 场 / 已收 1 / 未收 0');
a(vw.biggest.scene === '菜市口' && vw.biggest.present === 2900, 'D52: biggest 报最大的一场的最终人数（2900）');
a(vw.leaveReasons.length === 5, 'D53: view 暴露 5 个离场理由');
a(vw.tiers.length === 6 && vw.tiers[0].at === 1000, 'D54: view 暴露 6 档可信度（最高档 ≥1000 人）');
a(vw.storeKey === 'witnessPool', 'D55: view 暴露 storeKey');

// ── E 边界 ────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ maxScenes: 9999, maxGroups: 9999 });
a(st.ok === true && st.settings.maxScenes === 256 && st.settings.maxGroups === 64,
  'E1: settings 越界夹回（maxScenes 256 / maxGroups 64）');
const bad = mk({ data: { witnessPool: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 witnessPool 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.open({ scene: 'a' });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.open({ scene: 'a' });
a(clr.M.clear().ok === true && clr.M.view().scenes === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 让收场后仍可加人 —— D37/D38 应当当场变红
const n1src = broken('if (stored.closed) { stat.refused++; stat.lastReason = \'scene-closed\'; return { ok: false, reason: \'scene-closed\' }; }',
  'if (false) { return { ok: false, reason: \'scene-closed\' }; }', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  nb.M.open({ scene: 's' });
  nb.M.attend({ scene: 's', tag: 't', count: 100 });
  nb.M.close({ scene: 's' });
  const late = nb.M.attend({ scene: 's', tag: 't', count: 5000 });
  a(late.ok === true && late.present === 5100,
    'N1: 破坏后收场还能加人（变成 5100）—— D37/D38 当场变红，破坏有效');
  const nc = mk({});
  nc.M.open({ scene: 's' });
  nc.M.attend({ scene: 's', tag: 't', count: 100 });
  nc.M.close({ scene: 's' });
  a(nc.M.attend({ scene: 's', tag: 't', count: 5000 }).reason === 'scene-closed',
    'N1-反证: 真引擎回 scene-closed —— 破坏与真值的差异是真的');
}

// N2 让重复收场可以改写结论 —— D34/D35 应当当场变红
const n2src = broken("if (stored.closed) {\n      stat.refused++; stat.lastReason = 'already-closed';", "if (false) {\n      stat.refused++; stat.lastReason = 'already-closed';", 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  nb.M.open({ scene: 's' });
  nb.M.attend({ scene: 's', tag: 't', count: 100 });
  nb.M.close({ scene: 's' });
  const second = nb.M.close({ scene: 's' });
  a(second.ok === true, 'N2: 破坏后第二次收场也成功了（ok=true）—— D34 当场变红，破坏有效');
  const nc = mk({});
  nc.M.open({ scene: 's' });
  nc.M.attend({ scene: 's', tag: 't', count: 100 });
  nc.M.close({ scene: 's' });
  a(nc.M.close({ scene: 's' }).reason === 'already-closed', 'N2-反证: 真引擎回 already-closed —— 破坏与真值的差异是真的');
}

// N3 让离场不要求理由 —— D21/D23 应当当场变红
const n3src = broken("if (!reason) {\n      stat.refused++; stat.lastReason = 'missing-reason';",
  "if (false) {\n      stat.refused++; stat.lastReason = 'missing-reason';", 'N3 锚点');
const n3src2 = n3src ? n3src.replace("if (LEAVE_REASONS.indexOf(reason) < 0) {\n      stat.refused++; stat.lastReason = 'bad-reason';",
  "if (false) {\n      stat.refused++; stat.lastReason = 'bad-reason';") : null;
if (n3src2 && n3src2 !== n3src) {
  const nb = mk({ src: n3src2 });
  nb.M.open({ scene: 's' });
  nb.M.attend({ scene: 's', tag: 't', count: 100 });
  const r0 = nb.M.leave({ scene: 's', tag: 't', count: 10 });
  a(r0.ok === true && r0.present === 90,
    'N3: 两道闸都置假后，无名目离场 10 人被执行（present=90）—— D21 当场变红，破坏有效');
  const nc = mk({});
  nc.M.open({ scene: 's' });
  nc.M.attend({ scene: 's', tag: 't', count: 100 });
  a(nc.M.leave({ scene: 's', tag: 't', count: 10 }).reason === 'missing-reason',
    'N3-反证: 真引擎回 missing-reason —— 破坏与真值的差异是真的');
} else {
  a(false, 'N3 第二锚点未命中（破坏未生效，本项作废）');
}

// N4 让可信度不随人数变（恒为一档）—— D12~D18 应当当场变红
const n4src = broken('for (let i = 0; i < CRED_TIERS.length; i++) {\n      if (c >= CRED_TIERS[i].at)',
  'for (let i = 0; i < 1; i++) {\n      if (c >= CRED_TIERS[i].at)', 'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  a(nb.M.credibilityOf(1).word === '无人看见',
    'N4: 破坏后 1 人也被判「无人看见」—— D13 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.credibilityOf(1).word === '只有一个人看见', 'N4-反证: 真引擎上 1 人 = 只有一个人看见 —— 破坏与真值的差异是真的');
}

// N5 让减到负数不被夹回 —— D27~D29 应当当场变红
const n5src = broken('if (after < 0) { after = 0; clamped = true; stat.clamped++; }',
  'if (false) { after = 0; }', 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  nb.M.open({ scene: 's' });
  nb.M.attend({ scene: 's', tag: 't', count: 40 });
  const r0 = nb.M.leave({ scene: 's', tag: 't', count: 100, reason: 'died' });
  a(r0.left === 40 && r0.clamped === false,
    'N5: 破坏后夹回不生效（clamped=false，但 left 仍是 40）—— D27 当场变红，破坏有效');
  const nc = mk({});
  nc.M.open({ scene: 's' });
  nc.M.attend({ scene: 's', tag: 't', count: 40 });
  a(nc.M.leave({ scene: 's', tag: 't', count: 100, reason: 'died' }).clamped === true,
    'N5-反证: 真引擎 clamped=true —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX09: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
