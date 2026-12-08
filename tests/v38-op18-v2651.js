#!/usr/bin/env node
// WorldAxis tests/v38-op18-v2651.js (v2.651.0) — OPV38-18 搬运与撤回（分支比较页）专锁
//   咬四件事：① 分支比较页上真挂着这一节；② 两步确认在界面上是真拦（未对照过的输入
//   第一次点「搬」只出代价）；③ 回退失败必须照实说（不打成功样式）；
//   ④ 负控制：引擎缺席 / 缺件 / owner 拒时页面如实报，不把「没搬成」渲染成「已生效」。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'ui/pages/transplant-block.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const PANEL = fs.readFileSync(path.join(BASE, 'ui/panel.js'), 'utf8');
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
console.log('=== v38-op18-v2651: OPV38-18 搬运与撤回（分支比较页） ===');

// ── A 源码与挂载面 ──
a(SRC.indexOf('WA.transplantWrite.draft(') >= 0, 'A1: 对照走 WA.transplantWrite.draft(');
a(SRC.indexOf('WA.transplantWrite.commit(') >= 0, 'A2: 落笔走 WA.transplantWrite.commit(');
a(SRC.indexOf('WA.transplantWrite.undo(') >= 0, 'A3: 撤回走 WA.transplantWrite.undo(');
a(SRC.indexOf('WA.panelTransplantBlock = {') >= 0, 'A4: 导出面 WA.panelTransplantBlock');
a(PANEL.indexOf('WA.panelTransplantBlock') >= 0, 'A5: panel.js 里是**字面读点**');
a(PANEL.indexOf('${__v38TW()}') >= 0, 'A6: 分支比较页挂载点存在（${__v38TW()}）');
a((PANEL.split('${__v38TW()}').length - 1) === 1, 'A7: 挂载只有 1 处');
a(CODE.indexOf('store.transact') < 0 && CODE.indexOf('localStorage') < 0, 'A8: 这一块零世界写、零落盘（写全在引擎里）');
a(SRC.indexOf('wa-tw-absent') >= 0, 'A9: 降级行有固定 id（wa-tw-absent）');

// ── 夹具 ──
function load(o) {
  o = o || {};
  const calls = { draft: [], commit: [], undo: [] };
  const WA = { registerModule: function () {} };
  if (!o.noEngine) {
    WA.transplantWrite = {
      draft: function (spec) {
        calls.draft.push(spec);
        if (o.draftGaps) return { ok: false, gaps: ['actor', 'fact'], mode: 'contrast', wrote: false, plan: { clarity: 0 } };
        return { ok: true, mode: 'contrast', wrote: false, gaps: [],
          plan: { actorId: 'a1', sourceBranch: 'src-7', factText: '他在另一条线活着', clarity: 25,
            cost: { dissonance: 5, memorySlot: 'implantedMemories +1' }, reversibility: '可回退：能精确摘回' },
          text: '若现在搬：a1 ← 「他在另一条线活着」（清晰度 25，dissonance +5）' };
      },
      commit: function (spec) {
        calls.commit.push(spec);
        if (!spec.confirm) return { ok: false, needsConfirm: true, wrote: false,
          plan: { clarity: 25, cost: { dissonance: 5 } }, text: '还没点头：若现在搬……' };
        if (o.commitFails) return { ok: false, reason: 'owner-rejected', ownerReason: 'missing-actor', hint: 'owner 自己拒了' };
        return { ok: true, wrote: true, mode: 'transplant', drift: 0,
          receipt: { id: 'tw_1_abc', actorId: 'a1', factText: '他在另一条线活着', clarity: 25, undoBy: 'container' },
          text: '已搬：a1 记住「他在另一条线活着」（清晰度 25）' };
      },
      undo: function (id) {
        calls.undo.push(id);
        if (!id) return { ok: false, reason: 'bad-value', detail: '回执无效：没给回执 id' };
        if (o.undoFails) return { ok: false, reason: 'bad-value', detail: '超回退窗口：这条已搬 120 分钟' };
        return { ok: true, wrote: true, undone: true, receipt: id, text: '已撤：a1 不再记得「他在另一条线活着」' };
      },
      history: function () {
        return { ok: true, count: 1, cap: 20, rows: [{ id: 'tw_1_abc', actorId: 'a1', factText: '他在另一条线活着',
          clarity: 25, at: 1000, undone: !!o.undone, undoBy: 'container' }] };
      }
    };
    // v2.652.0：本台设置读写口的默认桩（`noSet` 造「读写口缺席」现场）。
    //   缺省值与引擎 DEF 同形；本台这几个开关决定「点一下会不会真写进某人脑子」，
    //   故夹具必须能造出「可写 / 拒写 / 无口」三种现场。
    if (!o.noSet) {
      WA.transplantWrite.getSettings = function () {
        return o.settings || { enabled: true, requireConfirm: true, dryRunByDefault: false,
          maxHistory: 20, undoStep: 5, undoWindowMin: 60 };
      };
      WA.transplantWrite.setSettings = function () { return o.setFail ? { ok: false, reason: 'bounds-rejected' } : { ok: true }; };
    }
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, document: { getElementById: function (id) {
      // v2.652.0：桩要覆盖复选框的 `checked` —— 本台设置区有两枚风险开关，
      //   只给 `value` 会让「按屏上现值提交」这条判据读成 undefined（假红）。
      //   `o.checks` 用来指定屏上状态；未指定时按 id 取本台默认姿态。
      const chk = (o.checks && Object.prototype.hasOwnProperty.call(o.checks, id)) ? o.checks[id]
        : (id === 'wa-tw-set-enabled' || id === 'wa-tw-set-confirm');
      return { value: (o.vals && o.vals[id]) || '', checked: chk === true };
    } }, Object: Object, Array: Array, Math: Math, String: String, Number: Number, JSON: JSON, Date: Date, Error: Error };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: WA, B: WA.panelTransplantBlock, calls: calls };
}
function bindFake(B) {
  const handlers = {}, outs = {};
  const r = B.bind({ on: function (sel, fn) { handlers[sel] = fn; }, set: function (id, html) { outs[id] = html; } });
  return { r: r, handlers: handlers, outs: outs };
}
const VALS = { 'wa-tw-actor': 'a1', 'wa-tw-branch': 'src-7', 'wa-tw-fact': '他在另一条线活着', 'wa-tw-depth': '4' };

// ── D 功能面 ──
{
  const h = load({});
  a(typeof h.WA.panelTransplantBlock.snapshot === 'function', 'D0: 快照口在位（锁与诊断按它取只读快照）');
  const html = h.B.render();
  a(html.indexOf('搬运与撤回') >= 0, 'D1: 渲染出这一节标题');
  a(html.indexOf('id="wa-tw-draft"') >= 0 && html.indexOf('id="wa-tw-commit"') >= 0 && html.indexOf('id="wa-tw-undo"') >= 0, 'D2: 三个按钮真的在页面上');
  a(html.indexOf('id="wa-tw-actor"') >= 0 && html.indexOf('id="wa-tw-branch"') >= 0 && html.indexOf('id="wa-tw-fact"') >= 0, 'D3: 三个输入都在');
  a(html.indexOf('id="wa-tw-out"') >= 0, 'D4: 有 out 容器');
  a(html.indexOf('回滚世界线') >= 0, 'D5: 页面上写明撤回不回滚世界线（不冒充回档）');
  a(html.indexOf('branch-transplant') >= 0, 'D6: 页面上写明落笔走 owner 自己的写口');
  a(html.indexOf('tw_1_abc') >= 0, 'D7: 回执账上屏（带 id，可据此撤回）');
}
{
  const h = load({ vals: VALS });
  const f = bindFake(h.B);
  a(f.r.ok === true && !!f.handlers['#wa-tw-draft'], 'D8: bind 装出「对照」handler');
  f.handlers['#wa-tw-draft']();
  const out = f.outs['wa-tw-out'] || '';
  a(out.indexOf('代价：dissonance +5') >= 0, 'D9: 对照把代价逐项念出来');
  a(out.indexOf('这一组输入已对照过') >= 0, 'D10: 对照后明说「再点即落笔」（两步确认的第一步）');
  a(h.calls.draft.length === 1 && h.calls.commit.length === 0, 'D11: 对照阶段一次都没落笔');
  a(h.B.snapshot().pending === true, 'D12: snapshot 记下「有一组输入已对照待落笔」');
}
{
  const h = load({ vals: VALS });
  const f = bindFake(h.B);
  f.handlers['#wa-tw-commit']();
  a(h.calls.commit.length === 1 && h.calls.commit[0].confirm === false, 'D13: 未经对照直接点「搬」⇒ 送出的 confirm 是 false（界面先拦一道）');
  a((f.outs['wa-tw-out'] || '').indexOf('还没落笔') >= 0, 'D14: 页面回「还没落笔」而不是「已搬」');
  a((f.outs['wa-tw-out'] || '').indexOf('再点一次') >= 0, 'D15: 明写再点一次才写');
}
{
  const h = load({ vals: VALS });
  const f = bindFake(h.B);
  f.handlers['#wa-tw-draft']();
  f.handlers['#wa-tw-commit']();
  a(h.calls.commit.length === 1 && h.calls.commit[0].confirm === true, 'D16: 先对照再点「搬」⇒ 第二次带 confirm:true');
  a((f.outs['wa-tw-out'] || '').indexOf('已搬') >= 0, 'D17: 真落笔后页面说「已搬」');
  a((f.outs['wa-tw-out'] || '').indexOf('tw_1_abc') >= 0, 'D18: 落笔后把回执 id 摊出来（下一步靠它撤回）');
  a(h.B.snapshot().pending === false, 'D19: 落笔后待确认标记被清掉（不会连点两次写两条）');
  f.handlers['#wa-tw-undo']();
  a(h.calls.undo.length === 1 && h.calls.undo[0] === 'tw_1_abc', 'D20: 不给回执 id 时撤回默认撤最近一条');
  a((f.outs['wa-tw-out'] || '').indexOf('已撤') >= 0, 'D21: 撤回成功照实说');
}
{
  const h = load({});
  const f = bindFake(h.B);
  f.handlers['#wa-tw-undo']();
  a((f.outs['wa-tw-out'] || '').indexOf('没撤成') >= 0, 'D22: 撤回被拒时页面说「没撤成」');
  a((f.outs['wa-tw-out'] || '').indexOf('wa-log-ok') < 0, 'D23: 撤回被拒时不打成功样式');
}

// ── S 本台设置（v2.652.0）──────────────────────────────────────────────
//   本台的设置区比另两块更要紧：`requireConfirm` / `dryRunByDefault` 直接决定
//   「点一下会不会真写进某人脑子」。它们是**风险取舍**，不能由实现定死、更不能没有入口。
{
  const h = load({});
  const html = h.B.render();
  a(html.indexOf('id="wa-tw-set-save"') >= 0, 'S1: 本台设置区渲染出保存按钮');
  a(html.indexOf('id="wa-tw-set-confirm"') >= 0 && html.indexOf('id="wa-tw-set-dryrun"') >= 0,
    'S2: 两个风险开关都在（未对照需确认 / 默认只对照）');
  a(html.indexOf('id="wa-tw-set-maxhistory"') >= 0 && html.indexOf('id="wa-tw-set-undostep"') >= 0
    && html.indexOf('id="wa-tw-set-undowindow"') >= 0, 'S3: 回撤三条（账上限 / 减回点数 / 窗口）都在');
  a(html.indexOf('min="5"') >= 0 && html.indexOf('max="80"') >= 0
    && html.indexOf('min="0"') >= 0 && html.indexOf('max="20"') >= 0,
    'S4: 区间取自登记表声明（界面能拖到的范围 == 引擎接受的契约）');
}
{
  // 正路：保存真的调到 setSettings，且**开关值原样带上**（这决定会不会真写）。
  const h = load({});
  let saved = null;
  h.WA.transplantWrite.setSettings = function (next) { saved = Object.assign({}, next); return { ok: true }; };
  h.WA.settingsBus = { boundsOf: function () { return { maxHistory: [5, 80], undoStep: [0, 20], undoWindowMin: [1, 1440] }; } };
  h.B.render();
  const f = bindFake(h.B);
  a(!!f.handlers['#wa-tw-set-save'], 'S5: bind 装出保存 handler');
  f.handlers['#wa-tw-set-save']();
  a(saved && saved.requireConfirm === true && saved.dryRunByDefault === false,
    'S6: 风险开关按屏上现值提交（不是写死默认值）');
  a(saved && saved.maxHistory === 20 && saved.undoStep === 5 && saved.undoWindowMin === 60,
    'S7: 回撤三条也按现值提交');
  a((f.outs['wa-tw-set-out'] || '').indexOf('已保存') >= 0
    && (f.outs['wa-tw-set-out'] || '').indexOf('未对照需确认') >= 0,
    'S8: 回执把风险姿态念出来（玩家看得见自己选了哪种）');
}
{
  // 负控制：写口拒收 ⇒ 报失败、不打成功样式。
  const h = load({ setFail: true });
  const f = bindFake(h.B);
  f.handlers['#wa-tw-set-save']();
  const out = f.outs['wa-tw-set-out'] || '';
  a(out.indexOf('保存失败') >= 0 && out.indexOf('bounds-rejected') >= 0,
    'S9: 负控制 —— 写口拒收 ⇒ 如实报失败并带理由');
  a(out.indexOf('wa-log-ok') < 0, 'S10: 负控制 —— 失败时不打成功样式');
}
{
  // 负控制：读写口缺席 ⇒ 写明入口缺口，不给假控件（一个不改事的风险开关比没有更坏）。
  const h = load({ noSet: true });
  const html = h.B.render();
  a(html.indexOf('wa-tw-set-absent') >= 0, 'S11: 负控制 —— 读写口缺席 ⇒ 写明入口缺口');
  a(html.indexOf('id="wa-tw-set-save"') < 0 && html.indexOf('id="wa-tw-set-confirm"') < 0,
    'S12: 负控制 —— 读写口缺席时不渲染假的风险开关');
}
// ── N 负控制 ──
{
  const h = load({ noEngine: true });
  const html = h.B.render();
  a(html.indexOf('wa-tw-absent') >= 0 && html.indexOf('未能读取的项目') >= 0, 'N1: 负控制 —— 引擎缺席 ⇒ 降级行明写未能读取的项目');
  a(html.indexOf('wa-tw-commit') < 0, 'N2: 负控制 —— 缺席时不出现「搬」按钮（不装作能写）');
  const f = bindFake(h.WA.panelTransplantBlock);
  f.handlers['#wa-tw-commit']();
  a((f.outs['wa-tw-out'] || '').indexOf('未装载') >= 0, 'N3: 负控制 —— 缺席时点按钮报未装载（不静默）');
}
{
  const h = load({ draftGaps: true, vals: VALS });
  const f = bindFake(h.B);
  f.handlers['#wa-tw-draft']();
  a((f.outs['wa-tw-out'] || '').indexOf('对照跑不起来') >= 0, 'N4: 负控制 —— 缺件时对照失败并点名');
  a((f.outs['wa-tw-out'] || '').indexOf('actor / fact') >= 0, 'N5: 负控制 —— 缺哪几项逐项列出（不替调用方补）');
  a(h.B.snapshot().pending === false, 'N6: 负控制 —— 缺件不留下待落笔标记');
}
{
  const h = load({ commitFails: true, vals: VALS });
  const f = bindFake(h.B);
  f.handlers['#wa-tw-draft']();
  f.handlers['#wa-tw-commit']();
  a((f.outs['wa-tw-out'] || '').indexOf('没搬成') >= 0, 'N7: 负控制 —— owner 拒时页面说「没搬成」');
  a((f.outs['wa-tw-out'] || '').indexOf('missing-actor') >= 0, 'N8: 负控制 —— owner 的原话被带上（可诊断）');
  a((f.outs['wa-tw-out'] || '').indexOf('wa-log-ok') < 0, 'N9: 负控制 —— 拒收不打成功样式（不把没落成渲染成已生效）');
}
{
  const h = load({ undoFails: true, vals: VALS });
  const f = bindFake(h.B);
  // 先真搬一条，才有一张回执可撤（没有回执时引擎拒在更前面的一层，咬不到「回退被拒」）
  f.handlers['#wa-tw-draft']();
  f.handlers['#wa-tw-commit']();
  f.handlers['#wa-tw-undo']();
  a((f.outs['wa-tw-out'] || '').indexOf('超回退窗口') >= 0, 'N10: 负控制 —— 回退被拒的理由照实上屏');
}

console.log('V38-OP18: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);