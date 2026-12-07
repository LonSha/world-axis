/**
 * WorldAxis engines/tension-curve.js (v2.651.0) — EXV38-13 张力曲线
 *
 * ── 它治什么（缺口，开工前现场读数）────────────────────────────────
 *   本仓答「张力」的地方有四处，**没有一处把最近 N 轮读成一条曲线**：
 *     · `tension-wakeup`（v2.645.0）只有 `evaluate(state,cfg)` —— 一次判定
 *       「此刻该不该唤醒编排」，输出是 `{shouldWake, kind, reason}`：**一个布尔**，
 *       不是一条时间轴；且它要的是一整份现场（floor / initialized / usableSparks /
 *       turnsSince / engagedTurns / topicShiftStreak / proseLoopStreak /
 *       newWorldbookEntries），缺一项就只会落到 `none`；
 *     · `suspense-ledger`（v2.417.0）有 `stat()` 与 `overdue({at})` —— 答「此刻悬着几条、
 *       逾期几条」，是**存量**，不是曲线；
 *     · `story-rhythm`（v2.524.0）的 `stat()` 记着 `repeats / releases / tones / options /
 *       payback / refused` —— 答「这一路卡了几次、释放了几次」，是**累计计数**，不是曲线；
 *     · `plot-gauge`（v2.153.0）有合成指数 + 趋势环，但它的四分量取的是
 *       causal / foreshadow / threads 三源 —— 那是**剧情材料存量**，不是「戏势 × 悬念 × 节奏」
 *       这三台叙事手感机的合成；且它的趋势环要求 ≥3 个采样，采样由它自己的 `tension()`
 *       调用时机决定，与本台不是同一条时间轴。
 *   所以：「三台各算一段」是真的，「没有人把三段沿轮号连成一条线 + 当前档」也是真的。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `sample(opt)` 取一次读数，把三段合成 0~100 分并落进**进程态环**（按轮号，同轮覆盖）；
 *   `curve(opt)` 把环吐成 `{ curve[], band, since, sources[] }`。
 *   三段各自带权重、各自可读：`parts[]` 里每段都有 `present / value / score / note`。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   1 **不写世界**：零 `store.transact`、零 `draft.`。环是进程态（与 plot-gauge 同口径），
 *     不落盘 —— 写进 store 骨架会把「重启清零」伪装成「有界容器」。
 *   2 **不编戏势现场**：`tension-wakeup.evaluate` 要的那一整份现场，只有调用方（宿主）
 *     拿得到。调用方没给 `opt.scene` 时，戏势段如实 `present:false` +
 *     `note:'no-scene'` —— **不拿默认值凑一个「应该唤醒」**（那会每天报同一个数）。
 *   3 **不替 suspense-ledger 猜今天几号**：`opt.at` 没给时到期段缺席并点名
 *     `missing-at`（owner 自己就这么拒的，本台原样透传）。
 *   4 **缺席按在场权重归一**：段缺席 ⇒ 它和它的权重一并剔除，不按 0 分算
 *     （「无从判定」与「判定为最差」必须分得开）。三台全缺席 ⇒ `score:null` 而非 0。
 *   5 环有界（默认 24 轮），同轮重复采样**覆盖不追加**（否则一次刷新就多一个点）。
 *   6 不改任何 owner 的开关、不催任何 owner 行动 —— 本台只读。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_tensioncurve_settings_v1';
  const DEF = { enabled: true, cap: 24, openCap: 8 };
  const __REG = { key: LS_KEY, def: DEF, module: 'tensionCurve',
    bounds: { cap: [4, 64], openCap: [1, 16] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF, SHADOW || {});
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function saveSettings(next) {
    if (!WA.settingsBus) { SHADOW = Object.assign({}, settings(), next || {}); return { ok: true }; }
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, Object.assign({}, settings(), next || {})));
  }
  let SHADOW = null;

  const stat = { samples: 0, refusals: 0, nulls: 0, lastReason: '', faults: {} };
  function fault(key, e) { stat.faults[key] = (stat.faults[key] || 0) + 1; }
  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

  // 环：进程态，按轮号升序；同轮覆盖。
  const RING = [];   // [{ round, at, score, band, parts: [{key, v}] }]
  let LAST = null;

  /** 四档。档是**读数**不是指令：它只说「此刻绷到什么程度」，不说「该怎么做」。 */
  const BANDS = [
    { key: 'calm', cn: '平缓', upTo: 25 },
    { key: 'steady', cn: '起势', upTo: 50 },
    { key: 'tense', cn: '绷紧', upTo: 75 },
    { key: 'peak', cn: '顶点', upTo: 101 }
  ];
  function bandOf(score) {
    if (!Number.isFinite(score)) return null;
    for (let i = 0; i < BANDS.length; i++) if (score < BANDS[i].upTo) return BANDS[i];
    return BANDS[BANDS.length - 1];
  }

  function roundNow(opt) {
    const given = num(opt && opt.round);
    if (given !== null) return Math.max(0, Math.floor(given));
    try { if (WA.evolution && typeof WA.evolution.roundOf === 'function') return Math.max(0, Math.floor(WA.evolution.roundOf() || 0)); }
    catch (e) { fault('round', e); }
    return 0;
  }
  function atNow(opt) {
    const given = num(opt && opt.at);
    if (given !== null) return given;
    try { if (WA.clock && typeof WA.clock.now === 'function') { const t = num(WA.clock.now('tensionCurve')); if (t !== null) return t; } }
    catch (e) { fault('clock', e); }
    return null;
  }

  /**
   * 三段读数。段顺序 = 权重顺序（存量大 ⇒ 越靠后越像「结果」）。
   * 每段固定 { key, label, w, present, value(0~1|null), note }，缺席段 value 恒 null。
   */
  function partsOf(opt, cfg) {
    const o = opt || {};
    const sources = [];
    const parts = [];

    // ① 戏势（tension-wakeup）：只有调用方给了现场才判 —— 见边界 2。
    const TW = WA.tensionWakeup;
    if (!TW || typeof TW.evaluate !== 'function') {
      parts.push({ key: 'wakeup', label: '戏势', w: 15, present: false, value: null, note: 'owner-absent：tension-wakeup 未装载' });
    } else if (!o.scene || typeof o.scene !== 'object') {
      parts.push({ key: 'wakeup', label: '戏势', w: 15, present: false, value: null,
        note: 'no-scene：宿主没给现场（floor/initialized/turnsSince…），本台不替它编一份' });
    } else {
      let r = null;
      try { r = TW.evaluate(o.scene, o.cfg || {}); } catch (e) { fault('wakeup', e); }
      if (r && typeof r === 'object') {
        sources.push('tensionWakeup.evaluate');
        parts.push({ key: 'wakeup', label: '戏势', w: 15, present: true,
          value: (r.shouldWake === true) ? 1 : 0,
          note: String(r.kind || 'none') + '：' + String(r.reason || '') });
      } else {
        parts.push({ key: 'wakeup', label: '戏势', w: 15, present: false, value: null, note: 'owner-threw：evaluate 没给出读数' });
      }
    }

    // ② 悬念存量（suspense-ledger.stat）
    const SL = WA.suspenseLedger;
    let openCount = null;
    if (!SL || typeof SL.stat !== 'function') {
      parts.push({ key: 'suspense', label: '悬念存量', w: 40, present: false, value: null, note: 'owner-absent：suspense-ledger 未装载' });
    } else {
      let st = null;
      try { st = SL.stat(); } catch (e) { fault('suspense', e); }
      if (st && Number.isFinite(Number(st.open))) {
        sources.push('suspenseLedger.stat');
        openCount = Math.max(0, Math.floor(Number(st.open)));
        parts.push({ key: 'suspense', label: '悬念存量', w: 40, present: true,
          value: clamp01(openCount / Math.max(1, cfg.openCap)),
          note: '悬着 ' + openCount + ' 条（封顶 ' + cfg.openCap + '）· 已核销 ' + Math.max(0, Math.floor(Number(st.closed) || 0)) + ' 条' });
      } else {
        parts.push({ key: 'suspense', label: '悬念存量', w: 40, present: false, value: null, note: 'owner-threw：stat() 没给出读数' });
      }
    }

    // ③ 到期压力（suspense-ledger.overdue）—— 与存量**分两条**：悬着的不等于该催的。
    if (!SL || typeof SL.overdue !== 'function') {
      parts.push({ key: 'due', label: '到期压力', w: 30, present: false, value: null, note: 'owner-absent：suspense-ledger.overdue 不可用' });
    } else {
      let od = null;
      try { od = SL.overdue({ at: o.at }); } catch (e) { fault('due', e); }
      if (od && od.ok === true && Number.isFinite(Number(od.overdueCount))) {
        sources.push('suspenseLedger.overdue');
        const odc = Math.max(0, Math.floor(Number(od.overdueCount)));
        const base = Math.max(1, openCount === null ? Math.max(1, Math.floor(Number(od.count) || 0)) : openCount);
        parts.push({ key: 'due', label: '到期压力', w: 30, present: true,
          value: clamp01(odc / base),
          note: '该催 ' + odc + ' 条 / 悬着共 ' + base + ' 条' });
      } else {
        parts.push({ key: 'due', label: '到期压力', w: 30, present: false, value: null,
          note: 'missing-at：' + String((od && (od.hint || od.reason)) || 'overdue 没给出故事时刻，本台不猜今天几号') });
      }
    }

    // ④ 节奏卡顿（story-rhythm.stat 的累计计数之比）
    const SR = WA.storyRhythm;
    if (!SR || typeof SR.stat !== 'function') {
      parts.push({ key: 'rhythm', label: '节奏卡顿', w: 25, present: false, value: null, note: 'owner-absent：story-rhythm 未装载' });
    } else {
      let st = null;
      try { st = SR.stat(); } catch (e) { fault('rhythm', e); }
      if (st && typeof st === 'object') {
        sources.push('storyRhythm.stat');
        const rep = Math.max(0, Number(st.repeats) || 0);
        const rel = Math.max(0, Number(st.releases) || 0);
        parts.push({ key: 'rhythm', label: '节奏卡顿', w: 25, present: true,
          value: clamp01(rep / (rep + rel + 1)),
          note: '复读 ' + rep + ' 次 / 释放 ' + rel + ' 次' + (rep + rel === 0 ? '（都还没记过：如实 0，不是「很顺」）' : '') });
      } else {
        parts.push({ key: 'rhythm', label: '节奏卡顿', w: 25, present: false, value: null, note: 'owner-threw：stat() 没给出读数' });
      }
    }
    return { parts: parts, sources: sources };
  }

  /** 取一次读数并入环。 */
  function sample(opt) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refusals++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = opt && typeof opt === 'object' ? opt : {};
    const round = roundNow(o);
    const at = atNow(o);
    const got = partsOf(o, cfg);
    const parts = got.parts;

    let activeW = 0;
    parts.forEach(function (p) { if (p.present && p.value !== null) activeW += p.w; });
    let score = null;
    if (activeW > 0) {
      let acc = 0;
      parts.forEach(function (p) { if (p.present && p.value !== null) acc += (p.w / activeW) * p.value; });
      score = Math.round(clamp01(acc) * 1000) / 10;
    }
    if (score === null) stat.nulls++;
    const band = bandOf(score);

    const detail = parts.map(function (p) {
      return { key: p.key, label: p.label, weight: p.w, present: p.present,
        value: p.value === null ? null : Math.round(p.value * 1000) / 1000,
        score: (p.value === null || !activeW) ? null : Math.round((p.w / activeW) * p.value * 1000) / 10,
        note: p.note };
    });

    const rec = { round: round, at: at, score: score, band: band ? band.key : null, parts: detail };
    // 同轮覆盖：一次刷新不该多出一个点。
    let hit = -1;
    for (let i = RING.length - 1; i >= 0; i--) { if (RING[i].round === round) { hit = i; break; } }
    if (hit >= 0) RING[hit] = rec; else RING.push(rec);
    while (RING.length > cfg.cap) RING.shift();

    stat.samples++;
    stat.lastReason = score === null ? 'no-signal' : (band ? band.key : 'ok');
    LAST = { round: round, at: at, score: score, band: band ? band.key : null,
      bandCn: band ? band.cn : null, activeWeight: activeW, detail: detail,
      sources: got.sources, replaced: hit >= 0 };
    return { ok: true, round: round, at: at, score: score,
      band: band ? band.key : null, bandCn: band ? band.cn : null,
      parts: detail, activeWeight: activeW, sources: got.sources,
      text: score === null
        ? '三台都没给出可合成分量（不是 0 分，是这一段没有读数）'
        : ('第 ' + round + ' 轮 · ' + band.cn + '（' + score + '）') };
  }

  /** 把环吐成曲线 + 当前档 + 本档自第几轮起。 */
  function curve(opt) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refusals++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = opt && typeof opt === 'object' ? opt : {};
    const want = num(o.n) === null ? RING.length : Math.max(1, Math.floor(num(o.n)));
    const rows = RING.slice(Math.max(0, RING.length - want));
    const last = rows.length ? rows[rows.length - 1] : null;
    const band = last ? last.band : null;
    let since = null;
    if (band !== null) {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i].band === band) since = rows[i].round; else break;
      }
    }
    const sources = [];
    rows.forEach(function (r) { (r.parts || []).forEach(function (p) { if (p.present) { if (sources.indexOf(p.key) < 0) sources.push(p.key); } }); });
    return { ok: true, count: rows.length, cap: cfg.cap, band: band, since: since,
      curve: rows.map(function (r) { return { round: r.round, at: r.at, score: r.score, band: r.band }; }),
      text: rows.length ? ('最近 ' + rows.length + ' 轮：' + (band || '无档') + (since === null ? '' : '，自第 ' + since + ' 轮起未变档')) : '环里还没有点（本台不替你编一条曲线）' };
  }

  function view() {
    return { enabled: !!settings().enabled, cap: settings().cap, count: RING.length,
      last: LAST ? JSON.parse(JSON.stringify(LAST)) : null,
      text: LAST ? ('上次采样：第 ' + LAST.round + ' 轮 · ' + (LAST.bandCn || '无档')) : '还没采过样' };
  }
  function statView() { return Object.assign({ count: RING.length }, stat, { faults: Object.assign({}, stat.faults) }); }
  function reset() {
    RING.length = 0; LAST = null;
    stat.samples = 0; stat.refusals = 0; stat.nulls = 0; stat.lastReason = ''; stat.faults = {};
    return { ok: true };
  }

  WA.tensionCurve = {
    VERSION: VERSION,
    BANDS: BANDS.map(function (b) { return { key: b.key, cn: b.cn, upTo: b.upTo }; }),
    sample: sample, curve: curve, view: view,
    getSettings: settings, setSettings: saveSettings,
    stat: statView, reset: reset
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/tension-curve.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/tension-curve 已加载（' + VERSION + '）');
})();