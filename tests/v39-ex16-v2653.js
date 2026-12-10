#!/usr/bin/env node
// WorldAxis tests/v39-ex16-v2653.js (v2.653.0) — EXV39-16 主角引力专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   前面三台管「巧几次 / 欠多少 / 装几件」；本台管更根上的事：
//   **世界的一切为什么都绕着同一个人转。** 单看每件都能解释，
//   合起来就是「这个世界只有一个人有重力，别的都是等着被吸过来的碎石」。
//   本锁咬的六种假绿：
//     ① 远处的巧合与近处同价（那「引力」就没有强度之分）；
//     ② 台下的事不能抵账（世界只剩主角一个方向）；
//     ③ 净引力能被刷成负数（塞垃圾场面然后理直气壮再来一次巧合）；
//     ④ 距离/规模可以随手给数字（那引力没有量纲，也就无法比较）；
//     ⑤ 相关性越界也接受（0 = 无关却 cast；>3 = 一笔顶三笔）；
//     ⑥ 逐笔账不可复算（只给结果不给每笔的加减）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/protagonist-gravity.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
console.log('=== v39-ex16-v2653: EXV39-16 主角引力 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.protagonistGravity') >= 0, 'A1: 引擎自述命名空间 WA.protagonistGravity');
a(SRC.indexOf("registerModule('engines/protagonist-gravity.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/protagonist-gravity.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/protagonist-gravity.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/protagonist-gravity.js': 'protagonistGravity'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('protagonistGravity:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'protagonistGravity'") >= 0, 'A9: 只写一个 store 键 protagonistGravity');
a(SRC.indexOf('WA.causal') < 0 && SRC.indexOf('WA.focus') < 0 && SRC.indexOf('WA.spotlight') < 0,
  'A10: 不读 causal / focus / spotlight（因果、镜头、引力是三件事）');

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
  return { M: ctx.WorldAxis.protagonistGravity, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.cast({ event: 'e' }).reason === 'disabled', 'D1: 关闭时 cast 回 disabled');
a(off.M.offstage({ what: 'w' }).reason === 'disabled', 'D2: 关闭时 offstage 回 disabled');
a(off.M.balance().reason === 'disabled', 'D3: 关闭时 balance 回 disabled');
a(off.data.protagonistGravity === undefined, 'D4: 关闭时零 store 写');

// ── D5 距离决定代价（核心 ①）──────────────────────────────────
const e = mk({});
const near = e.M.cast({ event: '客栈里的口角', distance: 'sameTown', relevance: 1 });
a(near.ok === true && near.cost === 1, 'D5: 同城 + 相关性 1 ⇒ 代价 1（' + near.cost + '）');
const far = e.M.cast({ event: '异国的王位更迭', distance: 'otherKingdom', relevance: 1 });
a(far.cost === 2.5, 'D6: 异国 + 相关性 1 ⇒ 代价 2.5（1 × (1+1.5)）');
const edge = e.M.cast({ event: '天涯海角的传闻', distance: 'endsOfEarth', relevance: 1 });
a(edge.cost === 3.5, 'D7: 天涯 + 相关性 1 ⇒ 代价 3.5（1 × (1+2.5)）');
a(edge.cost > far.cost && far.cost > near.cost,
  'D8: **越远的事被送到主角面前，代价越高**（' + near.cost + ' < ' + far.cost + ' < ' + edge.cost + '）');

// ── D9 台下的事能抵账（核心 ②）────────────────────────────────
const b = mk({});
b.M.cast({ event: 'e1', distance: 'endsOfEarth', relevance: 2 });   // cost 2*3.5=7
const bs1 = b.M.balance();
a(bs1.net === 7 && bs1.over === false, 'D9: 一笔天涯巧合 ⇒ 净引力 7（限 8，未超）');
const os1 = b.M.offstage({ what: '南边的县在闹瘟疫', scale: 'major' });
a(os1.credit === 3, 'D10: 一件大事 ⇒ 抵扣 3');
a(os1.net === 4, 'D11: 净引力降到 4（7 − 3）');
b.M.offstage({ what: '别处的婚礼', scale: 'minor' });   // -1
b.M.offstage({ what: '一条商路改道', scale: 'moderate' }); // -2
const bs2 = b.M.balance();
a(bs2.net === 1, 'D12: 再抵 3 ⇒ 净引力 1（' + bs2.net + '）');
a(bs2.verdict === '尚可', 'D13: 判定「尚可」（1 ≤ 8×0.5）');
a(bs2.offstageRatio === 0.75, 'D14: 台下比 0.75（4 笔里 3 笔是台下）');

// ── D15 净引力不许为负（核心 ③）──────────────────────────────
const neg = mk({});
neg.M.cast({ event: 'e', distance: 'sameTown', relevance: 1 });   // 1
neg.M.offstage({ what: 'w1', scale: 'major' });  // -3
neg.M.offstage({ what: 'w2', scale: 'major' });  // -3
const nb = neg.M.balance();
a(nb.net === 0, 'D15: 抵扣超过台上时净引力夹在 0（不是 -5）—— 台下只能抵消，不能倒欠');
a(nb.verdict === '世界不围着任何人转', 'D16: 净引力 0 时判定「世界不围着任何人转」');
a(nb.credit > nb.cast, 'D17: 但台下累计抵扣仍如实报（' + nb.credit + ' > ' + nb.cast + '）');

// ── D18 距离/规模必须认识（核心 ④）────────────────────────────
const rr = mk({});
const bd = rr.M.cast({ event: 'e', distance: 'nextGalaxy' });
a(bd.reason === 'bad-distance', 'D18: 距离传 nextGalaxy ⇒ bad-distance');
a(bd.allowed.length === 5 && bd.allowed.indexOf('sameTown') >= 0,
  'D19: 拒收回执列出 5 档距离（' + bd.allowed.join('/') + '）');
const bsc = rr.M.offstage({ what: 'w', scale: 'apocalyptic' });
a(bsc.reason === 'bad-scale', 'D20: 规模传 apocalyptic ⇒ bad-scale');
a(bsc.allowed.length === 3, 'D21: 拒收回执列出 3 档规模');

// ── D22 相关性越界（核心 ⑤）──────────────────────────────────
a(rr.M.cast({ event: 'e', relevance: 0 }).reason === 'bad-relevance',
  'D22: 相关性 0 ⇒ bad-relevance（0 等于无关，不该 cast）');
a(rr.M.cast({ event: 'e', relevance: 5 }).reason === 'bad-relevance',
  'D23: 相关性 5 ⇒ bad-relevance（>3 请拆成多笔）');
a(rr.M.cast({ event: 'e', relevance: 3 }).ok === true, 'D24: 相关性 3 是合法上界');

// ── D25 逐笔可复算（核心 ⑥）─────────────────────────────────
const rp = mk({});
rp.M.cast({ event: 'A', distance: 'endsOfEarth', relevance: 1 });  // +3.5
rp.M.cast({ event: 'B', distance: 'sameTown', relevance: 2 });      // +2
rp.M.offstage({ what: 'C', scale: 'minor' });                       // -1
const rep = rp.M.report();
a(rep.rows.length === 3, 'D25: 逐笔回执 3 条（' + rep.rows.length + '）');
a(rep.rows[0].delta === '+3.5' && rep.rows[1].delta === '+2' && rep.rows[2].delta === '-1',
  'D26: 每笔都标明加减（' + rep.rows.map(function (r) { return r.delta; }).join(' ') + '）');
a(rep.cast === 5.5 && rep.credit === 1 && rep.net === 4.5,
  'D27: 合计 +5.5 − 1 = 4.5（与逐笔一致）');
a(rep.check.indexOf('4.5') >= 0, 'D28: 回执写明「人手加减应得 4.5」');

// ── D29 超限判定 ─────────────────────────────────────────────
const over = mk({});
over.M.setSettings({ gravityLimit: 3 });
over.M.cast({ event: 'e1', distance: 'sameTown', relevance: 2 });  // 2
const o1 = over.M.cast({ event: 'e2', distance: 'sameTown', relevance: 2 }); // 4 > 3
a(o1.over === true, 'D29: 净引力 4 超过限 3 ⇒ over=true');
a(o1.note.indexOf('世界只为一个人掉头') >= 0, 'D30: 说明里点明「世界只为一个人掉头」');
const ob = over.M.balance();
a(ob.verdict === '只为一个人转', 'D31: 判定「只为一个人转」（' + ob.verdict + '）');
a(ob.note.indexOf('该给别处也发生点事') >= 0, 'D32: 提示「该给别处也发生点事了」');

// ── D33 有界 ─────────────────────────────────────────────────
const cap = mk({});
cap.M.setSettings({ maxRows: 8 });
for (let i = 0; i < 12; i++) cap.M.cast({ event: 'e' + i, distance: 'sameTown', relevance: 1 });
a(cap.data.protagonistGravity.length === 8, 'D33: 记录被压在 8 条（' + cap.data.protagonistGravity.length + '）');
a(cap.data.protagonistGravity[7].event === 'e11', 'D34: 留下的是最近一笔（' + cap.data.protagonistGravity[7].event + '）');
a(cap.M.balance().casts === 8, 'D35: 读数只算窗口内的 8 笔（' + cap.M.balance().casts + '）');

// ── D36 拒收码 ───────────────────────────────────────────────
a(rr.M.cast({}).reason === 'missing-event', 'D36: cast 缺 event ⇒ missing-event');
a(rr.M.offstage({}).reason === 'missing-what', 'D37: offstage 缺 what ⇒ missing-what');

// ── D38 view ─────────────────────────────────────────────────
const vw = mk({});
vw.M.cast({ event: 'a', distance: 'sameCounty', relevance: 1 });
vw.M.offstage({ what: 'b', scale: 'moderate' });
const v = vw.M.view();
a(v.casts === 1 && v.offstages === 1, 'D38: view 报 1 cast / 1 offstage（' + v.casts + '/' + v.offstages + '）');
a(v.distances.length === 5, 'D39: view 暴露 5 档距离');
a(v.scales.length === 3, 'D40: view 暴露 3 档规模');
// 手算：cast 1 × (1 + 0.3) = 1.3；offstage moderate = 2 ⇒ 1.3 − 2 = −0.7
//   **净引力夹在 floor（默认 0）以上** —— 所以期望值是 0 而不是 −0.7。
//   初版判据写了 `Math.round((1*1.3-2)*100)/100` = −0.7，那是在测「不做夹取」的错值。
a(v.net === 0, 'D41: net 与手算一致（1.3 − 2 = −0.7 ⇒ 夹在 0，实得 ' + v.net + '）');
a(v.storeKey === 'protagonistGravity', 'D42: view 暴露 storeKey');

// ── E 边界 ────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ maxRows: 9999, gravityLimit: 999, floor: 999 });
a(st.ok === true && st.settings.maxRows === 256 && st.settings.gravityLimit === 40 && st.settings.floor === 10,
  'E1: settings 越界夹回（256 / 40 / 10）');
const bad = mk({ data: { protagonistGravity: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 protagonistGravity 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.cast({ event: 'e' });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.cast({ event: 'e' });
a(clr.M.clear().ok === true && clr.M.view().casts === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 让距离不影响代价 —— D6~D8 应当当场变红
const n1src = broken('const cost = Math.round((relevance * (1 + dist)) * 100) / 100;',
  'const cost = Math.round(relevance * 100) / 100;', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  const r0 = nb.M.cast({ event: 'e', distance: 'endsOfEarth', relevance: 1 });
  a(r0.cost === 1, 'N1: 破坏后天涯与同城同价（' + r0.cost + '）—— D7/D8 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.cast({ event: 'e', distance: 'endsOfEarth', relevance: 1 }).cost === 3.5,
    'N1-反证: 真引擎上天涯代价 3.5 —— 破坏与真值的差异是真的');
}

// N2 让台下的事不能抵账 —— D11/D12 应当当场变红
const n2src = broken("else if (r.kind === 'offstage') credit += num(r.credit, 0);",
  "else if (r.kind === 'offstage') credit += 0;", 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  nb.M.cast({ event: 'e', distance: 'sameTown', relevance: 2 });  // 2
  nb.M.offstage({ what: 'w', scale: 'major' });                   // -3 → 应抵至 0
  a(nb.M.balance().net === 2, 'N2: 破坏后台下的事不能抵账（净引力仍 2）—— D11 当场变红，破坏有效');
  const nc = mk({});
  nc.M.cast({ event: 'e', distance: 'sameTown', relevance: 2 });
  nc.M.offstage({ what: 'w', scale: 'major' });
  a(nc.M.balance().net === 0, 'N2-反证: 真引擎上被抵到 0 —— 破坏与真值的差异是真的');
}

// N3 让净引力可以变负 —— D15 应当当场变红
const n3src = broken('net: Math.round(Math.max(floor, cast - credit) * 100) / 100 };',
  'net: Math.round((cast - credit) * 100) / 100 };', 'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  nb.M.cast({ event: 'e', distance: 'sameTown', relevance: 1 });
  nb.M.offstage({ what: 'w1', scale: 'major' });
  nb.M.offstage({ what: 'w2', scale: 'major' });
  a(nb.M.balance().net === -5, 'N3: 破坏后净引力被刷成 ' + nb.M.balance().net + '（负数）—— D15 当场变红，破坏有效');
  const nc = mk({});
  nc.M.cast({ event: 'e', distance: 'sameTown', relevance: 1 });
  nc.M.offstage({ what: 'w1', scale: 'major' });
  nc.M.offstage({ what: 'w2', scale: 'major' });
  a(nc.M.balance().net === 0, 'N3-反证: 真引擎上夹在 0 —— 破坏与真值的差异是真的');
}

// N4 让距离校验失效 —— D18 应当当场变红
const n4src = broken("if (dist === undefined) {\n      stat.refused++; stat.lastReason = 'bad-distance';",
  "if (false) {\n      stat.refused++; stat.lastReason = 'bad-distance';", 'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  const r0 = nb.M.cast({ event: 'e', distance: 'nextGalaxy', relevance: 1 });
  a(r0.reason !== 'bad-distance', 'N4: 破坏后随意距离也被接受（reason=' + r0.reason + '）—— D18 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.cast({ event: 'e', distance: 'nextGalaxy', relevance: 1 }).reason === 'bad-distance',
    'N4-反证: 真引擎回 bad-distance —— 破坏与真值的差异是真的');
}

// N5 让相关性不设上下界 —— D22/D23 应当当场变红
const n5src = broken('if (!isFinite(relevance) || relevance <= 0 || relevance > 3) {',
  'if (!isFinite(relevance)) {', 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  a(nb.M.cast({ event: 'e', relevance: 0 }).ok === true,
    'N5: 破坏后相关性 0 也被接受 —— D22 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.cast({ event: 'e', relevance: 0 }).reason === 'bad-relevance',
    'N5-反证: 真引擎回 bad-relevance —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX16: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
