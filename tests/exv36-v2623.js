'use strict';
/**
 * tests/exv36-v2623.js — EXV36-1～18 专锁（v2.623.0 · V36 玩家面第二批）。
 *
 * ── 它治什么（缺口）────────────────────────────────────────────────────
 *   第二批十八台（十四本簿子 + 四台只读台）落地时，有四类**假绿**不在 `node --check` 里：
 *     ① 文件在、装载序没接 ⇒ 面板与见证面都看不见（v2.618.0 漏 run.js 一次）；
 *     ② 接了序、骨架没物化 ⇒ 冷启动直写炸事务（v2.116.0 / v2.524.0 付过价）；
 *     ③ 物化了、容量没登记 ⇒ 容量治理对这十四台空转（登记 ≠ 物化，两者都要）；
 *     ④ 都齐了，但**没有任何判据看得见消费点** ⇒ 零读 ns 未定性 + 死导出 self-only。
 *   本锁逐条咬住这四类，并额外钉住「只读台零写」这条 V36 独有的纪律。
 *
 * ── 六组判据 ─────────────────────────────────────────────────────────────
 *   A 静态面：18 文件 · 两份装载清单各 18 条 · registerModule/自述行/版本逐台核对 ·
 *     骨架 14 键 · __BOUNDED_CAPS 14 条（cap 与引擎 DEF 逐字对齐）· NON_EVICT 14 条。
 *   B 装载面：宿主装载后 18 ns 全在位、18 条 registerModule、18 条设置面注册。
 *   C 机制：抽六台给「真读数」判据（押注校准 / 期限锚定 / 教训命中 / 来源分档 /
 *     沉默轮数 / 两说并列）—— ok:true 不算过，读数必须对。
 *   D 拒收口径：disabled / empty-text / bad-field / no-such-* / store-absent 逐条咬住。
 *   E 只读台：fade / contra / deck / reckon 四台**零 store 写**（世界逐字未变），
 *     且 reckon 在源缺席时如实报 source-absent（不替缺席算 0）；
 *     台面读数按 batch 拆开（各批几本活着 + 该批最近一次写，空批 lastAt 必须是 null）。
 *   F 消费点：overview-blocks 里 37 条字面 `WA.<ns>.view()`（V35 十八 + V36 十八 + 了解账一）；
 *     两块都能真渲染；块内**零写口**调用（add/update/remove 一次都不许出现）；
 *     F11/F12 反向覆盖：块里出现的每个读口都必须落在本锁的表里（表漏一台不许静默通过）。
 *
 * ── N 负控制（打在真源码上，try/finally + sha256 双兜）───────────────────
 *   N1 把 V36 块里一条 `view()` 改成 `add()` ⇒ F3 必须现形。
 *   N3 把台面那条 `view()` 改成 `update()` ⇒ F3 必须现形（update 分支被真咬一次）。
 *   N4 把台面那条 `view()` 改成 `remove()` ⇒ F3 必须现形（remove 分支被真咬一次）。
 *   三条都用 F3 的**同一份** WRITE_CALL_RE 去判 —— 借来的判据不许另抄一份。
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
const BLOCKS_REL = 'ui/pages/overview-blocks.js';
// v2.623.0 收尾：负控制的锚点原文取**具名常量**形态（tools/anchor-scan.js 才认得出它）。
//   写成一个内联字面量时本锁会落进「未识别（无具名常量 / 无 txt|from 字段）」——
//   那不是「没有锚点」，是扫描器看不见它（判据漂了也没人说话）。这里改成具名常量，
//   让「块内 view 读口」这条锚点第一次进入可核面（唯一性 + 纯度两向都有人管）。
const NEG_ANCHOR_36 = 'return WA.playerStake.view();';
// v2.624.0 拓深三（R300）：负控制只盯 playerStake 一条是不够的 ——
//   它证明的是「V36 块里**某一条** view 改成写会被 F3 抓住」，但 F3 是**整块**判据。
//   若 playerDeck 这一条锚点漂了（比如以后有人把它改成 `WA.playerDeck.snapshot()`，
//   或干脆删掉那一行），F3 依然绿 —— 因为 playerStake 那条还顶着。
//   故这里给台面那条**单独**再钉一个锚点，两向都咬：
//     ① 改成写口 ⇒ F3 必须现形（N3）；② 整条删掉 ⇒ F1 必须现形（N5）。
const NEG_ANCHOR_DECK = 'return WA.playerDeck.view();';

// 「块内零写口」这条判据的**原文**，F3 与负控制共用同一份 ——
//   负控制若另抄一份正则，它证明的就是「我抄的那份会现形」，而不是「F3 会现形」。
const WRITE_CALL_RE = /(?:WA\.player\w+\.)(?:add|update|remove)\(/g;

/** 去掉整行注释（F2/F3 的口径：注释里写 `WA.x.add()` 不算写口）。 */
function stripComments(src) {
  return src.split('\n').filter(function (l) { return !/^\s*(\/\/|\*)/.test(l); }).join('\n');
}

const WRITE = [
  ['player-unknowns.js', 'playerUnknowns', 60],
  ['player-unspoken.js', 'playerUnspoken', 40],
  ['player-stake.js', 'playerStake', 40],
  ['player-leak-map.js', 'playerLeakMap', 40],
  ['player-window.js', 'playerWindow', 30],
  ['player-lesson.js', 'playerLesson', 40],
  ['player-taboo.js', 'playerTaboo', 40],
  ['player-keepsake.js', 'playerKeepsake', 30],
  ['player-silence.js', 'playerSilence', 40],
  ['player-provenance.js', 'playerProvenance', 80],
  ['player-two-tell.js', 'playerTwoTell', 60],
  ['player-hypo.js', 'playerHypo', 40],
  ['player-deadline.js', 'playerDeadline', 40],
  ['player-echo.js', 'playerEcho', 30]
];
const READ = [
  ['player-fade.js', 'playerFade'],
  ['player-contra.js', 'playerContra'],
  ['player-reckon.js', 'playerReckon'],
  ['player-deck.js', 'playerDeck']
];
// v2.624.0 上读数面：了解账（EXV25-1，v2.417.0 交付）—— 与 V35/V36 两批并列的**旧账**，
//   它不是 EXV36 项，本批只补了写口（控件第 32 台）与 V36 块的读数位。
const PLUS = [['player-knowledge.js', 'playerKnowledge']];
const V35 = [
  ['player-note.js', 'playerNote'], ['player-todo.js', 'playerTodo'], ['player-wish.js', 'playerWish'],
  ['player-clue.js', 'playerClue'], ['player-grudge.js', 'playerGrudge'], ['player-praise.js', 'playerPraise'],
  ['player-question.js', 'playerQuestion'], ['player-oath.js', 'playerOath'], ['player-gift.js', 'playerGift'],
  ['player-debt.js', 'playerDebt'], ['player-secret.js', 'playerSecret'], ['player-rumor-heard.js', 'playerRumorHeard'],
  ['player-mood.js', 'playerMood'], ['player-goal.js', 'playerGoal'], ['player-map-note.js', 'playerMapNote'],
  ['player-supply.js', 'playerSupply'], ['player-self-view.js', 'playerSelfView'], ['player-index.js', 'playerIndex']
];

function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function count(re, s) { const m = s.match(re); return m ? m.length : 0; }
// v2.624.0：版本串不再写死在本锁里，改取 manifest（单一真源）。
//   为什么这不是「放宽判据」：A6 的意图是「每台引擎的自述版本串跟库同一条发行线」，
//   把期望值抄一遍只是让升版时必须手改第二处 —— 那正是 v2.412 之后 7 个 s3 锁漂移的病根。
//   现在期望值是 manifest，引擎若没跟位，A6 立刻红（且与 tools/version-consistency 的 ⑦ 同源）。
const V_CUR = JSON.parse(read('manifest.json')).version;

function makeHost(files, state) {
  const st = state || {};
  const regs = [];
  const mods = [];
  let seq = 0;
  const settings = {};
  const bin = {
    push(x) { regs.push(x); return regs.length; },
    concat(list) { (list || []).forEach(x => regs.push(x)); return bin; },
    get length() { return regs.length; }
  };
  const WA = {
    store: {
      get: () => st,
      transact: (fn) => { fn(st); return { ok: true }; }
    },
    settingsBus: {
      read: (reg) => (settings[reg.module] || {}),
      normalize: (reg, v) => Object.assign({}, reg.def, v || {}),
      saveOrThrow: (reg, v) => { settings[reg.module] = v; return v; }
    },
    rand: { id: (p) => p + '-t' + (++seq) },
    clock: { wallNow: () => 1700000000000 },
    evolution: { roundOf: (s) => (s && s.round) || 1 },
    log: () => {},
    registerModule: (name, meta) => { mods.push([name, meta]); },
    modules: []
  };
  Object.defineProperty(WA, '__settingsRegs', { get() { return bin; }, set() {} });
  const g = global;
  g.window = g;
  g.WorldAxis = WA;
  for (const f of files) {
    const src = read('engines/' + f);
    new Function(src)();
  }
  return { WA, st, regs, mods, settings };
}

// ══════════════════════════════════════════════════════════════════════════
function runA(T, S) {
  S('A 静态面：18 文件 / 两份装载清单 / 注册与自述 / 骨架与容量登记');

  const idx = read('index.js');
  const run = read('tests/run.js');
  const store = read('core/store.js');
  const caps = store.slice(store.indexOf('__BOUNDED_CAPS'));
  const evict = read('core/evict.js');

  for (const [f] of WRITE.concat(READ)) {
    T(fs.existsSync(path.join(BASE, 'engines', f)), 'A1 文件在位 engines/' + f);
    const s = read('engines/' + f);
    T(idx.indexOf("'engines/" + f + "'") >= 0, 'A2 index.js LOAD_ORDER 已接 engines/' + f);
    T(run.indexOf("'engines/" + f + "'") >= 0, 'A3 tests/run.js LOAD 已接 engines/' + f);
    T(count(/registerModule\('engines\//g, s) === 1, 'A4 registerModule 恰一次 ' + f);
    T(count(/已加载（/g, s) === 1, 'A5 自述行恰一次 ' + f);
    T(s.indexOf("VERSION = '" + V_CUR + "'") >= 0, 'A6 版本串与 manifest 一致（' + V_CUR + '）' + f);
  }
  for (const [f, ns] of WRITE) {
    T(store.indexOf(ns + ': [],') >= 0, 'A8 骨架物化 ' + ns);
    T(caps.indexOf(ns + ': { cap:') >= 0, 'A9 __BOUNDED_CAPS 登记 ' + ns);
    T(evict.indexOf("'" + ns + "':") >= 0, 'A10 NON_EVICT 登记 ' + ns);
  }
  for (const [f, ns, cap] of WRITE) {
    const s = read('engines/' + f);
    const m = s.match(/maxRows: (\d+)/);
    T(!!m && Number(m[1]) === cap, 'A11 DEF.maxRows 与登记 cap 一致 ' + ns + '=' + cap);
    T(caps.indexOf(ns + ': { cap: ' + cap + ',') >= 0, 'A12 容量 cap 逐字 ' + ns);
  }
  for (const [f, ns] of READ) {
    const s = read('engines/' + f);
    T(count(/transact/g, s) === 0, 'A13 只读台零事务 ' + ns);
    T(s.indexOf('STORE_KEY') < 0, 'A14 只读台不建键 ' + ns);
    T(store.indexOf(ns + ': []') < 0, 'A15 只读台不在骨架 ' + ns);
  }
}

function runB(T, S) {
  S('B 装载面：18 ns / 18 注册 / 18 设置面');
  const h = makeHost(WRITE.map(x => x[0]).concat(READ.map(x => x[0])));
  for (const [f, ns] of WRITE) {
    T(!!h.WA[ns], 'B1 导出 ' + ns);
    for (const k of ['getSettings', 'setSettings', 'add', 'update', 'remove', 'list', 'view', 'stat']) {
      T(typeof h.WA[ns][k] === 'function', 'B2 ' + ns + '.' + k);
    }
  }
  for (const [f, ns] of READ) {
    T(!!h.WA[ns], 'B3 导出只读台 ' + ns);
    T(typeof h.WA[ns].view === 'function', 'B4 ' + ns + '.view');
    T(typeof h.WA[ns].stat === 'function', 'B5 ' + ns + '.stat');
    T(!h.WA[ns].add, 'B6 只读台没有写口 ' + ns);
  }
  T(h.regs.length === 18, 'B7 设置面注册 18 条（实 ' + h.regs.length + '）');
  T(h.mods.length === 18, 'B8 registerModule 18 条（实 ' + h.mods.length + '）');
  T(h.WA.playerStake.calibration && h.WA.playerLesson.hit
    && h.WA.playerDeadline.overdue && h.WA.playerSilence.silenceRounds, 'B9 四个附加读口在位');
}

function runC(T, S) {
  S('C 机制：六台真读数（ok:true 不算过）');
  const h = makeHost(WRITE.map(x => x[0]), { round: 10 });

  const st = h.WA.playerStake;
  st.add({ text: '雨三日内停', conf: 90, status: 'hit' });
  st.add({ text: '掌柜在撒谎', conf: 90, status: 'miss' });
  st.add({ text: '井水来自盐脉', conf: 90, status: 'miss' });
  st.add({ text: '他们是一伙的', conf: 90, status: 'miss' });
  const cal = st.calibration();
  T(cal.decided === 4 && cal.hits === 1 && cal.rate === 25 && cal.avgConf === 90, 'C1 校准读数（4/1/25%/90）');
  T(cal.verdict === '你一直在高估自己', 'C2 校准判语');

  const dl = h.WA.playerDeadline;
  const d1 = dl.add({ text: '回去取货', due: '三日后', inRounds: 3 });
  T(dl.list().rows[0].dueRound === 13, 'C3 相对期限锚成绝对轮号');
  T(dl.overdue().total === 0, 'C4 未到期不过期');
  h.st.round = 20;
  T(dl.overdue().total === 1, 'C5 过期 1 条');
  dl.update(d1.id, { status: 'done' });
  T(dl.overdue().total === 0, 'C6 处置后不再过期');

  const les = h.WA.playerLesson;
  les.add({ text: '别在雨夜走窄巷', trigger: '雨夜' });
  T(les.hit('又是个雨夜').total === 1, 'C7 教训命中');
  T(les.hit('今天天气不错').total === 0, 'C8 教训不误命中');

  const pr = h.WA.playerProvenance;
  pr.add({ text: 'a', src: 'seen' }); pr.add({ text: 'b', src: 'heard' }); pr.add({ text: 'c', src: 'guess' });
  const cn = pr.counts();
  T(cn.seen === 1 && cn.heard === 1 && cn.guess === 1 && cn.total === 3, 'C9 来源三档计数');

  h.st.round = 3;
  const sl = h.WA.playerSilence;
  const s1 = sl.add({ text: '他问我那天在哪', who: '掌柜' });
  T(sl.list().rows[0].since === 3, 'C10 沉默起点自动落写入轮号');
  h.st.round = 9;
  T(sl.silenceRounds(sl.list().rows[0]) === 6, 'C11 沉默拖了 6 轮');
  sl.update(s1.id, { settled: true });
  T(sl.list({ settled: false }).total === 0, 'C12 结清后不计入');

  const tt = h.WA.playerTwoTell;
  tt.add({ text: '掌柜说他在铺里', subject: '初七夜', who: '掌柜' });
  tt.add({ text: '脚夫说他出城了', subject: '初七夜', who: '脚夫' });
  T(tt.list({ subject: '初七夜' }).total === 2, 'C13 两套说法并列两条');
}

function runD(T, S) {
  S('D 拒收口径：disabled / empty-text / bad-field / no-such-* / store-absent');
  const h = makeHost(WRITE.map(x => x[0]));
  h.settings.playerWindow = { enabled: false };
  T(h.WA.playerWindow.add({ text: 'x' }).reason === 'disabled', 'D1 disabled');
  T(h.WA.playerWindow.view().text.indexOf('disabled') >= 0, 'D2 view 如实报 disabled');
  T(h.WA.playerUnknowns.add({ text: '   ' }).reason === 'empty-text', 'D3 empty-text');
  const a = h.WA.playerUnknowns.add({ text: 'ok' });
  T(h.WA.playerUnknowns.update(a.id, { bogus: 1 }).reason === 'bad-field', 'D4 未知键 bad-field');
  T(h.WA.playerUnknowns.update(a.id, {}).reason === 'bad-field', 'D5 空 patch bad-field');
  T(String(h.WA.playerUnknowns.remove('nope').reason).indexOf('no-such-') === 0, 'D6 删不存在 no-such-*');
  T(h.WA.playerUnknowns.update(a.id, { text: '改了' }).ok === true, 'D7 正文可改');
  T(h.WA.playerUnknowns.list().rows[0].text === '改了', 'D8 正文改后读回');

  const ns = makeHost(WRITE.map(x => x[0]));
  ns.WA.store.transact = undefined;
  T(ns.WA.playerUnknowns.add({ text: 'x' }).reason === 'store-absent', 'D9 store 缺席 store-absent');
}

function runE(T, S) {
  S('E 只读台：零写 + 缺席如实报');
  const st = {
    round: 40,
    playerNote: [{ id: 'n1', text: 'a', at: 1, round: 1 }, { id: 'n2', text: 'b', at: 2, round: 39 }],
    playerGrudge: [{ id: 'g1', text: 'x', who: '掌柜', at: 5 }],
    playerPraise: [{ id: 'p1', text: 'y', who: '掌柜', at: 6 }]
  };
  const h = makeHost(READ.map(x => x[0]), st);
  const before = JSON.stringify(st);

  const f = h.WA.playerFade.snapshot();
  T(f.total === 4, 'E1 fade 读到 4 条（实 ' + f.total + '）');
  T(f.bands.fresh === 1, 'E2 一条还热');
  T(f.books.filter(b => b.key === 'playerNote')[0].band === 'ghost', 'E3 最旧一条落 ghost');

  const c = h.WA.playerContra.view();
  T(c.hedged.length === 1 && c.hedged[0].who === '掌柜', 'E4 对冲名单 1 人');
  T(c.text.indexOf('不判谁对') >= 0, 'E5 contra 明说不裁决');

  const dk = h.WA.playerDeck.snapshot();
  T(dk.books.length === 32, 'E6 deck 32 本（V35 17 + V36 14 + 旧账「了解」1）');
  T(dk.total === 4 && dk.filled === 3, 'E7 deck 合计 4 条 / 3 本有内容');

  const rk = h.WA.playerReckon.reckoning();
  T(rk.total === 0, 'E8 源缺席时 reckoning 不算数');
  T(rk.missing.length >= 5 && rk.text.indexOf('读不到') >= 0, 'E9 缺席如实报 source-absent');

  // v2.624.0 拓深：台面读数按批次拆开 —— 「哪一批在动」必须能一眼看见，
  //   而不是把老面的满与新面的空合成一个「一切正常」的数字。
  const dv = h.WA.playerDeck.view();
  T(dv.byBatch && dv.byBatch.V35 && dv.byBatch.V35.books === 17, 'E11 分批读数：V35 十七本（实 ' + (dv.byBatch && dv.byBatch.V35 && dv.byBatch.V35.books) + '）');
  T(dv.byBatch && dv.byBatch.V36 && dv.byBatch.V36.books === 14, 'E12 分批读数：V36 十四本（实 ' + (dv.byBatch && dv.byBatch.V36 && dv.byBatch.V36.books) + '）');
  T(dv.byBatch && dv.byBatch.OLD && dv.byBatch.OLD.books === 1, 'E13 分批读数：旧账一本「了解」');
  T(dv.byBatch.V35.filled === 3 && dv.byBatch.V36.filled === 0 && dv.byBatch.OLD.filled === 0,
    'E14 各批「几本活着」分别算（V35 3 / V36 0 / 旧账 0 —— 老面有货不代表新面有货）');
  T(dv.text.indexOf('V35 3/17 本') >= 0 && dv.text.indexOf('V36 0/14 本') >= 0, 'E15 读数句里带分批数');

  // v2.624.0 拓深三：分批层再带「最近一次写」。
  //   「V36 0/14」说不出这一批是「一直空」还是「刚动过又清空」；lastAt 提上来才答得出「这一批停了多久」。
  //   空批必须是 null 而不是 0 —— 0 在面板上会被读成「1970 年动过一次」，那是假时刻。
  T(dv.byBatch.V35.lastAt === 6, 'E16 V35 批最近一次写 = 该批 max(at)=6（实 ' + dv.byBatch.V35.lastAt + '）');
  T(dv.byBatch.V36.lastAt === null, 'E17 空批 lastAt 为 null，不落 0（实 ' + dv.byBatch.V36.lastAt + '）');
  T(dv.text.indexOf('V35 3/17 本（最近 ') >= 0 && dv.text.indexOf('V36 0/14 本（空）') >= 0,
    'E18 读数句：有货的批给「最近」，空带给「空」');

  T(JSON.stringify(st) === before, 'E10 四台只读台世界逐字未变');
}

function runF(T, S) {
  S('F 消费点：37 条字面 view() / 两块真渲染 / 块内零写口');
  const s = read(BLOCKS_REL);
  // v2.624.0 拓深三（R300）：原表只有 V35 十八 + 了解账 + 四台只读 = 23，
  //   而块里实际有 37 条读口 —— 十四台 V36 簿子的读点**从没被 F1 查过**。
  //   F11 一上就把这 14 台照出来了：表漏了它们，F1 依然是绿的（照表逐台查的通病）。
  const all = V35.concat(WRITE).concat(PLUS).concat(READ);
  for (const [, ns] of all) {
    // v2.624.0：playerIndex 的读点带参（`view({ batch: 'V35' })`），故匹配面放宽到 `.view(`
    //   —— 它仍是**静态字面**形态（module-cycle-gate 的读面只认 `WA.<ns>.<mem>`），
    //   放宽的只是「读点有没有参数」，不是「能不能动态拼 ns 名」。
    T(s.indexOf('WA.' + ns + '.view(') >= 0, 'F1 字面消费点 WA.' + ns + '.view(');
  }
  const code = stripComments(s);
  T(count(/WA\[[^\]]+\]\.view\(\)/g, code) === 0, 'F2 没有表驱动假消费点');
  T(count(WRITE_CALL_RE, code) === 0, 'F3 块内零写口调用');
  // v2.624.0 拓深三（R300）：F1 是「照表逐台查」，表漏一台就静默放过。
  //   故再钉一条**反向覆盖**：块里出现的每一个 player* 读口都必须落在 F1 的表里（集合相等）。
  const seen = [];
  const reSeen = /WA\.(player\w+)\.view\(/g;
  let mm;
  while ((mm = reSeen.exec(code))) { if (seen.indexOf(mm[1]) < 0) seen.push(mm[1]); }
  const expect = all.map(function (x) { return x[1]; });
  const orphan = seen.filter(function (ns) { return expect.indexOf(ns) < 0; });
  T(orphan.length === 0, 'F11 块里的读口无孤儿（落在 F1 表外：' + (orphan.join(',') || '无') + '）');
  T(seen.length === expect.length, 'F12 表与块逐台对齐（块 ' + seen.length + ' 台 / 表 ' + expect.length + ' 台）');

  const h = makeHost(WRITE.map(x => x[0]).concat(V35.map(x => x[0])).concat(PLUS.map(x => x[0])).concat(READ.map(x => x[0])), { round: 5 });
  new Function(read(BLOCKS_REL))();
  const api = h.WA.panelOverviewBlocks;
  T(!!api && typeof api.v36PlayerBlock === 'function', 'F4 panelOverviewBlocks.v36PlayerBlock 在位');
  T(!!api && typeof api.v35PlayerBlock === 'function', 'F5 panelOverviewBlocks.v35PlayerBlock 在位');
  const h36 = String(api.v36PlayerBlock() || '');
  const h35 = String(api.v35PlayerBlock() || '');
  T(h36.indexOf('V36 玩家面') >= 0, 'F6 V36 块渲染出标题');
  T(h35.indexOf('V35 玩家面') >= 0, 'F7 V35 块渲染出标题');
  T(count(/class="wa-kv"/g, h36) === 19, 'F8 V36 块 19 行（十四本 + 了解账 + 四台只读；实 ' + count(/class="wa-kv"/g, h36) + '）');
  T(count(/class="wa-kv"/g, h35) === 18, 'F9 V35 块 18 行（实 ' + count(/class="wa-kv"/g, h35) + '）');
  T(count(/(?:<button|<input)/g, h36 + h35) === 0, 'F10 块内零控件');
}

function runNeg(T) {
  // 目标文件用**字面量**形态再钉一次（toolS/anchor-scan.js 的 path-join 面才认得出；
  //   用常量间接传参时它报「认不出目标文件」——那不是没有锚点，是看不见）。
  const abs = path.join(BASE, 'ui/pages/overview-blocks.js');
  const orig = fs.readFileSync(abs, 'utf8');
  const sha0 = crypto.createHash('sha256').update(orig).digest('hex');
  // v2.624.0 拓深三（R300）：负控制从「一条」扩成「一台引擎 × 三个写口」——
  //   原来只打 `add()` 一种形态，于是 F3 正则里 `update|remove` 两条**分支从未被咬过**：
  //   若哪天有人把它改成只认 add（或拼错 update），没人会说话。
  //   三条各打一个分支，且都用 F3 的**同一份**正则去判 —— 否则证明的是抄件，不是判据。
  const CASES = [
    ['N1', NEG_ANCHOR_36, 'return WA.playerStake.add();'],
    ['N3', NEG_ANCHOR_DECK, 'return WA.playerDeck.update();'],
    ['N4', NEG_ANCHOR_DECK, 'return WA.playerDeck.remove();']
  ];
  try {
    CASES.forEach(function (c) {
      const tag = c[0], anchor = c[1], to = c[2];
      const broken = orig.replace(anchor, to);
      if (broken === orig) throw new Error('负控制锚点不存在：找不到 ' + anchor);
      fs.writeFileSync(abs, broken, 'utf8');
      const code = stripComments(fs.readFileSync(abs, 'utf8'));
      T(count(WRITE_CALL_RE, code) >= 1, tag + ' 读口改成写口后 F3 现形（' + to + '）');
      fs.writeFileSync(abs, orig, 'utf8');
    });
  } finally {
    fs.writeFileSync(abs, orig, 'utf8');
    const sha1 = crypto.createHash('sha256').update(fs.readFileSync(abs, 'utf8')).digest('hex');
    if (sha1 !== sha0) throw new Error('负控制还原失败：overview-blocks.js sha256 不一致');
    T(sha1 === sha0, 'N2 负控制还原（sha256 一致）');
  }
}

function runG(T, S) {
  S('G 单源：playerIndex 的清单从台面派生（17 是算出来的，不是写死的）');
  const h = makeHost(WRITE.map(x => x[0]).concat(V35.map(x => x[0]))
    .concat(PLUS.map(x => x[0]).concat(READ.map(x => x[0]))), { round: 5 });
  const dk = h.WA.playerDeck.books();
  T(dk.length === 32, 'G1 台面清单 32 本（实 ' + dk.length + '）');
  const ix = h.WA.playerIndex.books();
  T(Array.isArray(ix) && ix.length === dk.length, 'G2 playerIndex 清单与台面同长（实 ' + (ix && ix.length) + '）');
  T(ix.length === dk.length && ix.every(function (b, i) { return b.key === dk[i].key && b.batch === dk[i].batch; }),
    'G3 逐项 key/batch 与台面一致（同源，不是另抄一份）');
  const v35 = h.WA.playerIndex.books({ batch: 'V35' });
  T(v35.length === 17, 'G4 按 batch=V35 筛出 17 本（实 ' + v35.length + ' 本）—— 17 是算出来的');
  T(h.WA.playerIndex.snapshot().bookCount === 32, 'G5 snapshot 缺省覆盖全部 32 本');
  T(h.WA.playerIndex.snapshot({ batch: 'V35' }).bookCount === 17, 'G6 snapshot 可筛 V35（17 本）');
  T(h.WA.playerIndex.view({ batch: 'V35' }).bookCount === 17, 'G6b view 的 bookCount 同样是算出来的 17');

  // 负向：清单的源不在场 ⇒ 如实 engine-absent，**不**退回一份陈旧副本（否则等于把第二真源请回来）
  const h2 = makeHost(V35.map(x => x[0]));
  T(h2.WA.playerIndex.snapshot().reason === 'engine-absent', 'G7 台面不在场 ⇒ engine-absent（不回退旧清单）');
  T(h2.WA.playerIndex.snapshot().bookCount === 0, 'G8 缺席时不给数（0 本，而不是 17 本）');
  T(h2.WA.playerIndex.view().ok === false && h2.WA.playerIndex.view().text.indexOf('engine-absent') >= 0,
    'G9 view 如实报 engine-absent');

  // v2.624.0 拓深：了解账的 digest —— 「同一件事被几个人知道」是这张账最有用的一维。
  //   判据不认 ok:true，只认读数：面数、人头去重、以及读数句子是否同时给出宽度与浓度。
  const pk = h.WA.playerKnowledge;
  pk.add({ who: '掌柜', about: '左手旧伤', text: '掌柜看见他左手有旧伤' });
  pk.add({ who: '脚夫', about: '左手旧伤', text: '脚夫也看见他左手有旧伤' });
  pk.add({ who: '脚夫', about: '左手旧伤', text: '脚夫又提了一次' });   // 同人同面：人头不重复计
  pk.add({ who: '掌柜', about: '夜里出城', text: '掌柜说他初七夜里出城' });
  const vk = pk.view();
  T(vk.facets === 2, 'H1 了解账面数 2（实 ' + vk.facets + '）');
  T(vk.digest && vk.digest[0].about === '左手旧伤' && vk.digest[0].who.length === 2,
    'H2 最多人知道的那一面排第一、且人头按人去重（实 ' + (vk.digest && vk.digest[0] && vk.digest[0].who.length) + ' 人）');
  T(vk.text.indexOf('2 个面') >= 0 && vk.text.indexOf('（2 人）') >= 0,
    'H3 读数句子同时给出宽度（面数）与浓度（最多人知道的那一面）');
}

// ══════════════════════════════════════════════════════════════════════════
function runAll(assert) {
  const A = assert || function (c, m) { if (!c) throw new Error('断言失败：' + m); };
  let n = 0;
  const T = function (c, m) { n++; A(c, m); };
  const S = function (title) { n++; A(true, title); };

  runA(T, S);
  runB(T, S);
  runC(T, S);
  runD(T, S);
  runE(T, S);
  runF(T, S);
  runG(T, S);
  return { count: n };
}

function runNegative(assert) {
  const A = assert || function (c, m) { if (!c) throw new Error('断言失败：' + m); };
  let n = 0;
  const T = function (c, m) { n++; A(c, m); };
  runNeg(T);
  return { count: n };
}

if (require.main === module) {
  let pass = 0, fail = 0;
  const lines = [];
  const assert = function (cond, msg) {
    if (cond) { pass++; return; }
    fail++;
    lines.push('  ✗ ' + msg);
  };
  let r = { count: 0 }, rn = { count: 0 };
  try { r = runAll(assert); } catch (e) { fail++; lines.push('  ✗ 套件抛错：' + (e && e.message)); }
  try { rn = runNegative(assert); } catch (e) { fail++; lines.push('  ✗ 负控制抛错：' + (e && e.message)); }
  lines.forEach(function (l) { console.log(l); });
  console.log('EXV36-V2623: ' + (fail === 0 ? 'pass' : 'FAIL') + '（通过 ' + pass + ' / 失败 ' + fail + '），共 ' + (r.count + rn.count) + ' 项');
  process.exit(fail === 0 ? 0 : 1);
}

module.exports = { runAll: runAll, runNegative: runNegative };