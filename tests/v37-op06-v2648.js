#!/usr/bin/env node
// WorldAxis tests/v37-op06-v2648.js (v2.648.0) — OPV37-06 记忆与认知 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   「我知道什么」这块最容易死在四种假绿上：
//     ① **空层被吃掉**：只列有条数的那层 —— 「这层还没结出东西」被念成「这层不存在」；
//     ② **淡了不说**：「记不清」只标个档位、细节直接留空 —— 玩家以为细节还在、只是没显示；
//     ③ **把「淡了」与「被改写」混成一句**：磨损是记忆淡了，解离是记忆被编成了别的；
//     ④ **换掉口径**：页面把 entries 说成 memories，引擎一改名，页静默空白而锁全绿。
//   本锁对四面各咬一条，并咬**另一侧**（该念的必须念出来，不许留空）。
//
// ── 判据分组 ───────────────────────────────────────────────────────
//   A 装载面：页面只读四个引擎（view / list / read），一个写口都不碰。
//   B 分层：三层都念（含 0 条）、条数照念、关着与缺席分开说。
//   C 磨损：「细节记不清」 + 泛称必出现、具体细节必不出现。
//   D 念头：只念**我自己**信着的，深度念成「第 N 手」，已收回仍念。
//   E 可靠性：「被自己编过」与「记不清」必须两句不同。
//   F 缺席面：四层各自点名文件名，绝不渲染成「你没有」。
//   G 端到端：真引擎（分层/磨损/念头）的输出真的穿过页面。
//   N 负控制：删「记不清」/ 吃掉空层 / 混两句 ⇒ 对应判据必须变红。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const PAGE = path.join(BASE, 'ui/pages/player-know-page.js');
const SRC = fs.readFileSync(PAGE, 'utf8');
const PSY = fs.readFileSync(path.join(BASE, 'engines/psyche-dissociation.js'), 'utf8');
console.log('=== v37-op06-v2648: OPV37-06 记忆与认知 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('function memoryBlock(ctx)') >= 0, 'A1: player-know-page 有 memoryBlock');
a(SRC.indexOf('html += memoryBlock(') >= 0, 'A2: page() 真的调用它（不是死函数）');
a(SRC.indexOf('WA.memoryTiers.view') >= 0, 'A3: 读记忆分层（memoryTiers.view）');
a(SRC.indexOf('WA.memoryWear.list') >= 0, 'A4: 读磨损（memoryWear.list）');
a(SRC.indexOf('WA.memeContagion.list') >= 0 && SRC.indexOf('WA.memeContagion.read') >= 0,
  'A5: 读念头（memeContagion.list + read，按人筛携带者）');
a(SRC.indexOf('WA.psycheDissociation.view') >= 0, 'A6: 读解离（psycheDissociation.view）');
const WRITES = ['memoryTiers.knot', 'memoryTiers.sink', 'memoryTiers.clearTier',
  'memoryWear.remember', 'memoryWear.wear',
  'memeContagion.seed', 'memeContagion.spread', 'memeContagion.correct',
  'psycheDissociation.triggerTraumaShock', 'psycheDissociation.confabulateMemory'];
a(WRITES.filter(function (w) { return SRC.indexOf(w) >= 0; }).length === 0,
  'A7: 页面零写（不调 knot/sink/remember/wear/seed/spread/correct/triggerTraumaShock）');
a(PSY.indexOf('function view(actorId)') >= 0 && PSY.indexOf('    view: view,') >= 0,
  'A8: 引擎侧补上读口（psyche-dissociation 导出 view）—— 页面要消费它必须先能读');
a(PSY.indexOf('confabulationRisk: trauma >= 20 || paranoia >= 20') >= 0,
  'A9: 解离风险阀值与 confabulateMemory 的守卫同一对数（不另造一套门槛）');

// ── 夹具 ────────────────────────────────────────────────────────
function makeWA(over, noName) {
  const base = {
    compat: { context: function () { return noName ? {} : { name1: '玩家' }; } },
    memoryTiers: { view: function () {
      return { enabled: true, tierLabel: { shallow: '浅（本轮结）', middle: '中（跨轮同事）', deep: '深（骨干）' },
        counts: { shallow: 3, middle: 1, deep: 0 } };
    } },
    memoryWear: { list: function () { return { ok: true, count: 2, rows: [
      { id: 'm1', tier: 'l2', days: 120, fuzz: 1, fuzzLabel: '有点糊', what: '在集市上和人吵过一架',
        details: null, answerable: { what: true, details: false },
        blurred: { who: '某个人', where: '某个地方', when: '那阵子', count: '一些' } },
      { id: 'm2', tier: 'l0', days: 0, fuzz: 0, fuzzLabel: '清晰', what: '刚才有人敲门',
        details: { who: '老张', where: '门口', when: '刚才', count: 1 },
        answerable: { what: true, details: true }, blurred: null }
    ] }; } },
    memeContagion: {
      list: function () { return { ok: true, count: 2, memes: [
        { id: 'x1', claim: '井里下了毒', depth: 2, count: 1, corrected: false },
        { id: 'x2', claim: '县官要抢人', depth: 1, count: 1, corrected: false }
      ] }; },
      read: function (s) {
        if (s.id === 'x1') return { ok: true, id: 'x1', claim: '井里下了毒', corrected: false,
          carriers: [{ who: '玩家', depth: 2, via: 'relation', chance: 0.24 }] };
        return { ok: true, id: 'x2', claim: '县官要抢人', corrected: false,
          carriers: [{ who: '旁人', depth: 1, via: 'stage', chance: 1 }] };
      }
    },
    psycheDissociation: { view: function (who) {
      return { ok: true, actorId: who, traumaIndex: 35, paranoiaLevel: 22, activeFlashback: false,
        distortion: 'lucid', confabulationRisk: true };
    } }
  };
  const WA = Object.assign(base, over || {});
  Object.keys(over || {}).forEach(function (k) { if (over[k] === null) delete WA[k]; });
  vm.runInNewContext(SRC, { window: { WorldAxis: WA } });
  return WA;
}
const CTX = {
  esc: function (x) { return String(x); },
  sec: function (t, i) { return '<section>[' + t + ']' + i + '</section>'; },
  empty: function (t) { return '<p class=empty>' + t + '</p>'; }
};
function render(over, noName) { return makeWA(over, noName).playerKnowPage.page({}, CTX); }

// ── B 分层 ──────────────────────────────────────────────────────
console.log('B 分层');
{
  const h = render();
  a(h.indexOf('浅（本轮结）') >= 0 && h.indexOf('中（跨轮同事）') >= 0 && h.indexOf('深（骨干）') >= 0,
    'B1 三层标签都念出来（不只念有内容的那几层）');
  a(h.indexOf('深（骨干）</span><b>0 条</b>') >= 0,
    'B2 0 条的层也列 —— 「这层还没结出东西」不许被念成「这层不存在」');
  a(h.indexOf('浅（本轮结）</span><b>3 条</b>') >= 0 && h.indexOf('中（跨轮同事）</span><b>1 条</b>') >= 0,
    'B3 条数照引擎念（3 / 1）');
  const i1 = h.indexOf('浅（本轮结）'), i2 = h.indexOf('中（跨轮同事）'), i3 = h.indexOf('深（骨干）');
  a(i1 >= 0 && i1 < i2 && i2 < i3, 'B4 三层按 浅→中→深 顺序（不按条数排）');
}
{
  const h = render({ memoryTiers: { view: function () { return { enabled: false, tierLabel: {}, counts: {} }; } } });
  a(h.indexOf('记忆分层」在设置里被关掉了') >= 0 && h.indexOf('浅（本轮结）') < 0,
    'B5 关着 ⇒ 说关着、不列层（不借关掉说「你没记住东西」）');
}
{
  const h = render({ memoryTiers: { view: function () { throw new Error('boom-37'); } } });
  a(h.indexOf('没有返回值') >= 0 && h.indexOf('boom-37') < 0,
    'B6 读崩了 ⇒ 说读不出来（不把异常文本拓到页上，也不说成「没有记忆」）');
}

// ── C 磨损 ──────────────────────────────────────────────────────
console.log('C 磨损');
{
  const h = render();
  a(h.indexOf('细节记不清') >= 0, 'C1 磨损档 >= 1 ⇒ 明写「细节记不清」（不能只给档位名）');
  a(h.indexOf('细节：某个人 · 某个地方 · 那阵子 · 一些') >= 0,
    'C2 泛称四项都念出来（人 / 地 / 时 / 数）');
  a(h.indexOf('（记不清）') >= 0, 'C3 糊的那条尾上带「（记不清）」（读起来不像是细节还在）');
  a(h.indexOf('细节：老张 · 门口 · 刚才 · 1 个') >= 0,
    'C4 清晰档念得出具体的人 / 地 / 时 / 数 —— 两侧必须形成对照');
  a(h.indexOf('在集市上和人吵过一架') >= 0 && h.indexOf('刚才有人敲门') >= 0,
    'C5 任何档位都念得出「发生过什么」（what 永不丢）');
  const iBlur = h.indexOf('wj-blur'), iDetail = h.indexOf('wj-detail');
  a(iBlur >= 0 && iDetail > iBlur, 'C6 先念糊的那条（按档位降序）、后念清晰的');
}
{
  const h = render({ memoryWear: { list: function () { return { ok: true, count: 0, rows: [] }; } } });
  a(h.indexOf('还没有登记过任何可磨损的记忆') >= 0 && h.indexOf('wj-blur') < 0,
    'C7 0 条 ⇒ 说「还没有登记过」而不是留空');
}

// ── D 念头 ──────────────────────────────────────────────────────
console.log('D 念头');
{
  const h = render();
  a(h.indexOf('井里下了毒') >= 0, 'D1 我作为携带者的念头念出来');
  a(h.indexOf('第 3 手') >= 0, 'D2 depth 2 念成「第 3 手」（离源头隔几层，不是从 0 起）');
  a(h.indexOf('县官要抢人') < 0, 'D3 别人信着的念头不混进我的清单');
}
{
  const h = render({ memeContagion: {
    list: function () { return { ok: true, count: 1, memes: [{ id: 'x1', claim: '井里下了毒', depth: 0, count: 1, corrected: true }] }; },
    read: function () { return { ok: true, id: 'x1', claim: '井里下了毒', corrected: true,
      carriers: [{ who: '玩家', depth: 0, via: 'seed', chance: null }] }; }
  } });
  a(h.indexOf('已被证据收回') >= 0, 'D4 已被证据收回的念头仍念（你自己还记得它）');
}
{
  const h = render(null, true);
  a(h.indexOf('拿不到你的名字') >= 0, 'D5 拿不到名字 ⇒ 如实说，不拿空 id 去查、也不说「你没被传过」');
}

// ── E 可靠性 ────────────────────────────────────────────────────
console.log('E 可靠性');
{
  const h = render();
  a(h.indexOf('自己编过') >= 0, 'E1 有风险 ⇒ 明说「被自己编过的风险」');
  a(h.indexOf('这和「记不清」不是一回事') >= 0, 'E2 「被改写」与「记不清」分开说（两句不同）');
}
{
  const h = render({ psycheDissociation: { view: function (w) {
    return { ok: true, actorId: w, traumaIndex: 5, paranoiaLevel: 3, activeFlashback: false, distortion: 'lucid', confabulationRisk: false };
  } } });
  a(h.indexOf('没有被解离改写的迹象') >= 0 && h.indexOf('自己编过') < 0,
    'E3 无风险 ⇒ 说没迹象（不硬塞一句风险）');
}
{
  const h = render({ psycheDissociation: { view: function () { return { ok: false, refusal: 'no-record' }; } } });
  a(h.indexOf('没有你的记录') >= 0 && h.indexOf('no-record') >= 0 && h.indexOf('一定可靠') >= 0,
    'E4 no-record ⇒ 念拒收码，且明说「不是你的记忆一定可靠」');
}
{
  const h = render({ psycheDissociation: { view: function (w) {
    return { ok: true, actorId: w, traumaIndex: 70, paranoiaLevel: 60, activeFlashback: true,
      distortion: 'flashback-to:火', confabulationRisk: true };
  } } });
  a(h.indexOf('正处在闪回里') >= 0 && h.indexOf('flashback-to:火') >= 0, 'E5 闪回中 ⇒ 念 distortion');
}

// ── F 缺席面 ────────────────────────────────────────────────────
console.log('F 缺席面（四层各自点名）');
{
  const pairs = [
    ['memoryTiers', 'engines/memory-tiers.js', '记忆分层'],
    ['memoryWear', 'engines/memory-wear.js', '记忆磨损'],
    ['memeContagion', 'engines/meme-contagion.js', '念头传染'],
    ['psycheDissociation', 'engines/psyche-dissociation.js', '心智解离']
  ];
  pairs.forEach(function (p) {
    const over = {}; over[p[0]] = null;
    const h = render(over);
    a(h.indexOf(p[1]) >= 0 && h.indexOf('接线缺口') >= 0,
      'F ' + p[2] + ' 缺席 ⇒ 点名 ' + p[1] + ' + 说明这是接线缺口，不是「你没有」');
  });
}

// ── G 端到端（真引擎 → 真页面）────────────────────────────────
console.log('G 端到端（真引擎 → 真页面）');
{
  // 上面 B–F 全喂我自己写的假读数。一旦引擎改名（entries → memories、fuzz → blur），
  //   B–F 照样全绿而页会静默空白。单向判据等于没有判据：必须有真输出穿过页。
  const ENGINES = ['engines/memory-tiers.js', 'engines/memory-wear.js',
    'engines/meme-contagion.js', 'engines/psyche-dissociation.js'];
  function scene() {
    const mem = {};
    const store = {
      get: function () { return mem; },
      transact: function (fn) {
        const draft = JSON.parse(JSON.stringify(mem));
        const keep = fn(draft);
        if (keep !== false) {
          Object.keys(mem).forEach(function (k) { delete mem[k]; });
          Object.assign(mem, draft);
        }
        return keep !== false;
      },
      withOwnerState: function (key, fn) {
        mem[key] = mem[key] || { actors: {}, _stats: { traumasInflicted: 0, flashbacksTriggered: 0, confabulationsGenerated: 0 } };
        mem[key]._stats = mem[key]._stats || { traumasInflicted: 0, flashbacksTriggered: 0, confabulationsGenerated: 0 };
        return fn(mem[key]);
      }
    };
    const WA = {
      compat: { context: function () { return { name1: '玩家' }; } },
      store: store,
      clock: { now: function () { return 1000; } },
      inputGuard: { text: function (v, m) { return String(v == null ? '' : v).slice(0, m || 80); } },
      rand: { next: function () { return 0.5; } }
    };
    ENGINES.forEach(function (f) {
      vm.runInNewContext(fs.readFileSync(path.join(BASE, f), 'utf8'), { window: { WorldAxis: WA } });
    });
    vm.runInNewContext(SRC, { window: { WorldAxis: WA } });
    return WA;
  }
  const WA = scene();
  a(typeof WA.memoryTiers.knot === 'function' && typeof WA.memoryWear.remember === 'function'
    && typeof WA.memeContagion.seed === 'function' && typeof WA.psycheDissociation.view === 'function',
    'G1 四台真引擎都装上了（否则 G 组是空谈）');

  const k = WA.memoryTiers.knot('井边的事', '井边那晚有人在', { source: '亲见', refs: 2 });
  a(k && k.ok === true, 'G2 真 knot 成功（浅层结一条）');
  a(WA.playerKnowPage.page({}, CTX).indexOf('浅（本轮结）</span><b>1 条</b>') >= 0,
    'G3 真 knot 后页面念「1 条」（分层的计数真的来自引擎）');

  const r = WA.memoryWear.remember({ id: 'mw1', tier: 'l2', conclusion: '在集市上和人吵过一架',
    who: '老张', where: '集市', when: '那年', count: 3 });
  a(r && r.ok === true, 'G4 真 remember 成功（l2）');
  const h0 = WA.playerKnowPage.page({}, CTX);
  a(h0.indexOf('细节：老张 · 集市 · 那年 · 3 个') >= 0, 'G5 刚记下时细节是清楚的（页面念得出人/地/时/数）');
  WA.memoryWear.wear({ days: 120 });
  const h1 = WA.playerKnowPage.page({}, CTX);
  a(h1.indexOf('细节记不清') >= 0 && h1.indexOf('细节：某个人 · 某个地方 · 那阵子 · 一些') >= 0,
    'G6 真 wear 120 天 ⇒ 页面从具体细节变成泛称（同一句话，两副面孔）');
  a(h1.indexOf('在集市上和人吵过一架') >= 0,
    'G7 磨了之后仍念得出「发生过什么」（结论不许跟着糊）');

  const s = WA.memeContagion.seed({ claim: '井里下了毒', from: '玩家' });
  a(s && s.ok === true, 'G8 真 seed 成功（玩家是源头）');
  const h2 = WA.playerKnowPage.page({}, CTX);
  a(h2.indexOf('井里下了毒') >= 0 && h2.indexOf('第 1 手') >= 0,
    'G9 真 seed 后页面念「井里下了毒 · 第 1 手」');

  const t = WA.psycheDissociation.triggerTraumaShock('玩家', { severity: 30, origin: '井' });
  a(t && t.ok === true, 'G10 真 triggerTraumaShock 成功');
  const v = WA.psycheDissociation.view('玩家');
  a(v && v.ok === true && v.confabulationRisk === true, 'G11 真 view 读出风险（trauma 30 >= 20）');
  const h3 = WA.playerKnowPage.page({}, CTX);
  a(h3.indexOf('自己编过') >= 0 && h3.indexOf('创伤 30') >= 0,
    'G12 真创伤后页面念「被自己编过的风险（创伤 30 …）」');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制');
{
  function broken(from, to) {
    const n = SRC.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 40));
    return SRC.split(from).join(to);
  }
  function renderBroken(codeText) {
    const WA = makeWA();
    vm.runInNewContext(codeText, { window: { WorldAxis: WA } });
    return WA.playerKnowPage.page({}, CTX);
  }
  // N1：不写「细节记不清」⇒ C1 必须变红（玩家以为细节还在）
  const b1 = broken("if (f >= 1) meta.push('细节记不清');", '');
  const h1 = renderBroken(b1);
  a(h1.indexOf('细节记不清') < 0, 'N1 不写「细节记不清」⇒ 只剩档位名（C1 会红）');
  // N2：空层不列 ⇒ B2 必须变红
  const b2 = broken('const rows = order.map(function (t) {',
    'const rows = order.filter(function (t) { return Number(counts[t] || 0) > 0; }).map(function (t) {');
  const h2 = renderBroken(b2);
  a(h2.indexOf('深（骨干）') < 0, 'N2 吃掉 0 条的层 ⇒ 深那一层整层不见了（B2 会红）');
  // N3：把「被改写」说成「记不清」⇒ E1/E2 必须变红
  const b3 = broken("你的记忆有被<b>自己编过</b>的风险", '你的记忆有些记不清了');
  const h3 = renderBroken(b3);
  a(h3.indexOf('自己编过') < 0, 'N3 把解离说成「记不清」⇒ 两种处境混成一句（E1 会红）');
  // N4：不念泛称 ⇒ C2 必须变红
  const b4 = broken("return [b.who, b.where, b.when, b.count].filter(Boolean).join(' · ');", "return '';");
  const h4 = renderBroken(b4);
  a(h4.indexOf('wj-blur">细节：（记不清）') >= 0, 'N4 不念泛称 ⇒ 糊的那条细节位只剩空壳（C2 会红）');
  // N5：把「清晰也念细节」拆掉 ⇒ C4 必须变红
  const b5 = broken(": (detailText(r.details) ? '<span class=\"wj-detail\">细节：' + esc(detailText(r.details)) + '</span>' : ''))", ": '')");
  const h5 = renderBroken(b5);
  a(h5.indexOf('老张') < 0, 'N5 清晰档不念细节 ⇒ 糊与清长得一样（C4 会红）');
  // 收尾：真源码逐字还原
  a(fs.readFileSync(PAGE, 'utf8') === SRC,
    'N6 负控制全程未改真源码（逐字比对，sha256 ' + crypto.createHash('sha256').update(SRC).digest('hex').slice(0, 12) + '）');
}
console.log('\nV37-OP06-V2648: ' + (fail ? 'FAIL ' + fail + ' / ' : 'pass（') + pass + (fail ? '' : ' 项）'));
process.exitCode = fail ? 1 : 0;
