#!/usr/bin/env node
// WorldAxis tests/v38-op15-v2651.js (v2.651.0) — OPV38-15 未爆的雷（找得到）专锁
//   咬四件事：① 拍页上真挂着这一节（挂载是字面读点）；
//   ② 四栏分列，「还没爆」与「已经炸了」在画面上必须分开（不合并成共 N 条）；
//   ③ 读数缺口逐条点名（尤其「foreshadow 只有过期那批」）；
//   ④ 读不到时说「读不到」，不拿空表冒充「一条都没埋」。
//   本锁用**真引擎**（engines/suspense-read.js）+ 假三东家（悬念簿 / 伏笔账 / store）联跑。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'ui/pages/suspense-block.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const ENGINE = fs.readFileSync(path.join(BASE, 'engines/suspense-read.js'), 'utf8');
const PANEL = fs.readFileSync(path.join(BASE, 'ui/panel.js'), 'utf8');
console.log('=== v38-op15-v2651: OPV38-15 未爆的雷（找得到） ===');

// ── A 源码面 ──
a(SRC.indexOf('WA.suspenseRead.read(') >= 0, 'A1: 读表走字面读点 WA.suspenseRead.read(');
a(SRC.indexOf('WA.suspenseRead.view(') >= 0, 'A2: 页头读数取自 WA.suspenseRead.view(');
// 形态同上：按钮是 `id="wa-sr-read"`（HTML 双引号），out 是 `set('wa-sr-out'`（JS 单引号）。
a(SRC.indexOf('id="wa-sr-read"') >= 0 && SRC.indexOf("'wa-sr-out'") >= 0, 'A3: 按钮与 out 容器 id 都在');
a(SRC.indexOf('store.transact') < 0 && SRC.indexOf('draft.') < 0, 'A4: 这一块零世界写（只读）');
a(SRC.indexOf('id="wa-sr-write"') < 0 && SRC.indexOf('核销') >= 0, 'A5: 没有核销按钮（核销只走悬念簿自己的口）');
a(PANEL.indexOf('WA.panelSuspenseBlock') >= 0, 'A6: panel.js 里是**字面读点**（WA.panelSuspenseBlock）');
a(PANEL.indexOf('${__v38SR()}') >= 0, 'A7: 拍页挂载点存在（${__v38SR()}）');
a((PANEL.split('${__v38SR()}').length - 1) === 1, 'A8: 挂载只有 1 处（一项一落点，不重复堆）');

// ── 夹具：真引擎 + 假三东家 ──
function load(o) {
  o = o || {};
  const WA = { registerModule: function () {}, ui: {} };
  if (!o.noClock) WA.clock = { now: function () { return 500; } };
  if (!o.noLedger) {
    WA.suspenseLedger = {
      view: function () {
        return { ok: true, rows: [
          { id: 's1', who: '甲', what: '父亲留下的信', kind: 'letter', dueAt: 900, openedAt: 100 },
          { id: 's2', who: '乙', what: '码头那笔账', kind: 'debt', dueAt: 400, openedAt: 100 }
        ] };
      },
      overdue: function (opt) {
        const at = opt && opt.at;
        if (at === undefined || at === null) return { ok: false, reason: 'missing-at', hint: '没给故事时刻，判不了逾期' };
        return { ok: true, overdueCount: 1, rows: [
          { id: 's1', who: '甲', what: '父亲留下的信', kind: 'letter', dueAt: 900, overdueBy: 3, overdue: false },
          { id: 's2', who: '乙', what: '码头那笔账', kind: 'debt', dueAt: 400, overdueBy: 7, overdue: true }
        ] };
      }
    };
  }
  if (!o.noForeshadow) {
    WA.foreshadow = {
      check: function () {
        if (o.foreshadowReject) return { ok: false, reason: 'disabled' };
        return { ok: true, rows: [
          { id: 'f1', content: '断剑的来历', status: 'planted', at: 200, staleBy: 12 }
        ] };
      },
      stat: function () { return { ok: true, active: 3, total: 9 }; }
    };
  }
  if (!o.noStore) {
    WA.store = { get: function () { return { activeCrises: [
      { crisisId: 'c1', targetActor: '丙', narrativePrompt: '堤坝决口', severity: 4, eruptedAt: 320 }
    ] }; } };
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} },
    Object: Object, Array: Array, Math: Math, String: String, Number: Number,
    JSON: JSON, isFinite: isFinite, Date: Date, Error: Error };
  vm.createContext(ctx);
  if (!o.noEngine) vm.runInContext(ENGINE, ctx, { filename: 'engines/suspense-read.js' });
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: WA, B: WA.panelSuspenseBlock };
}
function bindFake(B) {
  const handlers = {}, outs = {};
  const r = B.bind({ on: function (sel, fn) { handlers[sel] = fn; }, set: function (id, html) { outs[id] = html; } });
  return { r: r, handlers: handlers, outs: outs };
}

// ── D 功能面 ──
{
  const h = load({});
  const html = h.B.render();
  a(html.indexOf('未爆的雷') >= 0, 'D1: 渲染出这一节标题');
  a(html.indexOf('id="wa-sr-read"') >= 0 && html.indexOf('id="wa-sr-out"') >= 0, 'D2: 按钮与 out 容器在页面上');
  a(html.indexOf('只有过期未推进那批') >= 0, 'D3: 页面上明写伏笔账只有过期那批（不冒充全表）');
  a(html.indexOf('本块<b>只读</b>') >= 0, 'D4: 页面上明写「只读」（核销不走这里）');
  const f = bindFake(h.B);
  a(f.r.ok === true && !!f.handlers['#wa-sr-read'], 'D5: bind 装出一个 handler');
  f.handlers['#wa-sr-read']();
  const out = f.outs['wa-sr-out'] || '';
  a(out.indexOf('埋着没回收') >= 0, 'D6: 点按钮把总数与分项念出来');
  a(out.indexOf('该催的（按逾期排') >= 0, 'D7: 该催一栏单独立栏');
  a(out.indexOf('还悬着的') >= 0 && out.indexOf('伏笔过期未推进') >= 0 && out.indexOf('已引爆') >= 0,
    'D8: 四栏各立标题（不合并成「共 N 条」）');
  a(out.indexOf('乙') >= 0 && out.indexOf('逾期 7') >= 0, 'D9: 该催栏摆出逾期条数与当事人');
  a(out.indexOf('甲') >= 0, 'D10: 悬着栏摆出未核销的线');
  a(out.indexOf('断剑的来历') >= 0 && out.indexOf('搁了 12') >= 0, 'D11: 伏笔过期栏摆出搁置多久');
  a(out.indexOf('堤坝决口') >= 0 && out.indexOf('烈度') >= 0, 'D12: 已引爆栏摆出危机内容与烈度');
  a(out.indexOf('foreshadow：只有 check 口') >= 0, 'D13: 读数缺口逐条点名（foreshadow 只有 check 那批）');
  a(out.indexOf('wa-log-ok') < 0, 'D14: 只读结果不打「成功」样式（不是写操作）');
}
{
  const h = load({ noLedger: true, noForeshadow: true, noStore: true });
  const f = bindFake(h.B);
  f.handlers['#wa-sr-read']();
  const out = f.outs['wa-sr-out'] || '';
  a(out.indexOf('suspense-ledger：未装载') >= 0, 'D15: 悬念簿缺席 ⇒ 缺口栏点名「未装载」');
  a(out.indexOf('这一栏是空的 —— 不是没读到') >= 0, 'D16: 空栏明写「不是没读到」（不装成一条都没有）');
}
{
  const h = load({ noClock: true });
  const f = bindFake(h.B);
  f.handlers['#wa-sr-read']();
  const out = f.outs['wa-sr-out'] || '';
  a(out.indexOf('逾期判不了') >= 0, 'D17: 缺故事时刻 ⇒ 照实说「逾期判不了」而不是「0 条逾期」');
}
{
  const h = load({});
  const snap = h.B.snapshot();
  a(snap.has === true && snap.ok === true && snap.due === 1, 'D18: snapshot 报出该催数（due = 1）');
  a(snap.counts.planted === 2 && snap.counts.overdue === 1 && snap.counts.stale === 1 && snap.counts.crises === 1,
    'D19: snapshot 四桶分列计数各归各位');
  a(snap.sources.length >= 3, 'D20: snapshot 报出真源清单（至少三处）');
}

// ── N 负控制 ──
{
  const h = load({ foreshadowReject: true });
  const f = bindFake(h.B);
  f.handlers['#wa-sr-read']();
  const out = f.outs['wa-sr-out'] || '';
  a(out.indexOf('foreshadow.check：拒读') >= 0, 'N1: 负控制 —— 伏笔账拒读 ⇒ 缺口栏点名「拒读」');
  a(out.indexOf('disabled') >= 0, 'N2: 负控制 —— 拒读理由原样透传（不吞）');
}
{
  const h = load({ noStore: true });
  const f = bindFake(h.B);
  f.handlers['#wa-sr-read']();
  const out = f.outs['wa-sr-out'] || '';
  a(out.indexOf('store：读不到') >= 0, 'N3: 负控制 —— store 读不到 ⇒ 已引爆栏如实说读不到');
}
{
  const h = load({ noEngine: true });
  const html = h.B.render();
  a(html.indexOf('wa-sr-absent') >= 0 && html.indexOf('未能读取的项目') >= 0,
    'N4: 负控制 —— 引擎缺席 ⇒ 降级行标明是读数缺口');
  a(html.indexOf('id="wa-sr-read"') < 0, 'N5: 负控制 —— 引擎缺席时不出现可点按钮');
  const f = bindFake(h.B);
  // 本块的 handler 是**无条件装**的（按钮本身不渲染），点了必须照实报「未装载」而不是静默无反应 ——
  // 上一版按「一个都不装」写，是把 in-block 的守卫当成了缺陷，实际实现更稳。
  a(!!f.handlers['#wa-sr-read'], 'N6: 负控制 —— 引擎缺席时 handler 仍装（守卫在体内，不静默）');
  f.handlers['#wa-sr-read'] && f.handlers['#wa-sr-read']();
  a((f.outs['wa-sr-out'] || '').indexOf('未装载') >= 0, 'N7: 负控制 —— 缺席时点按钮报「未装载」（不当作成功）');
}
{
  const h = load({});
  const WA = h.WA;
  const off = WA.suspenseRead.setSettings({ enabled: false });
  a(off && off.ok === true, 'N8: 负控制 —— 可当场关掉读数（settings 生效）');
  const f = bindFake(h.B);
  f.handlers['#wa-sr-read'] && f.handlers['#wa-sr-read']();
  const out = f.outs['wa-sr-out'] || '';
  a(out.indexOf('读不到') >= 0 && out.indexOf('不拿空表冒充') >= 0,
    'N9: 负控制 —— 关掉后点按钮 ⇒ 说读不到，且明写不拿空表冒充');
}

console.log('V38-OP15: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);