#!/usr/bin/env node
// WorldAxis tests/opv30-6-nine-locks-v2618.js — V30 读者面九引擎独立专锁（OPV30-6）
//
// ── 它治什么 ────────────────────────────────────────────────
//   tests/reject-v2780.js 的 V30 段已为九台建了**见证**：真从产品 API 跑出那些拒收码。
//   见证证明「码可达」，而本仓反复吃亏的正是这句话的另一半：码可达 ≠ 改坏了会被抓。
//   见证只有正控制，没有负控制，于是它可以被一条恒真断言喂绿 —— 一个永远返回
//   ok:false 的引擎照样每条码都「可达」。本锁补这一面。
//
// ── 口径（与 tests/opv30-r1-replica-family-v2530.js 同规格）────────────
//   · 单文件九节；G/A/B/C/D 正控制，N 组负控制**真源码破坏**（改内存副本，不碰真文件）。
//   · 装载走 vm 沙箱（mkSandbox/loadFile），不污染 tests/mock.js 的全局。
//   · 每台只披露自己的那一个 store 键；九键两两不同（跨键霸占 ⇒ 容量/挤出全错）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const failed = [];
function a(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); return true; }
  fail++; failed.push(name);
  console.log('  ✗ ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra)));
  return false;
}
const RD = function (rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); };

/** 沙箱：与 r1 同款，补 store/settingsBus 的最小可假造面。 */
function mkSandbox() {
  const win = { console: { log: function () {}, warn: function () {}, error: function () {} } };
  const box = { rows: null, obj: null };
  win.__box = box;
  const sb = {
    window: win, console: win.console,
    JSON: JSON, Math: Math, Object: Object, Array: Array, String: String,
    Number: Number, Boolean: Boolean, RegExp: RegExp, Error: Error, isFinite: isFinite,
    parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN, Date: Date, setTimeout: setTimeout
  };
  // 设置总线的最小可假造面：read/normalize/write 三件事。
  //   为什么不能给 null：九台的 settings() 见 settingsBus 缺席就整份回落 DEF
  //   （enabled:false），于是「setSettings({enabled:true})」之后一切仍报 disabled ——
  //   那不是引擎缺陷，是沙箱没装上它唯一承认的设置真源。
  const bus = {
    __regs: {},
    read: function (r) { return bus.__regs[r] || null; },
    normalize: function (r, o) { return o || {}; },
    // 九台的 setSettings 走的是 saveOrThrow（不是 write）—— 接口名必须以现场为准，
    // 猜成 write 会让 setSettings 抛在 try 里、被吞成 {ok:false,reason:'save-failed'}，
    // 于是 A 面整片报 disabled 而**看不出是沙箱的错**（同「测了但没接上」一族）。
    saveOrThrow: function (r, next) { bus.__regs[r] = next; return true; }
  };
  win.WorldAxis = {
    registerModule: function (n, m) { (win.__regs = win.__regs || []).push({ rel: n, meta: m }); },
    settingsBus: bus,
    store: {
      // get() 必须直接返回 box：引擎的 STORE_KEY（如 'readerMemory'）就写在 box 顶层。
      //   此前返回 {__v30box: box} ⇒ 每台都读成「键缺席」⇒ 回落 __shadow ⇒ dup 判据
      //   永远看不到自己上一轮写进去的行（沙箱缺陷，不是引擎缺陷）。
      get: function () { return box; },
      transact: function (fn, site) {
        // 引擎写的是 `d[STORE_KEY]`、读的是 box 自身那个键 ⇒ 委托对象必须**是** box。
        //   此前写成 `d = {__v30box: box}` 再回写 d.__v30box，等于每次提交后把整箱替换成
        //   {__v30box:…} —— 键全丢，dup 判据永远看不到上一轮写进去的行。
        const r = fn(box);
        if (r === false) return { ok: false, reason: 'tx-refused' };
        return { ok: true, changed: box, site: site };
      },
      init: function () {}
    }
  };
  sb.WA = win.WorldAxis;
  return sb;
}
function loadFile(rel, srcOverride) {
  const sb = mkSandbox();
  const ctx = vm.createContext(sb);
  let threw = null;
  try { vm.runInContext(srcOverride === undefined ? RD(rel) : srcOverride, ctx, { filename: rel }); }
  catch (e) { threw = String(e && e.message); }
  return { wa: sb.WA, win: sb.window, regs: sb.window.__regs || [], threw: threw };
}
/** 负控制：把真源码一段换成另一段，装载副本，跑 fn。真文件不被碰。 */
function negCtl(rel, from, to, fn) {
  const src = RD(rel);
  if (src.indexOf(from) < 0) { a(false, '负控制锚点在场：' + rel + ' :: ' + String(from).slice(0, 28)); return; }
  const m = loadFile(rel, src.split(from).join(to));
  fn(m, rel);
}

// ── 九台名表（与 tests/segments/tool-diag-v092.js 的 RD_NSS 同源）──
const NINE = [
  { ns: 'readerMemory', rel: 'engines/reader-memory.js', key: 'readerMemory' },
  { ns: 'readerLoad', rel: 'engines/reader-load.js', key: 'readerLoad' },
  { ns: 'readerAttention', rel: 'engines/reader-attention.js', key: 'readerAttention' },
  { ns: 'recallCue', rel: 'engines/recall-cue.js', key: 'recallCue' },
  { ns: 'jargonDebt', rel: 'engines/jargon-debt.js', key: 'jargonDebt' },
  { ns: 'threadVisibility', rel: 'engines/thread-visibility.js', key: 'threadVisibility' },
  { ns: 'rewardLag', rel: 'engines/reward-lag.js', key: 'rewardLag' },
  { ns: 'pacingFatigue', rel: 'engines/pacing-fatigue.js', key: 'pacingFatigue' },
  { ns: 'readerConfusion', rel: 'engines/reader-confusion.js', key: 'readerConfusion' }
];

// ══════════ 面 G：九台共同的装载与默认关 ══════════
console.log('\n── G 面：装载一次、默认全关、只写自己那一键 ──');
{
  const mods = {};
  NINE.forEach(function (e) {
    const m = loadFile(e.rel);
    mods[e.ns] = m;
    a(m.threw === null, e.ns + ' 装载不抛', m.threw);
    a(!!m.wa[e.ns], e.ns + ' 已挂 WA.' + e.ns);
    a(m.regs.length === 1 && m.regs[0].rel === e.rel, e.ns + ' 只自注册一次且路径对', m.regs);
    const st = m.wa[e.ns].getSettings();
    a(!!st && st.enabled === false, e.ns + ' 默认 enabled:false（沉默是如实的）', st);
    const v = m.wa[e.ns].view();
    a(!!v, e.ns + ' view() 在场且不抛');
    a(v.shapeOk === true, e.ns + ' 空档下 shapeOk:true（不是形状坏才不渲染）', v.shapeNote || '');
    a(v.storeKey === e.key, e.ns + ' 只披露自己这一个 store 键', v.storeKey);
  });
  const keys = NINE.map(function (e) { return mods[e.ns].wa[e.ns].view().storeKey; });
  a(new Set(keys).size === 9, '九台 store 键两两不同（无跨键霸占）', keys);
}

// ══════════ 面 A：缺证据不猜 ══════════
console.log('\n── A 面：缺证据 ⇒ 拒收，不拿 0 / 空串冒充 ──');
{
  {
    const M = loadFile('engines/reader-memory.js');
    M.wa.readerMemory.setSettings({ enabled: true });
    const r = M.wa.readerMemory.note({ key: 'k1' });
    a(r.ok === false && r.reason === 'no-round', 'reader-memory：拿不到轮号 ⇒ no-round（不拿 0 冒充第 0 轮）', r);
    const ok1 = M.wa.readerMemory.note({ key: 'k1', round: 1 });
    a(ok1.ok === true, 'reader-memory：给了轮号就记', ok1);
    const dup = M.wa.readerMemory.note({ key: 'k1', round: 1 });
    const stDup = M.wa.readerMemory.stat();
    a(dup.reason === 'dup' || stDup.dup === 1,
      'reader-memory：同键同轮第二次 ⇒ dup（返回值或 stat.dup 计数，二者必居其一）', { dup: dup, stat: stDup });
    const noKey = M.wa.readerMemory.note({ round: 2 });
    a(noKey.ok === false && noKey.reason === 'no-key', 'reader-memory：漏 key ⇒ no-key', noKey);
    // gradeOf 是**纯函数**（dRound, nowRound, cfg），不是「按 key 查档」—— 后者是 stateOf。
    //   拿不到 nowRound ⇒ unknown（不当成 fresh），这正是本锁要钉的那一刀。
    const gNull = M.wa.readerMemory.gradeOf(1, null, M.wa.readerMemory.getSettings());
    a(gNull === 'unknown', 'reader-memory：gradeOf 拿不到 nowRound ⇒ unknown（不当成 fresh）', gNull);
    const gNaN = M.wa.readerMemory.gradeOf('x', 5, M.wa.readerMemory.getSettings());
    a(gNaN === 'unknown', 'reader-memory：gradeOf 拿 dRound 非数字 ⇒ unknown（不拿 0 冒充第 0 轮）', gNaN);
    const st = M.wa.readerMemory.stateOf('nope');
    a(st && st.grade === 'unknown' && st.note === 'never-noted',
      'reader-memory：stateOf 查一个从没记过的键 ⇒ unknown + never-noted（不当成 fresh）', st);
  }
  {
    const M = loadFile('engines/reader-load.js');
    M.wa.readerLoad.setSettings({ enabled: true });
    const r = M.wa.readerLoad.record({});
    a(r.ok === false && r.reason === 'no-bytes', 'reader-load：漏字节数 ⇒ no-bytes（不拿 0 字节当成轻载）', r);
    const bad = M.wa.readerLoad.record({ bytes: 'NaN', round: 1 });
    a(bad.ok === false, 'reader-load：bytes 给成非数字 ⇒ 拒收', bad);
    const ok1 = M.wa.readerLoad.record({ bytes: 12000, round: 1 });
    a(ok1.ok === true, 'reader-load：真字节数就记', ok1);
    const v = M.wa.readerLoad.view();
    a(['light','ok','heavy','over','unknown'].indexOf(v.band) >= 0, 'reader-load：band 只落在五档内', v.band);
  }
  {
    const M = loadFile('engines/reader-attention.js');
    M.wa.readerAttention.setSettings({ enabled: true });
    const r = M.wa.readerAttention.score([{ name: '某段', zone: 'middle-earth' }]);
    a(r.rejected.length === 1 && r.rejected[0].reason === 'bad-zone',
      'reader-attention：未知分区 ⇒ bad-zone（进 rejected，不猜成 head）', r.rejected);
    const ok1 = M.wa.readerAttention.score([{ name: '开头段', zone: 'head' }]);
    a(ok1.rows.length === 1, 'reader-attention：真分区进 rows', ok1.rows);
  }
  {
    const M = loadFile('engines/recall-cue.js');
    M.wa.recallCue.setSettings({ enabled: true });
    const r = M.wa.recallCue.require([{ key: 'k1' }]);
    a(r.rows.length === 1 && r.rows[0].why === 'no-cue-src' && r.rows[0].cue === '',
      'recall-cue：三个位一个都没有 ⇒ no-cue-src 且 cue 为空串（只出要求，不发明线索）', r.rows);
  }
  {
    const M = loadFile('engines/jargon-debt.js');
    M.wa.jargonDebt.setSettings({ enabled: true });
    const r = M.wa.jargonDebt.note({});
    a(r.ok === true && r.added === 0 && r.total === 0,
      'jargon-debt：空输入 ⇒ 受理但一条不加（不拿内置 COMMON 表造一笔债）', r);
    // 现场实测：非对象输入也是「受理但 added 0」——本引擎没有输入形状拒收码。
    // 如实记，不为了凑一条红把不存在的行为写成判据（这正是本仓反复反对的）。
    const bad = M.wa.jargonDebt.note('not-an-object');
    a(bad.ok === true && bad.added === 0, 'jargon-debt：非对象输入同样一条不加（无形状拒收码，如实记）', bad);
    const v = M.wa.jargonDebt.view();
    a(v.knownTotal === 0, 'jargon-debt：空档下 knownTotal 是 0 不是假数', v.knownTotal);
  }
  {
    const M = loadFile('engines/thread-visibility.js');
    M.wa.threadVisibility.setSettings({ enabled: true });
    const r = M.wa.threadVisibility.observe([{ key: 'x1' }]);
    const bad = (r.rows || []).filter(function (x) { return x.ok === false; });
    a(bad.length === 1 && bad[0].reason === 'incomplete-dims',
      'thread-visibility：缺 mentions/maxGap/peakProminence ⇒ incomplete-dims（不猜可见度）', bad);
  }
  {
    const M = loadFile('engines/reward-lag.js');
    M.wa.rewardLag.setSettings({ enabled: true });
    const noKey = M.wa.rewardLag.note({});
    a(noKey.ok === false && noKey.reason === 'no-key', 'reward-lag：漏 key ⇒ no-key', noKey);
    const r = M.wa.rewardLag.note({ key: 'p1' });
    a(r.ok === false && r.reason === 'no-plant-round', 'reward-lag：不知道何时埋的 ⇒ no-plant-round（不拿当前轮冒充）', r);
    const ok1 = M.wa.rewardLag.note({ key: 'p1', plant: 2, round: 3 });
    a(ok1.ok === true, 'reward-lag：给了埋设轮就记', ok1);
  }
  {
    const M = loadFile('engines/pacing-fatigue.js');
    M.wa.pacingFatigue.setSettings({ enabled: true });
    const r = M.wa.pacingFatigue.record({ round: 1, intensity: null });
    a(r.ok === false && r.reason === 'no-intensity', 'pacing-fatigue：量不出强度 ⇒ no-intensity（不拿 0 强度当成合法休息）', r);
    const s = M.wa.pacingFatigue.record({ round: 1, intensity: 'NaN' });
    a(s.ok === false, 'pacing-fatigue：强度给成非数字 ⇒ 拒收', s);
    const hasStep = typeof M.wa.pacingFatigue.step === 'function';
    const t = hasStep ? M.wa.pacingFatigue.step(0, 1, 'NaN') : null;
    a(!hasStep || t === null || t.ok === false,
      'pacing-fatigue：step() 实测在出口面上，非数字强度 ⇒ 返回 null（不是拿 0 往下算）', { hasStep: hasStep, t: t });
    const ok1 = M.wa.pacingFatigue.record({ round: 1, intensity: 2 });
    a(ok1.ok === true && ['rest','cruise','grind','crash'].indexOf(ok1.band) >= 0, 'pacing-fatigue：真强度就记且落四档', ok1);
  }
  {
    const M = loadFile('engines/reader-confusion.js');
    M.wa.readerConfusion.setSettings({ enabled: true });
    const r = M.wa.readerConfusion.switchTo({});
    a(r.ok === false && r.reason === 'no-to', 'reader-confusion：不知道切到谁 ⇒ no-to', r);
  }
}

// ══════════ 面 B：脏形状不当空读数 ══════════
console.log('\n── B 面：store 里的不是该有的形状 ⇒ 如实标 shapeOk:false ──');
{
  const M = loadFile('engines/reader-memory.js');
  M.wa.readerMemory.setSettings({ enabled: true });
  M.win.__box.readerMemory = 'oops-not-an-array';
  const v = M.wa.readerMemory.view();
  a(v.shapeOk === false, 'reader-memory：store 里不是数组 ⇒ shapeOk:false', v.shapeOk);
  a(v.count === 0 && v.shapeNote !== '', 'reader-memory：读数置空并写明原因（不当成「0 条记忆」）', v.shapeNote);
  M.win.__box.readerMemory = null;
  const v2 = M.wa.readerMemory.view();
  a(v2.shapeOk === true, 'reader-memory：还原成 null 后 shapeOk 回正', v2.shapeOk);
}

// ══════════ 面 C：默认关时零写 ══════════
console.log('\n── C 面：关着就不写、不裁、不判 ──');
{
  const M = loadFile('engines/reader-memory.js');
  const r = M.wa.readerMemory.note({ key: 'k', round: 1 });
  a(r.ok === false && r.reason === 'disabled', 'reader-memory：默认关 ⇒ disabled（不暗记）', r);
  a(M.win.__box.readerMemory === undefined || M.win.__box.readerMemory === null,
    'reader-memory：默认关时 store 里没落任何行（零写）', M.win.__box.readerMemory);
  const P = loadFile('engines/pacing-fatigue.js');
  const pr = P.wa.pacingFatigue.record({ round: 1, intensity: 3 });
  a(pr.ok === false && pr.reason === 'disabled', 'pacing-fatigue：默认关 ⇒ disabled', pr);
}

// ══════════ 面 D：容器有界 ══════════
console.log('\n── D 面：容器有上界，超限自裁剪并计数 ──');
{
  const M = loadFile('engines/reader-memory.js');
  M.wa.readerMemory.setSettings({ enabled: true, cap: 3 });
  let last = null;
  for (let i = 0; i < 10; i++) { last = M.wa.readerMemory.note({ key: 'k' + i, round: i }); }
  a(last.ok === true, 'reader-memory：连续十笔都受理（不因超限拒写）', last);
  const v = M.wa.readerMemory.view();
  a(v.count <= 3, 'reader-memory：视图里不超过 cap（写入侧自裁剪）', v.count);
  a(v.cap === 3, 'reader-memory：cap 从设置来（不是硬编码）', v.cap);
}

// ══════════ 面 N：负控制（真源码破坏，断言必须变红）══════════
console.log('\n── N 面：把判据改坏，上面的断言必须变红 ──');
// 锚点常量**只写这一份**：N 面拿它做破坏，H 面拿它校验「恰 1 处」。
// 两处各抄一遍正是本仓吃过的亏——判据改了、校验没跟，负控制就悄悄失效。
const ANCH = {
  rmDup: ['engines/reader-memory.js',
    "    if (dupIdx >= 0) {",
    "    if (false) {"],
  rmNoRound: ['engines/reader-memory.js',
    "    if (round === null) { __stat.refused += 1; __stat.lastReason = 'no-round';",
    "    if (round === null) { round = 0; } if (false) { __stat.refused += 1; __stat.lastReason = 'no-round';"],
  pfNoIntensity: ['engines/pacing-fatigue.js',
    "    if (o.intensity === null || o.intensity === undefined || o.intensity === '' ||\n        typeof o.intensity === 'boolean' || typeof o.intensity === 'object') {",
    "    if (false &&\n        false) {"],
  rlDisabled: ['engines/reader-load.js',
    "    if (!cfg.enabled) return { ok: false, reason: 'disabled', band: 'unknown', round: -1 };",
    "    if (false) return { ok: false, reason: 'disabled', band: 'unknown', round: -1 };"],
  rgDisabled: ['engines/reward-lag.js',
    "    if (!cfg.enabled) return { ok: false, reason: 'disabled', band: 'unknown', round: -1 };",
    "    if (false) return { ok: false, reason: 'disabled', band: 'unknown', round: -1 };"],
  rmDisabled: ['engines/reader-memory.js',
    "    if (!cfg.enabled) return { ok: false, reason: 'disabled', round: -1, total: 0, evicted: 0 };",
    "    if (false) return { ok: false, reason: 'disabled', round: -1, total: 0, evicted: 0 };"]
};
function negCtlA(t, fn) { negCtl(t[0], t[1], t[2], fn); }
{
  // N1：去掉 reader-memory 的同键同轮 dup 判据 ⇒ A 面那条必须变红
  negCtlA(ANCH.rmDup, function (m) {
    m.wa.readerMemory.setSettings({ enabled: true });
    m.wa.readerMemory.note({ key: 'k1', round: 1 });
    const again = m.wa.readerMemory.note({ key: 'k1', round: 1 });
    const st = m.wa.readerMemory.stat();
    a(again.reason !== 'dup' && st.dup === 0,
      'N1 负控制：幂等判据没了 ⇒ 同键同轮连记两行（A 面那条不是空断言）', { again: again, stat: st });
  });
  // N2：no-round 改成拿 0 兜底 ⇒ A 面必须变红（正是「Number(null)===0」同族）
  negCtlA(ANCH.rmNoRound, function (m) {
    m.wa.readerMemory.setSettings({ enabled: true });
    const r = m.wa.readerMemory.note({ key: 'kX' });
    a(r.ok === true && r.reason !== 'no-round',
      'N2 负控制：拿 0 冒充第 0 轮时它真的会记（no-round 不是空断言）', r);
  });
  // N3：reader-load 的 enabled 守卫摘掉 ⇒ 关着也照记
  negCtlA(ANCH.rlDisabled, function (m) {
    const r = m.wa.readerLoad.record({ bytes: 12000, round: 1 });
    a(r.ok === true, 'N3 负控制：去掉 enabled 守卫 ⇒ 关着也照记（disabled 不是空断言）', r);
  });
  // N4：pacing-fatigue 的强度存在性守卫一退，`Number(null)===0` 复现
  negCtlA(ANCH.pfNoIntensity, function (m) {
    m.wa.pacingFatigue.setSettings({ enabled: true });
    const r = m.wa.pacingFatigue.record({ round: 1, intensity: null });
    a(r.ok === true, 'N4 负控制：守卫一退，`Number(null)===0` 就把漏报伪装成合法休息（no-intensity 不是空断言）', r);
  });
  // N5：reward-lag 的 enabled 守卫摘掉 ⇒ 关着也照记
  negCtlA(ANCH.rgDisabled, function (m) {
    const r = m.wa.rewardLag.note({ key: 'p1', plant: 2, round: 3 });
    a(r.ok === true, 'N5 负控制：去掉 enabled 守卫 ⇒ 关着也照记（reward-lag 的 disabled 不是空断言）', r);
  });
}

// ══════════ 面 H：负控制没碰真文件 ══════════
console.log('\n── H 面：全部负控制跑完后真源码逐字未变 ──');
{
  const selfSrc = RD('tests/opv30-6-nine-locks-v2618.js');
  // 自证针必须**拼出来**：整串写在这儿的话，H1 会扫到自己而恒假。
  const needles = ['write' + 'FileSync', 'un' + 'linkSync', 'rm' + 'Sync', 'append' + 'FileSync'];
  const hit = needles.filter(function (n) { return selfSrc.indexOf(n) >= 0; });
  a(hit.length === 0, 'H1 本锁自身零写盘调用（负控制只发生在内存副本上）', hit);
  a(selfSrc.indexOf('srcOverride') > 0, 'H2 负控制确实走内存副本通道（srcOverride 在场）');
  // 每个负控制锚点在各自引擎源码里恰出现一次（改了别的同形处 ⇒ 判据失真）。
  const pairs = ['rmDup', 'rmNoRound', 'rlDisabled', 'pfNoIntensity', 'rgDisabled', 'rmDisabled'];
  pairs.forEach(function (k) {
    const t = ANCH[k];
    const n = RD(t[0]).split(t[1]).length - 1;
    a(n === 1, 'H3 负控制锚点在 ' + t[0] + ' 恰 1 处（实 ' + n + '）:: ' + t[1].slice(0, 34), n);
  });
}

/* Product boundary: actual prompt delivered to the mock ST host, not advise() alone. */
{
  const w = require('./ui-gate-sync.js').fresh().WA;
  w.store.init();
  const tier = w.readerInjectTier;
  Object.keys(w.render.getVisibility()).forEach(k => w.render.setVisibility(k, k === 'digest'));
  w.render.buildWorldSnapshot = () => 'CORE';
  let block = 'HEAD\nLONG_TAIL';
  w.digest.buildBlock = () => block;
  let load = 'heavy', fatigue = 'cruise';
  const readLoad = w.readerLoad.view;
  w.readerLoad.view = () => ({ band: load });
  w.pacingFatigue.view = () => ({ band: fatigue });
  function deliver() {
    global.__lastExtensionPrompt = null;
    w.render.applyInjections({ injections: [{ source: '世界推演', content: 'EXTERNAL' }] });
    return { text: global.__lastExtensionPrompt.text, rows: w.store.get().lastInjection.trace };
  }
  delete w.readerInjectTier;
  const base = deliver().text;
  w.readerInjectTier = tier;
  a(base.includes(block) && deliver().text === base, 'I1 default matches absent module byte for byte');
  tier.setSettings({ enabled: true });
  a(deliver().text === base, 'I2 observe-only matches absent module');
  tier.setSettings({ apply: true });
  const taxed = deliver();
  a(taxed.text === base.replace(block, 'HEAD') && taxed.rows.some(r => r.reason === 'reader-tier' && r.to === 'folded'), 'I3 taxed: one internal source shortened, caller constraint intact');
  load = 'over';
  const burn = deliver();
  a(!burn.text.includes('HEAD') && burn.text.includes('CORE') && burn.text.includes('EXTERNAL') && burn.rows.filter(r => r.reason === 'reader-tier' && r.to === 'dropped').length === 1, 'I4 burn: only internal source omitted');
  fatigue = 'unknown';
  a(deliver().text === base, 'I5 missing fatigue wins over previously high load');
  w.pacingFatigue.view = () => ({ settings: { enabled: false }, band: 'crash' });
  a(deliver().text === base, 'I6 disabled stale readings never drive a cut');
  a(w.recallCue.view().shapeOk === true, 'I7 fresh store is a valid cue summary');
  w.store.transact(d => { d.recallCue = []; });
  a(w.recallCue.view().shapeOk && Array.isArray(w.store.get().recallCue), 'I8 legacy empty array is readable without writing');
  w.store.transact(d => { d.recallCue = ['malformed']; });
  const diag = w.toolDiag.collect().readerSurface;
  a(diag.rows.length === 10 && diag.rows.find(r => r.ns === 'recallCue').skipped === 'invalid-store', 'I9 exported diagnostic identifies genuinely malformed cue data');
  w.readerLoad.view = readLoad;
  w.readerLoad.setSettings({ enabled: true });
  let round = 17;
  w.evolution.roundOf = () => round;
  block = '昼雨🌧';
  const bytes = Buffer.byteLength(deliver().text);
  a(readLoad().lastBytes === bytes && readLoad().baseline === null, 'I10 actual UTF-8 bytes and no invented first baseline');
  round++;
  deliver();
  a(readLoad().baseline === bytes && readLoad().count === 2, 'I11 next distinct round uses observed baseline');
  deliver();
  a(readLoad().count === 2, 'I12 same-round identical delivery not counted twice');
  w.actionDesk.setSettings({ enabled: true });
  const routed = w.actionDesk.plan('readerSurface.snapshot');
  a(routed.ok && routed.rows.some(r => r.ns === 'recallCue' && r.skipped === 'invalid-store'), 'I13 action desk returns actual diagnostic rows');
  w.pacingFatigue.setSettings({ enabled: true });
  const marked = w.actionDesk.plan('pacingFatigue.record', { round: round, intensity: 1 });
  a(marked.ok && w.pacingFatigue.stat().refused === 0, 'I14 explicit scene intensity reaches its owner');
}
console.log('\n合计：' + pass + ' / ' + (pass + fail));
if (fail) { console.log('失败项：'); failed.forEach(function (n) { console.log('  · ' + n); }); }
process.exit(fail === 0 ? 0 : 1);
