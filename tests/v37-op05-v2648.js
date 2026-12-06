#!/usr/bin/env node
// WorldAxis tests/v37-op05-v2648.js (v2.648.0) — OPV37-05 伤病与身体 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「身体」这块最容易死在四种假绿上：
//     ① **块是空壳**：卡片上写了「身体」，但只念一个总数（部位级信息丢了）；
//     ② **档位不可见**：只说「有伤」，不说现在走到哪一档、还能撑几回合；
//     ③ **疤会消失**：治好之后 scar 一起不念了（「废过」被「治好了」抹掉）；
//     ④ **三种状态混说**：引擎缺席 / 记录关着 / 真没伤，全都渲染成「没有伤」。
//   本锁对四面各咬一条，并咬**另一侧**（该说的三种状态必须分得开）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：页面只调 injuryState.read；部位词表归引擎（页面不自备）。
//   B 渲染：无伤 / 四档各自的话术 / 疤在「愈」时仍念 / 多部位一行 / 三种状态分开。
//   N 负控制：把 cap 写死 / 删 disabled 分支 / 疤只在残时念 ⇒ 对应判据必须变红。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const PAGE = path.join(BASE, 'ui/pages/people-page.js');
const SRC = fs.readFileSync(PAGE, 'utf8');
console.log('=== v37-op05-v2648: OPV37-05 伤病与身体 ===');
const IS_SRC = fs.readFileSync(path.join(BASE, 'engines/injury-state.js'), 'utf8');
a(SRC.indexOf('function bodyBlock(name)') >= 0, 'A1: people-page 有 bodyBlock');
a(SRC.indexOf('+ bodyBlock(name)') >= 0, 'A2: personCard 真的调用它（不是死函数）');
a(SRC.indexOf('WA.injuryState.read') >= 0, 'A3: 页面读 injuryState.read（消费引擎读数）');
a(SRC.indexOf('injuryState.hurt') < 0 && SRC.indexOf('injuryState.tick') < 0 && SRC.indexOf('injuryState.treat') < 0,
  'A4: 页面不写伤情（只读，不替玩家受伤/治疗）');
a(SRC.indexOf("'主手'") < 0 && SRC.indexOf("'副手'") < 0 && SRC.indexOf("'躯干'") < 0,
  'A5: 页面**不自备**部位词表（两套表就是两套账）');
a(IS_SRC.indexOf("const PART_LABEL = { head: '头', torso: '躯干', mainHand: '主手', offHand: '副手', legs: '腿' }") >= 0,
  'A6: 部位词表归引擎（injury-state 导出 PART_LABEL）');
a(IS_SRC.indexOf('partLabel: PART_LABEL[r.part] || r.part') >= 0, 'A7: read() 的行里带 partLabel（页面直接念）');
a(SRC.indexOf('r.reason === \'disabled\'') >= 0, 'A8: 关掉引擎与「没有伤」分开判断');

function makeWA(read) {
  return {
    mainWin: { SillyTavern: { getContext: function () { return { name1: '玩家' }; } } },
    store: { get: function () { return { people: { npc: { name: '同伴', location: '集市' } } }; } },
    injuryState: read ? { read: read } : undefined
  };
}
function renderWith(read) {
  const WA = makeWA(read);
  vm.runInNewContext(SRC, { window: { WorldAxis: WA } });
  return WA.panelPeoplePage.render();
}
let lastReadSpec = null;
function readOf(rows, reason) {
  return function (spec) {
    lastReadSpec = spec || null;
    return { ok: true, reason: reason || 'ok', rows: rows || [], states: { hurt: 0, infected: 0, crippled: 0, healed: 0 }, scarred: 0 };
  };
}
function row(part, partLabel, state, stateLabel, left, cap, scar) {
  return { part: part, partLabel: partLabel, state: state, stateLabel: stateLabel, left: left, cap: cap, scar: !!scar };
}

console.log('B 渲染');
{
  const html = renderWith(readOf([]));
  a(html.indexOf('身体：没有伤') >= 0, 'B1 没伤 ⇒ 说「没有伤」');
}
{
  const html = renderWith(readOf([row('mainHand', '主手', 'hurt', '伤', 2, 3, false)]));
  a(html.indexOf('<b>主手</b> 伤（剩 2/3 回合）') >= 0, 'B2 部位级 + 当前档位 + 还能撑几回合（剩 2/3）');
}
{
  const html = renderWith(readOf([row('legs', '腿', 'infected', '感染', 1, 2, false)]));
  a(html.indexOf('<b>腿</b> 感染（剩 1/2 回合）') >= 0, 'B3 感染档：感染 / 剩 1/2 回合（档位不是「伤」）');
}
{
  const html = renderWith(readOf([row('offHand', '副手', 'crippled', '残', null, 0, true)]));
  a(html.indexOf('<b>副手</b> 残 · 留疤') >= 0, 'B4 残档：残 + 留疤（没有回合数，因为不再推进）');
}
{
  const html = renderWith(readOf([row('torso', '躯干', 'healed', '愈', null, 0, true)]));
  a(html.indexOf('<b>躯干</b> 愈 · 留疤') >= 0, 'B5 治好仍念疤（「废过」不许被「治好了」抹掉）');
}
{
  const html = renderWith(readOf([
    row('head', '头', 'hurt', '伤', 1, 3, false),
    row('legs', '腿', 'crippled', '残', null, 0, true)
  ]));
  a(html.indexOf('身体：<b>头</b> 伤（剩 1/3 回合） · <b>腿</b> 残 · 留疤') >= 0,
    'B6 多处伤并在同一行、用「 · 」分隔（不拆成多个块）');
}
{
  const html = renderWith(readOf([row('mainHand', '主手', 'hurt', '伤', 2, 5, false)]));
  a(html.indexOf('（剩 2/5 回合）') >= 0, 'B7 cap 从引擎念（给 5 就写 5 —— 页面不写死 3）');
}
{
  const html = renderWith(null);
  a(html.indexOf('wa-people-body') < 0, 'B8 引擎缺席 ⇒ **整块不渲染**（缺席不等于「没有伤」）');
}
{
  const html = renderWith(readOf([], 'disabled'));
  a(html.indexOf('身体：伤情记录关着') >= 0 && html.indexOf('身体：没有伤') < 0,
    'B9 记录关着 ⇒ 如实说关着，不许说「没有伤」');
}
{
  // 寻址口径：页面上其他块（whereLine / knowsBlock）一律按**人物名字**问，伤情表也必须同口径。
  //   要是这里改用 store 键，真引擎记在名字下的伤就永远读不到 —— 而且是静默读不到。
  lastReadSpec = null;
  renderWith(readOf([]));
  a(lastReadSpec && lastReadSpec.who === '同伴',
    'B10 页面按**人物名字**问伤情（不是 store 键 npc）—— 与 whereLine/knowsBlock 同口径');
}

console.log('G 端到端（真引擎 → 真页面）');
// 注：本组不套 {}：makeStore / scene 要留给 N5 复用（同一夹具，不许两套假 store）。
  // 为什么需要这一组：上面 A/B 全用假读数，而假读数的形状是我自己写的 ——
  // 一旦引擎把 `ok` 改名、或 partLabel 换成别的字段名，A/B 照样全绿，而真页面会静默不渲染。
  // 单向判据等于没有判据：必须有判据让**真引擎的输出**真的穿过页面。
  function makeStore() {
    const th = { mem: { people: { npc: { name: '同伴', location: '集市' } } } };
    th.get = function () { return th.mem; };
    th.transact = function (fn) {
      const draft = JSON.parse(JSON.stringify(th.mem));
      const keep = fn(draft);
      if (keep !== false) th.mem = draft;
      return keep !== false;
    };
    return th;
  }
  function scene(pageSrc) {
    const store = makeStore();
    const WA = {
      mainWin: { SillyTavern: { getContext: function () { return { name1: '玩家' }; } } },
      store: store,
      clock: { now: function () { return 100; } }
    };
    vm.runInNewContext(IS_SRC, { window: { WorldAxis: WA } });
    vm.runInNewContext(pageSrc || SRC, { window: { WorldAxis: WA } });
    return WA;
  }
  const WA = scene();
  a(WA.injuryState && typeof WA.injuryState.read === 'function',
    'G1 真引擎与真页面装在同一个 WA 上，引擎 read 可调（不然 G 组是空谈）');
  const h1 = WA.injuryState.hurt({ who: '同伴', part: 'mainHand', sev: 'laceration' });
  a(h1 && h1.ok === true, 'G2 真 hurt 成功（mainHand / laceration）');
  a(WA.panelPeoplePage.render().indexOf('<b>主手</b> 伤（剩 3/3 回合）') >= 0,
    'G3 真引擎受伤 ⇒ 页面念「主手 伤 剩 3/3」—— 两个文件必须真的对得上字段名');
  WA.injuryState.tick({ rounds: 3 });
  a(WA.panelPeoplePage.render().indexOf('<b>主手</b> 感染（剩 2/2 回合）') >= 0,
    'G4 真 tick 3 回合 ⇒ 页面跟着念「感染 剩 2/2」（档位真的在动）');
  WA.injuryState.tick({ rounds: 2 });
  const h5 = WA.panelPeoplePage.render();
  a(h5.indexOf('<b>主手</b> 残 · 留疤') >= 0 && h5.indexOf('<b>主手</b> 残（剩') < 0,
    'G5 真 tick 到残 ⇒ 页面念「残 · 留疤」且不再念回合数');
  WA.injuryState.treat({ who: '同伴', part: 'mainHand' });
  a(WA.panelPeoplePage.render().indexOf('<b>主手</b> 愈 · 留疤') >= 0,
    'G6 真治好 ⇒ 页面仍念疤（scar 单向，治好不等于没废过）');
  const rr = WA.injuryState.read({});
  const map = WA.injuryState.PART_LABEL;
  a(rr.ok === true && rr.rows.length > 0 && rr.rows.every(function (r) { return r.partLabel === map[r.part]; }),
    'G7 真 read() 每行 partLabel 与 PART_LABEL 逐行对账（两张表不许分叉）');
console.log('N 负控制');
{
  function broken(from, to, base) {
    const c = base || SRC;
    const n = c.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 42));
    return c.split(from).join(to);
  }
  function renderBroken(codeText, read) {
    const WA = makeWA(read);
    vm.runInNewContext(codeText, { window: { WorldAxis: WA } });
    return WA.panelPeoplePage.render();
  }
  // N1：把 cap 写死成 3 ⇒ B7 必须变红（页面自己算数）
  const b1 = broken("line += '（剩 ' + row.left + '/' + row.cap + ' 回合）';",
    "line += '（剩 ' + row.left + '/3 回合）';");
  const h1 = renderBroken(b1, readOf([row('mainHand', '主手', 'hurt', '伤', 2, 5, false)]));
  a(h1.indexOf('（剩 2/3 回合）') >= 0 && h1.indexOf('2/5') < 0,
    'N1 把 cap 写死 3 ⇒ 引擎给 5 也念 3（B7 会红）');
  // N2：删掉 disabled 分支 ⇒ B9 必须变红（关着被说成没伤）
  const b2 = broken("if (r.reason === 'disabled') {", 'if (false) {');
  const h2 = renderBroken(b2, readOf([], 'disabled'));
  a(h2.indexOf('身体：没有伤') >= 0 && h2.indexOf('关着') < 0,
    'N2 删掉 disabled 分支 ⇒ 记录关着被说成「没有伤」（B9 会红）');
  // N3：疤只在残时念 ⇒ B5 必须变红（治好之后疤消失）
  const b3 = broken("if (row.scar) line += ' · 留疤';", "if (row.scar && row.state === 'crippled') line += ' · 留疤';");
  const h3 = renderBroken(b3, readOf([row('torso', '躯干', 'healed', '愈', null, 0, true)]));
  a(h3.indexOf('留疤') < 0, 'N3 疤只在残时念 ⇒ 治好之后疤不见了（B5 会红）');
  // N5：页面改用 store 键寻址 ⇒ 真引擎记在名字下的伤读不到，被说成「没有伤」
  const b5 = broken("WA.injuryState.read({ who: name })", "WA.injuryState.read({ who: 'npc' })");
  const WA5 = scene(b5);
  WA5.injuryState.hurt({ who: '同伴', part: 'mainHand', sev: 'laceration' });
  const h5n = WA5.panelPeoplePage.render();
  a(h5n.indexOf('主手') < 0 && h5n.indexOf('身体：没有伤') >= 0,
    'N5 用 store 键寻址 ⇒ 真引擎的记录读不到、被说成「没有伤」（B10 / G3 会红）');
  // 收尾：真源码逐字还原（负控制只在内存里做，不写文件）
  a(fs.readFileSync(PAGE, 'utf8') === SRC,
    'N4 负控制全程未改真源码（逐字比对，sha256 ' + crypto.createHash('sha256').update(SRC).digest('hex').slice(0, 12) + '）');
}
console.log('\nV37-OP05-V2648: ' + (fail ? 'FAIL ' + fail + ' / ' : 'pass（') + pass + (fail ? '' : ' 项）'));
process.exitCode = fail ? 1 : 0;