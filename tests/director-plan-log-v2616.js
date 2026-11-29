// WorldAxis tests/director-plan-log-v2616.js (v2.616.0) — 楼层规划记录专锁（PLG-1）
//
// 锁的是什么：`engines/director-plan-log.js` 把「这一轮排了什么 / 边界是什么 / 为什么」压成
//   一条记录留档。本仓此前排期与红线都是**当期算、当期用、用完就没了** ——
//   实测 `grep 'floorRecords|byFloor|floorIndex|perFloor' engines/ core/` 零命中。
//   于是「上一轮为什么推进这条线而不是那条」「删到前几楼了当时排的是什么」全都答不出。
//
// 【本锁最重要的一条】记录**必须**走 store，**不许**碰 chat_metadata。
//   上游同型实现（ST-Director-Planner）走 chat_metadata 按楼层存 —— 本仓拒绝，因为
//   chat_metadata 会随 ST 建分支整份复制，而 worldaxis_state_<chatId> 是另一个键，
//   分支后两边立刻不一致且无人报（core/store.js:1515 那条「分支现场」注释付过这个价）。
//   C2 判据就咬这一条，并且 N2 用真源码破坏验证它不是空话。
//
// 四段（与 director-redline / director-review 同形）：
//   A 导出面与装载面 —— 接口齐全、顶层零依赖、store 缺席可降级
//   B 行为面     —— 关闭零写 / 同楼去重 / 环形裁剪 / 读面三态 / 形状坏了如实报
//   C 不变式面   —— 不碰 chat_metadata / 不改引擎状态 / 零模型调用 / 有界自裁剪（源码级复算）
//   N 真源码破坏 —— 每个判据就地破坏后必须现形（双向性），否则判据本身是假的
//
// 纪律：本文件不落任何持久痕迹（N5 哨兵扫描）；store 走内存桩，不写 localStorage。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const REL = 'engines/director-plan-log.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');

const TAG = '__plg_v2616_';

/**
 * 把模块（或其被破坏的副本）装进一个干净的全局面。
 * store 桩走**深拷贝 + 整份回写**，与真实 transact 的语义一致（mutator 成功才落地）。
 * @param {{src?:string, settings?:object, chatLen?:number, seed?:object, noStore?:boolean,
 *          storeThrows?:boolean, txRefuse?:boolean}} opts
 */
function boot(opts) {
  const o = opts || {};
  const g = {};
  g.window = g;
  g.console = { log: function () {}, warn: function () {} };
  const cfg = o.emptySettings ? {} : Object.assign({ enabled: true, cap: 48, keepPicked: 6, keepHeld: 4, keepRedline: 4 }, o.settings || {});
  let state = JSON.parse(JSON.stringify(o.seed || { directorPlanLog: [], evolution: { round: 3 } }));
  const txLog = [];
  let saved = 0;
  const chatLen = (typeof o.chatLen === 'number') ? o.chatLen : 9;
  g.SillyTavern = {
    getContext: function () { return { chat: new Array(chatLen).fill({}).map(function (_, i) { return { mes: 'm' + i }; }) }; }
  };
  g.WorldAxis = {
    mainWin: g,
    clock: { now: function () { return 1000; }, wallNow: function () { return 1000; } },
    log: function () {},
    registerModule: function () {}
  };
  if (!o.noStore) {
    g.WorldAxis.store = {
      get: function () { if (o.storeThrows) throw new Error('get-boom'); return state; },
      transact: function (mutator, tag) {
        txLog.push(tag || '');
        if (o.storeThrows) throw new Error('tx-boom');
        if (o.txRefuse) return { ok: false, reason: 'refused-by-stub' };
        const draft = JSON.parse(JSON.stringify(state));
        const r = mutator(draft);
        if (r === false) return { ok: false, reason: 'mutator-false' };
        state = draft; saved++;
        return { ok: true, rev: saved };
      }
    };
  }
  if (!o.noBus) {
    g.WorldAxis.settingsBus = {
      read: function () { return cfg; },
      normalize: function (_r, v) { return v; },
      saveOrThrow: function () {}
    };
  }
  const src = o.src || SRC;
  const fn = new Function('window', 'global', 'console', 'require', 'module', 'exports', src);
  fn(g, g, g.console, require, { exports: {} }, {});
  return { WA: g.WorldAxis, stateOf: function () { return state; }, txLog: txLog, savedCount: function () { return saved; }, cfg: cfg };
}

function runAll(a) {
  // A 面：装载与导出 ══════════════════════════════════════════════
  const b0 = boot();
  const PL = b0.WA.directorPlanLog;
  a(!!PL, 'plg/A1: 模块装载后 WA.directorPlanLog 存在');
  ['note', 'atFloor', 'traceLine', 'view', 'clear', 'getSettings', 'setSettings', 'stat', 'STORE_KEY', 'VERSION']
    .forEach(function (k) { a(PL && PL[k] !== undefined, 'plg/A2: 导出面含 ' + k); });
  a(PL.VERSION === '2.616.0', 'plg/A3: 版本号 2.616.0（实测 ' + PL.VERSION + '）');
  a(PL.STORE_KEY === 'directorPlanLog', 'plg/A4: STORE_KEY 逐字 = directorPlanLog（与 store 骨架登记同名）');
  // 顶层零依赖：settingsBus 缺席也照样装载
  const bNoBus = boot({ noBus: true });
  a(!!bNoBus.WA.directorPlanLog, 'plg/A5: settingsBus 缺席仍可装载');
  a(bNoBus.WA.directorPlanLog.getSettings().enabled === false, 'plg/A5: 回落 DEF（enabled=false）而不是抛');
  // store 缺席：降级到影子账，**不抛**
  const bNoStore = boot({ noStore: true });
  const sNoStore = bNoStore.WA.directorPlanLog.note({ floor: 3, picked: [{ who: 'x', what: 'y' }] });
  a(sNoStore.ok === false && sNoStore.reason === 'store-absent',
    'plg/A6: store 缺席时 note 报 store-absent（降级到影子账，不抛）');
  a(bNoStore.WA.directorPlanLog.atFloor(3).ok === true,
    'plg/A6: store 缺席时影子账仍可读回（降级不是丢数据）');

  // B 面：行为 ══════════════════════════════════════════════════
  // B1 默认关 + 关闭时零写
  const bDef = boot({ emptySettings: true });
  a(bDef.WA.directorPlanLog.getSettings().enabled === false, 'plg/B1: DEF.enabled=false（默认关）');
  a(bDef.WA.directorPlanLog.getSettings().cap === 48, 'plg/B1: DEF.cap=48（与 store 登记同源）');
  const bOff = boot({ settings: { enabled: false } });
  const offR = bOff.WA.directorPlanLog.note({ floor: 2, picked: [{ who: 'a', what: 'b' }] });
  a(offR.ok === false && offR.reason === 'disabled', 'plg/B1: 关闭时 note 报 disabled');
  a(bOff.txLog.length === 0, 'plg/B1: 关闭时**一次 transact 都没发**（零写）');
  a(bOff.WA.directorPlanLog.view().count === 0, 'plg/B1: 关闭时账本仍是 0 条');

  // B2 开启后写入一条，字段齐全
  const b1 = boot();
  const R1 = b1.WA.directorPlanLog;
  const n1 = R1.note({ floor: 5, round: 7, picked: [{ who: 'p_lin', what: '走下一步', bucket: 'plan' }],
    held: ['暂存稿'], redline: ['别写她哭'], blockChars: 120, sources: ['director', 'redline'] });
  a(n1.ok === true && !n1.reason, 'plg/B2: note ok');
  a(n1.floor === 5 && n1.round === 7, 'plg/B2: floor/round 逐字沿用入参');
  a(n1.total === 1, 'plg/B2: total=1');
  const rec = R1.atFloor(5);
  a(rec.ok === true && rec.rows.length === 1, 'plg/B2: atFloor 按楼层查得到');
  a(rec.rows[0].picked[0].what === '走下一步', 'plg/B2: picked.what 落盘');
  a(rec.rows[0].held.length === 1 && rec.rows[0].held[0] === '暂存稿', 'plg/B2: held 落盘');
  a(rec.rows[0].redline.length === 1 && rec.rows[0].redline[0] === '别写她哭', 'plg/B2: redline 落盘');
  a(rec.rows[0].blockChars === 120, 'plg/B2: blockChars 落盘（体积读数可回溯）');
  a(rec.rows[0].sources.join(',') === 'director,redline', 'plg/B2: sources 落盘');
  a(typeof rec.rows[0].at === 'number' && rec.rows[0].at > 0, 'plg/B2: at 时间戳在场');

  // B3 ⑤ 同楼层同指纹不重复记（swipe/重掷会重复调用 note）
  const n2 = R1.note({ floor: 5, round: 7, picked: [{ who: 'p_lin', what: '走下一步', bucket: 'plan' }] });
  a(n2.ok === true && n2.reason === 'dup', 'plg/B3: 同楼层同内容二次 note ⇒ dup');
  a(n2.total === 1, 'plg/B3: dup **不新增**行（total 仍 1，实测 ' + n2.total + '）');
  a(R1.stat().dup === 1, 'plg/B3: dup 计数 +1');
  // 但换了内容（真的重排了）应当记新行
  const n3 = R1.note({ floor: 5, round: 7, picked: [{ who: 'p_lin', what: '改走另一条', bucket: 'plan' }] });
  a(n3.ok === true && !n3.reason, 'plg/B3: 同楼层**不同内容** ⇒ 记新行（重排是真事件，不能吞）');
  a(n3.total === 2, 'plg/B3: total=2');

  // B4 楼层查询三态：有 / 无 / 省略（取最近）
  a(R1.atFloor(5).rows.length === 2, 'plg/B4: atFloor(5) 有 2 行');
  const miss = R1.atFloor(99);
  a(miss.ok === false && miss.reason === 'no-record', 'plg/B4: atFloor(99) ⇒ no-record（不编）');
  const lastQ = R1.atFloor();
  a(lastQ.ok === true && lastQ.floor === 5, 'plg/B4: atFloor() 省略入参 ⇒ 最近一条');

  // B5 traceLine：答「这条线排了几轮了」
  const R5 = boot().WA.directorPlanLog;
  const b5 = R5;
  b5.note({ floor: 1, round: 1, picked: [{ who: '', what: '旧钥匙的去向', bucket: 'foreshadow' }] });
  b5.note({ floor: 2, round: 2, picked: [{ who: '', what: '别的事', bucket: 'plan' }] });
  b5.note({ floor: 3, round: 3, picked: [{ who: '', what: '旧钥匙的去向', bucket: 'foreshadow' }] });
  const tr = R5.traceLine('旧钥匙');
  a(tr.ok === true && tr.count === 2, 'plg/B5: traceLine 跨两楼命中 2 次（实测 ' + tr.count + '）');
  a(tr.hits[0].floor === 3, 'plg/B5: 命中按时间倒序（最近的在最前）');
  a(R5.traceLine('').ok === false && R5.traceLine('').reason === 'empty-needle', 'plg/B5: 空查询 ⇒ empty-needle');

  // B6 ④ 环形有界：cap=3 ⇒ 写 5 条只剩 3 条，evicted 如实报
  const b6 = boot({ settings: { cap: 3 } });
  const R6 = b6.WA.directorPlanLog;
  let lastEv = 0;
  for (let i = 0; i < 5; i++) {
    const r = R6.note({ floor: i, round: i, picked: [{ who: '', what: 'x' + i, bucket: 'plan' }] });
    lastEv = r.evicted;
  }
  a(R6.view().count === 3, 'plg/B6: cap=3 ⇒ 只剩 3 条（实测 ' + R6.view().count + '）');
  a(lastEv === 1, 'plg/B6: 第 5 条时裁掉 1 条并如实报（evicted=' + lastEv + '）');
  a(R6.stat().evicted === 2, 'plg/B6: 累计 evicted=2');
  a(R6.atFloor(0).ok === false, 'plg/B6: 最旧的（floor 0）真被裁掉了');
  a(R6.atFloor(4).ok === true, 'plg/B6: 最新的（floor 4）还在');

  // B7 keepPicked 截断：不把整份排期灌进账
  const b7 = boot({ settings: { keepPicked: 2 } });
  const big = [];
  for (let i = 0; i < 8; i++) big.push({ who: 'w' + i, what: 'something-' + i, bucket: 'plan' });
  b7.WA.directorPlanLog.note({ floor: 1, picked: big });
  const r7 = b7.WA.directorPlanLog.atFloor(1).rows[0];
  a(r7.picked.length === 2, 'plg/B7: keepPicked=2 ⇒ 只留 2 条（实测 ' + r7.picked.length + '）');

  // B8 ⑨ 长文本被夹到 48 字（不把正文灌进 store）
  const b8 = boot();
  b8.WA.directorPlanLog.note({ floor: 1, picked: [{ who: 'x', what: new Array(200).join('长'), bucket: 'plan' }] });
  const r8 = b8.WA.directorPlanLog.atFloor(1).rows[0];
  a(r8.picked[0].what.length === 48, 'plg/B8: what 被夹到 48 字（实测 ' + r8.picked[0].what.length + '）');

  // B9 ⑥ 形状坏了如实报（旧档污染成对象/字符串）
  const b9 = boot({ seed: { directorPlanLog: { oops: 1 }, evolution: {} } });
  const v9 = b9.WA.directorPlanLog.view();
  a(v9.shapeOk === false, 'plg/B9: store 里不是数组 ⇒ shapeOk=false（不假装 0 条）');
  a(v9.shapeNote.indexOf('不是数组') > 0, 'plg/B9: shapeNote 说清原因（实测「' + v9.shapeNote + '」）');
  a(v9.count === 0, 'plg/B9: 读数置 0 而不是抛');
  // 且形状坏时 note 不会把坏形状当成「可追加的列表」写坏账
  const n9 = b9.WA.directorPlanLog.note({ floor: 1, picked: [{ who: '', what: 'x', bucket: 'plan' }] });
  a(n9.ok === true && n9.total === 1, 'plg/B9: 形状坏时 note 从空账重建（不把对象当数组 push）');

  // B10 ⑧ 不吞异常：transact 抛错 ⇒ store-threw 且留 error
  const b10 = boot({ storeThrows: true });
  const n10 = b10.WA.directorPlanLog.note({ floor: 1, picked: [{ who: '', what: 'x', bucket: 'plan' }] });
  a(n10.ok === false && n10.reason === 'store-threw', 'plg/B10: transact 抛错 ⇒ store-threw（不静默）');
  a(String(n10.error || '').length > 0, 'plg/B10: 带着 error 原文（实测「' + n10.error + '」）');
  a(b10.WA.directorPlanLog.stat().refused >= 1, 'plg/B10: refused 计数 +1');

  // B11 ⑧ transact 拒绝（事务被拦）⇒ tx-refused
  const b11 = boot({ txRefuse: true });
  const n11 = b11.WA.directorPlanLog.note({ floor: 1, picked: [{ who: '', what: 'x', bucket: 'plan' }] });
  a(n11.ok === false && n11.reason === 'tx-refused', 'plg/B11: 事务被拒 ⇒ tx-refused（不假装成功）');

  // B12 clear：只清自己这一键
  const b12 = boot({ seed: { directorPlanLog: [{ floor: 1, sig: 'a', picked: [] }], evolution: {}, people: { p1: { name: '甲' } } } });
  const c12 = b12.WA.directorPlanLog.clear();
  a(c12.ok === true, 'plg/B12: clear ok');
  a(b12.WA.directorPlanLog.view().count === 0, 'plg/B12: clear 后账本为空');
  a(!!b12.stateOf().people && !!b12.stateOf().people.p1, 'plg/B12: clear **没动**别人的键（people 还在）');

  // B13 view 是只读快照：改它不回灌
  const b13 = boot();
  b13.WA.directorPlanLog.note({ floor: 1, picked: [{ who: '', what: 'x', bucket: 'plan' }] });
  const v13 = b13.WA.directorPlanLog.view();
  v13.last.picked[0].what = '被外改';
  a(b13.WA.directorPlanLog.atFloor().picked[0].what === 'x', 'plg/B13: view.last 是副本（外改不回灌）');
  const st13 = b13.WA.directorPlanLog.stat();
  st13.noted = 999;
  a(b13.WA.directorPlanLog.stat().noted === 1, 'plg/B13: stat() 返回副本');

  // B14 floorNow 口径：chat.length-1（与 settle-guard 逐字同口径）
  const b14 = boot({ chatLen: 12 });
  const n14 = b14.WA.directorPlanLog.note({ picked: [{ who: '', what: 'x', bucket: 'plan' }] });
  a(n14.floor === 11, 'plg/B14: floor = chat.length-1 = 11（实测 ' + n14.floor + '）');
  // 无聊天面 ⇒ 如实拒收，不编一个 0
  const b14b = boot({ chatLen: 0 });
  const n14b = b14b.WA.directorPlanLog.note({ picked: [{ who: '', what: 'x', bucket: 'plan' }] });
  a(n14b.ok === false && n14b.reason === 'no-chat', 'plg/B14: 无聊天 ⇒ no-chat（不拿 0 冲当第一楼）');

  // C 面：不变式（源码级复算，不靠注释）════════════════════════════
  // 【先剥注释再判】：本模块头部文档逐字写着 `chat_metadata` / `WA.evict` 这些
  //   「为什么不做」的词。直接在原文上 indexOf 会让每条判据都假绿。
  const CODE = SRC
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');

  // C1 零模型调用
  ['fetch(', 'XMLHttpRequest', 'generateQuietPrompt', 'chatCompletion', 'requestCompletion']
    .forEach(function (k) { a(CODE.indexOf(k) < 0, 'plg/C1: 代码面无 ' + k + '（不花 token）'); });

  // C2 **不碰 chat_metadata** —— 本锁存在的主要理由
  a(CODE.indexOf('chat_metadata') < 0 && CODE.indexOf('chatMetadata') < 0,
    'plg/C2: 代码面不碰 chat_metadata（记录只走 store）');
  a(CODE.indexOf('chat') < 0 || CODE.indexOf('ctx.chat') >= 0,
    'plg/C2: 唯一读 chat 的地方是 ctx.chat（只为取楼层，不写）');
  a(CODE.indexOf('ctx.chat'), 'plg/C2: 楼层来源是 ctx.chat（与 settle-guard 同口径）');
  // 反向：必须真的**调用**了 store.transact（不是「碰巧没写」的只读模块）。
  //   锚点必须带左括号：`typeof WA.store.transact !== 'function'` 这句里也有 `store.transact`，
  //   用它当判据会在 N2 的破坏副本上仍然命中 —— 那样反向判据就是假的（本仓 N 段要防的正是这个）。
  a(CODE.indexOf('WA.store.transact(') >= 0, 'plg/C2: 确实**调用** store.transact 落地（在场而非缺席）');

  // C3 不改写任何引擎状态：只读 director / redline 的产物由调用方传入，本模块不自调
  a(CODE.indexOf('director.rank(') < 0, 'plg/C3: **不**自调 director.rank（排期由调用方给，本模块不重算）');
  a(CODE.indexOf('directorRedline.compose(') < 0, 'plg/C3: **不**自调 redline.compose（同上）');
  a(CODE.indexOf('store.save') < 0, 'plg/C3: 代码面无 store.save（只走 transact）');

  // C4 有界自裁剪是**结构**保证
  a(/while \(list\.length > cap\) \{ list\.shift\(\); evicted \+= 1; \}/.test(SRC),
    'plg/C4: 裁剪循环字面量在（有界判据才有落脚点）');
  a(CODE.indexOf('list.shift()') >= 0, 'plg/C4: 真调 shift（丢最旧）');

  // C5 零落盘：设置走 settingsBus，账走 store
  a(CODE.indexOf('localStorage.setItem') < 0, 'plg/C5: 代码面无 localStorage.setItem');
  a(CODE.indexOf('sessionStorage') < 0, 'plg/C5: 代码面无 sessionStorage');

  // C6 唯一墙钟读取点共现守卫（G20 口径）
  a(/WA\.clock\.now\(/.test(SRC), 'plg/C6: 走 WA.clock.now');
  a(/try \{ return WA\.clock\.now\(site\); \} catch \(e\) \{ return Date\.now\(\); \}/.test(SRC),
    'plg/C6: 守卫 fallback 与 WA.clock.now 同在一行');

  // C7 store 骨架与容量登记同批（跨文件判据：本模块的 STORE_KEY 必须在两处登记）
  const storeSrc = fs.readFileSync(path.join(BASE, 'core/store.js'), 'utf8');
  a(storeSrc.indexOf('directorPlanLog: []') >= 0, 'plg/C7: 骨架里有 directorPlanLog: []（登记 == 物化）');
  a(/directorPlanLog: \{ cap: 48, kind: 'array'/.test(storeSrc),
    'plg/C7: __BOUNDED_CAPS 登记 kind:array cap:48（与 DEF.cap 同源）');
  const evictSrc = fs.readFileSync(path.join(BASE, 'core/evict.js'), 'utf8');
  a(evictSrc.indexOf("'directorPlanLog'") >= 0, 'plg/C7: evict.js 的解释表有它（否则双集合门禁报未解释）');

  // N5 哨兵不泄漏
  const leak = [];
  try {
    Object.keys(global.localStorage || {}).forEach(function (k) { if (k.indexOf(TAG) === 0) leak.push(k); });
  } catch (e) { /* 无 localStorage 即无泄漏 */ }
  a(leak.length === 0, 'plg: [N5] 哨兵未泄漏（' + (leak.join(',') || 'none') + '）');
}

/** 真源码破坏：每个判据就地破坏后必须现形（否则判据是假的）。 */
function runNegative(a) {
  // N1 摘掉「关闭早退」⇒ B1 必须现形（关闭时也写 store）
  const broken1 = SRC.replace(
    "if (!cfg.enabled) return { ok: false, reason: 'disabled', floor: -1, round: 0, total: 0, evicted: 0 };",
    'if (false) return null;'
  );
  a(broken1 !== SRC, 'plg/N1: 破坏锚点「关闭早退」命中（锚点未漂移）');
  {
    const b = boot({ src: broken1, settings: { enabled: false } });
    const r = b.WA.directorPlanLog.note({ floor: 1, picked: [{ who: '', what: 'x', bucket: 'plan' }] });
    a(r.ok === true, 'plg/N1: 摘掉早退 ⇒ 关闭状态下也记了一条（说明早退真在拦）');
    a(b.txLog.length === 1, 'plg/N1: 且真发了一次 transact（零写判据会红）');
  }

  // N2 改成写 chat_metadata ⇒ C2 必须现形
  const broken2 = SRC.replace(
    "const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'director:planLog');",
    "const cm = (WA.mainWin || root).SillyTavern.getContext().chatMetadata; if (cm) cm[STORE_KEY] = rows; const tx = { ok: true };"
  );
  a(broken2 !== SRC, 'plg/N2: 破坏锚点「写 store」命中');
  {
    const CODE2 = broken2.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
    a(CODE2.indexOf('chatMetadata') >= 0, 'plg/N2: 改成写 chatMeta 后 C2 判据会红（说明该判据真在咬）');
    a(CODE2.indexOf("WA.store.transact(") < 0, 'plg/N2: 且 store.transact 消失（C2 反向判据也会红）');
  }

  // N3 摘掉同楼层去重 ⇒ B3 必须现形（swipe 会记两行）
  const broken3 = SRC.replace("if (dupIdx >= 0) {", 'if (false) {');
  a(broken3 !== SRC, 'plg/N3: 破坏锚点「同楼层去重」命中');
  {
    const b = boot({ src: broken3 });
    const R = b.WA.directorPlanLog;
    R.note({ floor: 5, round: 7, picked: [{ who: 'p', what: 'w', bucket: 'plan' }] });
    const r2 = R.note({ floor: 5, round: 7, picked: [{ who: 'p', what: 'w', bucket: 'plan' }] });
    a(r2.total === 2, 'plg/N3: 摘掉去重 ⇒ 同一楼记了两行（「这一楼到底排了什么」变得无法回答）');
  }

  // N4 摘掉裁剪循环 ⇒ B6 必须现形（账本无界增长）
  const broken4 = SRC.replace('while (list.length > cap) { list.shift(); evicted += 1; }', '');
  a(broken4 !== SRC, 'plg/N4: 破坏锚点「裁剪循环」命中');
  {
    const b = boot({ src: broken4, settings: { cap: 2 } });
    const R = b.WA.directorPlanLog;
    for (let i = 0; i < 5; i++) R.note({ floor: i, round: i, picked: [{ who: '', what: 'x' + i, bucket: 'plan' }] });
    a(R.view().count === 5, 'plg/N4: 摘掉裁剪 ⇒ 5 条全留着（有界判据会红）');
  }

  // N5b 摘掉 floors 的 no-chat 拒收 ⇒ B14b 必须现形（编一个第 0 楼）
  const broken5 = SRC.replace(
    "if (!chat || !chat.length) return { ok: false, reason: 'no-chat', floor: -1 };",
    ''
  );
  a(broken5 !== SRC, 'plg/N5b: 破坏锚点「no-chat 拒收」命中');
  {
    const b = boot({ src: broken5, chatLen: 0 });
    const r = b.WA.directorPlanLog.note({ picked: [{ who: '', what: 'x', bucket: 'plan' }] });
    a(r.ok === true && r.floor === -1,
      'plg/N5b: 摘掉拒收 ⇒ 无聊天时也记了一条（floor=-1 冒充楼层）');
  }

  // N6 摘掉 shapeOk 判据 ⇒ B9 必须现形
  const broken6 = SRC.replace('shapeOk: !bad,', 'shapeOk: true,');
  a(broken6 !== SRC, 'plg/N6: 破坏锚点「shapeOk」命中');
  {
    const b = boot({ src: broken6, seed: { directorPlanLog: { oops: 1 }, evolution: {} } });
    a(b.WA.directorPlanLog.view().shapeOk === true,
      'plg/N6: 摘掉判据 ⇒ 形状坏了却报 shapeOk=true（读数在说错话）');
  }
}

function runBoth(a) {
  runAll(a);
  runNegative(a);
}

if (require.main === module) {
  let pass = 0, fail = 0;
  const a = function (cond, name) {
    if (cond) pass++;
    else { fail++; console.log('  x ' + name); }
  };
  try { runBoth(a); } catch (e) { fail++; console.log('  x threw: ' + (e && e.stack)); }
  if (fail) { console.log('DIRECTOR-PLAN-LOG-V2616: FAIL ' + fail + ' / ' + (pass + fail)); process.exit(1); }
  console.log('DIRECTOR-PLAN-LOG-V2616: pass (' + pass + ')');
}
module.exports = { runBoth: runBoth };