#!/usr/bin/env node
// WorldAxis tests/v38-ex14-v2651.js (v2.651.0) — EXV38-14 未爆的雷专锁
//   咬四件事：① 只摊账不重算（三处读面各取真源）；② 三桶分列不合并；
//   ③ 源只给计数时如实点名（不给伏笔编一张全表）；④ 缺时刻时 due 是 null 而不是 0。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/suspense-read.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
console.log('=== v38-ex14-v2651: EXV38-14 未爆的雷 ===');

// ── A 源码面 ──
a(SRC.indexOf('WA.suspenseRead = {') >= 0, 'A1: 导出面 WA.suspenseRead');
a(SRC.indexOf('SL.view({ status: \'open\' })') >= 0, 'A2: 悬念簿走 owner 的 view({status:open})');
a(SRC.indexOf('SL.overdue({ at: at })') >= 0, 'A3: 逾期走 owner 的 overdue({at})，不自己判');
a(SRC.indexOf('FS.check(at)') >= 0, 'A4: 伏笔走 owner 的 check(at)（只有这一批）');
a(SRC.indexOf('activeCrises') >= 0 && SRC.indexOf('foreshadow-germination') >= 0, 'A5: 引爆侧按 owner 写的容器读（activeCrises），不另开一套');
a(SRC.indexOf('.germinate(') < 0, 'A6: 零写：不调 germinate（不替玩家引爆伏笔）');
a(SRC.indexOf('.open(') < 0 && SRC.indexOf('.close(') < 0 && SRC.indexOf('.reopen(') < 0, 'A7: 零写：不立、不核销、不退悬念');
// 同 ex13：头注释里「零 `store.transact`」这句自含字面，必须先剥注释再判。
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
a(CODE.indexOf('store.transact') < 0, 'A8: 零世界写（剥注释后无 store.transact）');

// ── 夹具 ──
function load(o) {
  o = o || {};
  const WA = {
    registerModule: function () {}, __settingsRegs: [],
    clock: { now: function () { return 1000; } },
    store: { get: function () { return o.store || {}; } }
  };
  if (!o.noSuspense) {
    WA.suspenseLedger = {
      view: function (spec) {
        if (o.viewRefuse) return { ok: false, reason: 'disabled' };
        return { ok: true, count: 2, rows: [
          { id: 'sp1-promise', who: '阿甲', what: '欠我一顿酒', kind: 'promise', dueAt: 10, openedAt: 1 },
          { id: 'sp2-mystery', who: '阿乙', what: '谁开的门', kind: 'mystery', dueAt: 90, openedAt: 2 }
        ] };
      },
      overdue: function (spec) {
        if (o.overdueRefuse) return { ok: false, hint: 'missing-at：要给一个故事时刻' };
        return { ok: true, count: 2, overdueCount: 1, rows: [
          { id: 'sp1-promise', who: '阿甲', what: '欠我一顿酒', kind: 'promise', dueAt: 10, overdue: true, overdueBy: 50 },
          { id: 'sp2-mystery', who: '阿乙', what: '谁开的门', kind: 'mystery', dueAt: 90, overdue: false, overdueBy: 0 }
        ] };
      }
    };
  }
  if (!o.noForeshadow) {
    WA.foreshadow = {
      check: function (at) {
        return { ok: true, count: 1, rows: [{ id: 'fs1', content: '断掉的簪子', status: 'planted', at: 5, staleBy: 300 }] };
      },
      stat: function () { return { total: 4, active: 2, resolved: 1, closed: 1 }; }
    };
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array,
    Math: Math, String: String, Number: Number, JSON: JSON, isFinite: isFinite, Date: Date, Error: Error };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: WA, S: WA.suspenseRead };
}

// ── D 功能面 ──
{
  const h = load({ store: { activeCrises: [{ crisisId: 'c1', targetActor: '阿丙', narrativePrompt: '旧账爆发', severity: 60, eruptedAt: 9 }] } });
  const r = h.S.read({ at: 100 });
  a(r && r.ok === true, 'D1: 读得出结果');
  a(r.planted.length === 2, 'D2: 悬着的奇数条全列出（2）');
  a(r.overdue.length === 1 && r.overdue[0].id === 'sp1-promise', 'D3: 该催的只留 overdue=true 那一批');
  a(r.overdue[0].overdueBy === 50, 'D4: 逾期多久原样透传 owner 的 overdueBy');
  a(r.stale.length === 1 && r.stale[0].staleBy === 300, 'D5: 伏笔过期的搁置时长度原样');
  a(r.crises.length === 1 && r.crises[0].severity === 60, 'D6: 已引爆的危机单独一桶');
  a(r.due === 1 && r.counts.overdue === 1, 'D7: due 取 owner 的 overdueCount（不自己数）');
  a(r.counts.planted === 2 && r.counts.stale === 1 && r.counts.crises === 1, 'D8: 四个计数各就各位');
  a(r.counts.foreshadowActive === 2, 'D9: 伏笔在途计数取自 foreshadow.stat（只给计数也照实报）');
}
{
  // 三桶不合并：crises 与 overdue 各自独立，且过期伏笔不会混进 overdue
  const h = load({ store: { activeCrises: [{ crisisId: 'c9', targetActor: '阿丁', severity: 10 }] } });
  const r = h.S.read({ at: 100 });
  a(r.overdue.every(function (x) { return x.source === 'suspense-ledger'; }), 'D10: 该催栏里只有悬念簿来的行（不混伏笔）');
  a(r.crises.every(function (x) { return x.source === 'foreshadow-germination'; }), 'D11: 已引爆栏标清归属');
  a(r.stale.every(function (x) { return x.source === 'foreshadow'; }), 'D12: 伏笔过期栏标清归属');
  a(r.text.indexOf('已引爆') >= 0 && r.text.indexOf('该催') >= 0, 'D13: 一句话读数里三件都念到');
}
{
  // 缺时刻：due 必须是 null（判不了），不是 0（宣布没有逾期）
  const h = load({ overdueRefuse: true });
  const r = h.S.read({});
  a(r.due === null, 'D14: 缺故事时刻 ⇒ due=null（不是 0）');
  a(r.absent.join('|').indexOf('未判定') >= 0, 'D15: 缺席文案明写「未判定 ≠ 没有逾期」');
  a(r.text.indexOf('逾期判不了') >= 0, 'D16: 一句话读数里也照实说判不了');
}
{
  // 源只给计数：absent 必须点名「伏笔只有 check 那批」
  const h = load({ store: {} });
  const r = h.S.read({ at: 100 });
  a(r.absent.join('|').indexOf('只有 check 口') >= 0, 'D17: 点名「foreshadow 只有过期那批」，不给它编全表');
  a(r.absent.join('|').indexOf('activeCrises') >= 0, 'D18: 容器不在时点名「从未引爆过，不是没有读口」');
  a(r.crises.length === 0, 'D19: 没引爆过 ⇒ empty 桶（不是编一条）');
}
{
  // 上限
  const h = load({ store: {} });
  h.S.setSettings({ maxRows: 1 });
  const r = h.S.read({ at: 100 });
  a(r.planted.length === 1, 'D20: maxRows 生效（截到 1 条）');
}
{
  // disabled
  const h = load({ store: {} });
  h.S.setSettings({ enabled: false });
  const r = h.S.read({ at: 100 });
  a(r.ok === false && r.reason === 'disabled', 'D21: 关着时拒读');
}

// ── N 负控制 ──
{
  // 悬念簿整台缺席：不是「一条都没有」，而是点名缺席
  const h = load({ noSuspense: true, store: {} });
  const r = h.S.read({ at: 100 });
  a(r.ok === true && r.planted.length === 0, 'N1: 负控制 —— 悬念簿缺席 ⇒ planted 为空');
  a(r.absent.join('|').indexOf('suspense-ledger：未装载') >= 0, 'N2: 负控制 —— 但必须点名「未装载」，不拿空表冒充');
}
{
  // view 拒读：不能把拒读当空表
  const h = load({ viewRefuse: true, store: {} });
  const r = h.S.read({ at: 100 });
  a(r.planted.length === 0 && r.absent.join('|').indexOf('拒读') >= 0, 'N3: 负控制 —— owner 拒读 ⇒ 点名拒读（不是空表）');
}
{
  // 把 overdue 的 overdue 标志改成 false：该催栏必须变空（证明过滤真在起作用）
  const h = load({ store: {} });
  h.WA.suspenseLedger.overdue = function () { return { ok: true, count: 2, overdueCount: 0, rows: [
    { id: 'x', what: 'w', overdue: false, overdueBy: 0 }] }; };
  const r = h.S.read({ at: 100 });
  a(r.overdue.length === 0 && r.due === 0, 'N4: 负控制 —— owner 说没逾期 ⇒ 该催栏空、due=0（过滤真在起作用）');
}

console.log('V38-EX14: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);