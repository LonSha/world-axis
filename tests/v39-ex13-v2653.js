#!/usr/bin/env node
// WorldAxis tests/v39-ex13-v2653.js (v2.653.0) — EXV39-13 巧合配额专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `quota` 管伏笔有几个、`scene-budget` 管字数、`consequence-schedule` 管应验条件 ——
//   都不量「这件事发生得多巧」。读者能忍一次巧合，两次皱眉，三次就不信这个世界了。
//   本锁咬的七种假绿：
//     ① 巧合无限（一场戏里巧十次也行 —— 那世界就不再可信）；
//     ② 先欠着（余额不足也放行，只是记个负数 —— 比直接不许更糟）；
//     ③ 冷却不生效（连着三件和分散三件一样贵 —— 那本台的核心判断就没了）；
//     ④ 加权无用（轻/重/离谱一个价）；
//     ⑤ 还款不要理由（"这不算巧合" 一句话就能拿回额度）；
//     ⑥ 还款能超过池子（退着退着凭空造出额度）；
//     ⑦ 余额能为负（任何路径下都不许）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const REL = 'engines/coincidence-budget.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
const CYCLE = fs.readFileSync(path.join(BASE, 'tests/module-cycle-gate.js'), 'utf8');
console.log('=== v39-ex13-v2653: EXV39-13 巧合配额 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.coincidenceBudget') >= 0, 'A1: 引擎自述命名空间 WA.coincidenceBudget');
a(SRC.indexOf("registerModule('engines/coincidence-budget.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记');
a(SRC.indexOf('draft.') < 0, 'A3: 源码零 draft.');
a(IDX.indexOf("'engines/coincidence-budget.js'") >= 0, 'A4: 进 index.js LOAD_ORDER');
a(RUN.indexOf("'engines/coincidence-budget.js'") >= 0, 'A5: 进 tests/run.js LOAD');
a(DIAG.indexOf("'engines/coincidence-budget.js': 'coincidenceBudget'") >= 0, 'A6: 进 MODULE_EXPORTS');
a(CYCLE.indexOf('coincidenceBudget:') >= 0, 'A7: 进 module-cycle-gate 的 NS_FIELD_MAP');
a(SRC.indexOf('enabled: false') >= 0, 'A8: 默认关闭');
a(SRC.indexOf("STORE_KEY = 'coincidenceBudget'") >= 0, 'A9: 只写一个 store 键 coincidenceBudget');
a(SRC.indexOf('WA.quota') < 0 && SRC.indexOf('WA.sceneBudget') < 0 && SRC.indexOf('WA.consequenceSchedule') < 0,
  'A10: 不读 quota / scene-budget / consequence-schedule（各自量的是不同的事）');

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
  return { M: ctx.WorldAxis.coincidenceBudget, data: data, ctx: ctx };
}

// ── D1 关闭态 ───────────────────────────────────────────────────
const off = mk({ settings: { enabled: false } });
a(off.M.spend({ scene: 's', what: 'w' }).reason === 'disabled', 'D1: 关闭时 spend 回 disabled');
a(off.M.check({ scene: 's' }).reason === 'disabled', 'D2: 关闭时 check 回 disabled');
a(off.M.refund({ scene: 's', why: 'x' }).reason === 'disabled', 'D3: 关闭时 refund 回 disabled');
a(off.data.coincidenceBudget === undefined, 'D4: 关闭时零 store 写');

// ── D5 基本花钱 ─────────────────────────────────────────────────
const e = mk({});
const s1 = e.M.spend({ scene: '客栈', what: '恰好遇到失散的兄弟', weight: 'light' });
a(s1.ok === true && s1.price === 1, 'D5: 第一次轻巧合扣 1 点（price=' + s1.price + '）');
a(s1.balance === 2 && s1.pool === 3, 'D6: 剩 2 点（池 3）');
a(s1.spendNumber === 1, 'D7: 回执标明这是本场第 1 次');
a(s1.exhausted === false, 'D8: 还没见底（exhausted=false）');

// ── D9 冷却必须真的变贵（核心 ③）───────────────────────────────
const s2 = e.M.spend({ scene: '客栈', what: '恰好身上带着那把钥匙', weight: 'light' });
a(s2.price === 1.5, 'D9: 第二次同场轻巧合涨到 1.5（1 + 0.5×1）');
a(s2.balance === 0.5, 'D10: 剩 0.5 点（' + s2.balance + '）');
a(s2.nextPrice === 2, 'D11: 回执预告下一次单价 2（1 + 0.5×2）');
const s3 = e.M.spend({ scene: '客栈', what: '恰好守门的喝醉了', weight: 'light' });
a(s3.reason === 'no-budget', 'D12: 第三次要 2 点只剩 0.5 ⇒ no-budget（不许先欠着）');
a(s3.need === 1.5, 'D13: 拒收回执算出缺口 1.5（' + s3.need + '）');
a(e.M.check({ scene: '客栈' }).balance === 0.5, 'D14: 拒收后余额未变（0.5）');

// ── D15 冷却的核心判断：连着三件 vs 分散三件 ────────────────────
const together = mk({});
together.M.spend({ scene: 'a', what: 'x1', weight: 'light' });
together.M.spend({ scene: 'a', what: 'x2', weight: 'light' });
const togetherLeft = together.M.check({ scene: 'a' }).balance;
const apart = mk({});
apart.M.spend({ scene: 'a', what: 'x1', weight: 'light' });
apart.M.spend({ scene: 'b', what: 'x2', weight: 'light' });
apart.M.spend({ scene: 'c', what: 'x3', weight: 'light' });
a(togetherLeft === 0.5, 'D15: 同一场连着两件轻巧合，池里剩 0.5（' + togetherLeft + '）');
a(apart.M.check({ scene: 'a' }).balance === 2 && apart.M.check({ scene: 'b' }).balance === 2
  && apart.M.check({ scene: 'c' }).balance === 2,
  'D16: 分散到三场戏各一件，每场各剩 2 点（一场戏的额度不被别场消耗）');

// ── D17 加权真的有用（核心 ④）──────────────────────────────────
const w = mk({});
const heavy = w.M.spend({ scene: 'h', what: 'x', weight: 'heavy' });
a(heavy.price === 2 && heavy.weightValue === 2, 'D17: 重巧合扣 2 点（' + heavy.price + '）');
const w2 = mk({});
const absurd = w2.M.spend({ scene: 'h', what: 'x', weight: 'absurd' });
a(absurd.price === 3 && absurd.balance === 0, 'D18: 离谱巧合一次扣光 3 点（balance=' + absurd.balance + '）');
a(absurd.exhausted === true, 'D19: 扣光后 exhausted=true');
a(absurd.note.indexOf('见底') >= 0, 'D20: 说明里点明「额度见底」');

// ── D21 权重封闭表 ─────────────────────────────────────────────
const bw = mk({});
const badW = bw.M.spend({ scene: 's', what: 'x', weight: '1.5' });
a(badW.reason === 'bad-weight', 'D21: 权重传 "1.5" ⇒ bad-weight（巧合不是可以微调的）');
a(badW.allowed.length === 3 && badW.allowed.join(',') === 'light,heavy,absurd',
  'D22: 拒收回执列出三档（' + badW.allowed.join('/') + '）');

// ── D23 还款要留据（核心 ⑤）────────────────────────────────────
const rf = mk({});
rf.M.spend({ scene: 'r', what: 'x', weight: 'heavy' });
const nr = rf.M.refund({ scene: 'r' });
a(nr.reason === 'missing-why', 'D23: 还款不给理由 ⇒ missing-why');
a(nr.note.indexOf('不算巧合') >= 0, 'D24: 拒收回执明说「要说清为什么这不算巧合」');
a(rf.M.check({ scene: 'r' }).balance === 1, 'D25: 拒收后余额未变（1）');
const ok = rf.M.refund({ scene: 'r', why: '那钥匙是第三章他亲手收进袖里的' });
a(ok.ok === true && ok.balance === 2, 'D26: 给全 why 后退回 1 点（1 → 2）');
a(ok.granted === 1, 'D27: 回执报出实退 1 点');

// ── D28 还款不许超过池子（核心 ⑥）──────────────────────────────
const cap = mk({});
cap.M.spend({ scene: 'c', what: 'x', weight: 'light' });
const over = cap.M.refund({ scene: 'c', why: '解释', amount: 3 });
a(over.balance === 3, 'D28: 剩 2 点退 3 点 ⇒ 只能回到池上限 3（' + over.balance + '）');
a(over.granted === 1, 'D29: 实退只有 1 点（' + over.granted + '）—— 不许凭空造额度');
a(over.cappedByPool === true, 'D30: 如实报 cappedByPool=true');
a(over.note.indexOf('撞到池子上限') >= 0, 'D31: 说明里点明撞到上限');

// ── D32 余额永不为负（核心 ⑦）──────────────────────────────────
const neg = mk({});
neg.M.setSettings({ pool: 1 });
neg.M.spend({ scene: 'n', what: 'x', weight: 'light' });
const after = neg.M.check({ scene: 'n' });
a(after.balance === 0, 'D32: 池 1 花 1 ⇒ 余额恰为 0（不为负）');
a(after.exhausted === true, 'D33: exhausted=true');
const again = neg.M.spend({ scene: 'n', what: 'y', weight: 'light' });
a(again.reason === 'no-budget', 'D34: 余额 0 时再花 ⇒ no-budget');
a(neg.M.check({ scene: 'n' }).balance === 0, 'D35: 连拒之后余额仍是 0（绝不 -1）');

// ── D36 拒收码 ─────────────────────────────────────────────────
const rr = mk({});
a(rr.M.spend({ what: 'x' }).reason === 'missing-scene', 'D36: 缺 scene ⇒ missing-scene');
a(rr.M.spend({ scene: 's' }).reason === 'missing-what', 'D37: 缺 what ⇒ missing-what（要能复盘）');
a(rr.M.spend({ scene: 's', what: 'x' }).ok === true, 'D38: 补齐后成功');
a(rr.M.refund({ scene: 'zzz', why: 'y' }).reason === 'not-tracked', 'D39: 给没花过的场景退款 ⇒ not-tracked');
a(rr.M.next({ scene: 's' }).ok === true, 'D40: next 回出下一次单价（' + rr.M.next({ scene: 's' }).price + '）');

// ── D41 有界 ───────────────────────────────────────────────────
const capS = mk({});
capS.M.setSettings({ maxScenes: 2 });
capS.M.spend({ scene: 'a', what: 'x' });
capS.M.spend({ scene: 'b', what: 'x' });
const overS = capS.M.spend({ scene: 'c', what: 'x' });
a(overS.reason === 'too-many-scenes', 'D41: 场景数超上限 ⇒ too-many-scenes（' + overS.cap + '/' + overS.got + '）');
const capL = mk({});
capL.M.setSettings({ maxLogs: 4, pool: 12, premium: 0 });
for (let i = 0; i < 10; i++) capL.M.spend({ scene: 'l', what: 'x' + i, weight: 'light' });
const lg = capL.M.check({ scene: 'l' });
a(lg.logs.length === 4, 'D42: 日志被压在 4 条（' + lg.logs.length + '）—— FIFO');
a(lg.logs[3].what === 'x9', 'D43: 留下的是最近的（最后一条 what=' + lg.logs[3].what + '）');
// ⚠ 本组必须把 premium 置 0：默认 0.5 的冷却是**故意**让同场戏越花越贵，
//   池 12 在 premium 0.5 下只够买 5 次（1+1.5+2+2.5+3=10 > 12 之前就停），
//   于是日志停在 x4 —— 那不是 FIFO 失效，是**额度先见底**（D12 那条判据做的事）。
//   测 FIFO 必须先把冷却关掉，否则测到的是另一条判据。

// ── D44 next / view ───────────────────────────────────────────
const nx = mk({});
nx.M.spend({ scene: 'v', what: 'x', weight: 'light' });
const n2 = nx.M.next({ scene: 'v', weight: 'light' });
a(n2.price === 1.5 && n2.balance === 2 && n2.affordable === true,
  'D44: next 报出下一次单价 1.5、余额 2、买得起');
const v = nx.M.view();
a(v.scenes === 1 && v.totalSpent === 1, 'D45: view 报 1 场 / 共花 1 次（' + v.scenes + '/' + v.totalSpent + '）');
a(v.weights.length === 3 && v.weights[2].value === 3, 'D46: view 暴露三档权重（最高 3）');
a(v.tightest[0].scene === 'v', 'D47: tightest 按余额升序列出（第一位 ' + v.tightest[0].scene + '）');
a(v.storeKey === 'coincidenceBudget', 'D48: view 暴露 storeKey');
a(v.exhausted === 0, 'D49: 只有 0 场见底（' + v.exhausted + '）');

// ── E 边界 ────────────────────────────────────────────────────
const bnd = mk({});
const st = bnd.M.setSettings({ pool: 99, premium: 99, maxScenes: 9999, maxLogs: 99999 });
a(st.ok === true && st.settings.pool === 12 && st.settings.premium === 2
  && st.settings.maxScenes === 128 && st.settings.maxLogs === 64,
  'E1: settings 越界夹回（pool 12 / premium 2 / maxScenes 128 / maxLogs 64）');
const bad = mk({ data: { coincidenceBudget: { nope: 1 } } });
a(bad.M.view().shapeOk === false && bad.M.view().shapeNote.length > 0,
  'E2: store 里 coincidenceBudget 不是数组时 shapeOk=false 且有说明');
const noStore = mk({ store: { get: function () { return {}; } } });
const nsr = noStore.M.spend({ scene: 'a', what: 'x' });
a(nsr.ok === true && nsr.persist === 'store-absent', 'E3: store 缺 transact 时仍返回结果，但如实报 persist=store-absent');
const clr = mk({});
clr.M.spend({ scene: 'a', what: 'x' });
a(clr.M.clear().ok === true && clr.M.view().scenes === 0, 'E4: clear 清空且 view 立刻反映');

// ── N 负控制（破坏后判据必须变红；禁「删行」、禁 || true）────────
function broken(from, to, label) {
  const src = SRC.replace(from, to);
  if (src === SRC) { a(false, label + '：锚点未命中（破坏未生效，本项作废）'); return null; }
  return src;
}

// N1 去掉冷却（单价恒定）—— D9/D11 应当当场变红
const n1src = broken('return Math.round((w + premOf(cfg) * n) * 100) / 100;',
  'return Math.round(w * 100) / 100;', 'N1 锚点');
if (n1src) {
  const nb = mk({ src: n1src });
  nb.M.spend({ scene: 's', what: 'x', weight: 'light' });
  const r0 = nb.M.spend({ scene: 's', what: 'y', weight: 'light' });
  a(r0.price === 1, 'N1: 去掉冷却后第二次仍是 1 点（不是 1.5）—— D9 当场变红，破坏有效');
  const nc = mk({});
  nc.M.spend({ scene: 's', what: 'x', weight: 'light' });
  a(nc.M.spend({ scene: 's', what: 'y', weight: 'light' }).price === 1.5,
    'N1-反证: 真引擎第二次 1.5 —— 破坏与真值的差异是真的');
}

// N2 允许先欠着 —— D12/D35 应当当场变红
const n2src = broken('if (price > balance) {', 'if (false) {', 'N2 锚点');
if (n2src) {
  const nb = mk({ src: n2src });
  nb.M.setSettings({ pool: 1 });
  nb.M.spend({ scene: 'n', what: 'x', weight: 'light' });
  const r0 = nb.M.spend({ scene: 'n', what: 'y', weight: 'light' });
  a(r0.ok === true && r0.balance < 0, 'N2: 破坏后真的欠账了（balance=' + r0.balance + '）—— D12/D35 当场变红，破坏有效');
  const nc = mk({});
  nc.M.setSettings({ pool: 1 });
  nc.M.spend({ scene: 'n', what: 'x', weight: 'light' });
  a(nc.M.spend({ scene: 'n', what: 'y', weight: 'light' }).reason === 'no-budget',
    'N2-反证: 真引擎回 no-budget —— 破坏与真值的差异是真的');
}

// N3 去掉还款留据 —— D23/D25 应当当场变红
const n3src = broken('if (!why) {', 'if (false) {', 'N3 锚点');
if (n3src) {
  const nb = mk({ src: n3src });
  nb.M.spend({ scene: 'r', what: 'x', weight: 'heavy' });
  const r0 = nb.M.refund({ scene: 'r' });
  a(r0.ok === true && r0.balance === 2, 'N3: 破坏后不说理由也能退回额度（balance=' + r0.balance + '）—— D23 当场变红，破坏有效');
  const nc = mk({});
  nc.M.spend({ scene: 'r', what: 'x', weight: 'heavy' });
  a(nc.M.refund({ scene: 'r' }).reason === 'missing-why',
    'N3-反证: 真引擎回 missing-why —— 破坏与真值的差异是真的');
}

// N4 让还款不受池子上限约束 —— D28/D30 应当当场变红
const n4src = broken('const capped = Math.min(pool, Math.round((balance + amount) * 100) / 100);',
  'const capped = Math.round((balance + amount) * 100) / 100;', 'N4 锚点');
if (n4src) {
  const nb = mk({ src: n4src });
  nb.M.spend({ scene: 'c', what: 'x', weight: 'light' });
  const r0 = nb.M.refund({ scene: 'c', why: '解释', amount: 3 });
  a(r0.balance > 3, 'N4: 破坏后退到 ' + r0.balance + '（超过池上限 3）—— D28/D30 当场变红，破坏有效');
  const nc = mk({});
  nc.M.spend({ scene: 'c', what: 'x', weight: 'light' });
  a(nc.M.refund({ scene: 'c', why: '解释', amount: 3 }).balance === 3,
    'N4-反证: 真引擎封顶在 3 —— 破坏与真值的差异是真的');
}

// N5 让权重不起作用 —— D17/D18 应当当场变红
const n5src = broken('const price = priceOf(weight, spentN, cfg);\n\n    // ③ 不许超支',
  'const price = priceOf(1, spentN, cfg);\n\n    // ③ 不许超支', 'N5 锚点');
if (n5src) {
  const nb = mk({ src: n5src });
  const r0 = nb.M.spend({ scene: 'h', what: 'x', weight: 'absurd' });
  a(r0.price === 1, 'N5: 破坏后离谱巧合也只扣 1 点（' + r0.price + '）—— D18 当场变红，破坏有效');
  const nc = mk({});
  a(nc.M.spend({ scene: 'h', what: 'x', weight: 'absurd' }).price === 3,
    'N5-反证: 真引擎扣 3 —— 破坏与真值的差异是真的');
}

console.log('\nV39-EX13: ' + (fail === 0 ? 'pass' : 'FAIL') + '（' + (pass + fail) + ' 项，' + pass + ' 通过 / ' + fail + ' 失败）');
process.exit(fail === 0 ? 0 : 1);
