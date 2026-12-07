/**
 * WorldAxis engines/crowd-flow.js (v2.651.0) — EXV38-07 人群态势（V38-B3）
 *
 * ── 它治什么（缺口）───────────────────────────────────────────────
 *   K1「读不到」：`mob-stampede` 把每个地方的人群记成 `crowdCount / panicLevel /
 *   rumorTension / isRioting / barricaded` 五个数，`ensemble` 管演出阵容 ——
 *   **但两台都没有一个读口告诉玩家「此刻这条街上到底挤不挤、会不会失控」**。
 *   现场证据：`ui/` 对 `mobStampede` 的引用数为 0；玩家只在踩踏**已经发生之后**
 *   从叙事里读到结果。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `crowdFlow.view(placeId?)` 是**只读派生口**：把 mob-stampede 落的 owner 状态
 *   （store 顶层键 `mobStampede.places`）翻成一张「现场态势」卡：
 *   `{ crowd, panic, tension, riot, barricaded, toRiot, risk }`。
 *   零 transact、零落键、零缓存。
 *
 * ── 边界（写进头注，比断言更重要）────────────────────────────────
 *   ① **判决在 owner，读数在本模块**：会不会溃决由 `mob-stampede` 的
 *      `riotPanicThreshold` 判；本模块只把「还差多少到溃决」（`toRiot`）算出来，
 *      **绝不自己判一次 riot**（两处判 = 两处会打架）。
 *   ② **分档是读数口径，不是世界事实**：`risk` 的 20 / 50 两个边是**本模块的读法**
 *      （settings 可调、写进头注），引擎没有这个判据 —— 谁把它当成世界判决就错了。
 *   ③ **没有人群 ≠ 没有记录**：某个地方从没被 mob-stampede 记过，`known:false`；
 *      记过但人数为 0，`known:true, crowd:0` —— 两句话不同（前者是没发生，后者是散了）。
 *   ④ **owner 缺席点名**：`mobStampede` 不在场就报 `engines/mob-stampede.js`，
 *      不拿空态势冒充「很平静」。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_crowd_flow_settings_v1';
  const DEF = { enabled: true, high: 20, guarded: 50 };
  const __REG = { key: LS_KEY, def: DEF, module: 'crowdFlow', bounds: { high: [1, 80], guarded: [2, 95] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { views: 0, places: 0, refused: 0, lastReason: '' };

  function snap() { return (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {}; }

  /** owner 落的状态：store 顶层 `mobStampede.places`（cap 128，见 store 的容量表）。 */
  function places() {
    const s = snap();
    const m = s.mobStampede;
    return (m && m.places && typeof m.places === 'object') ? m.places : null;
  }

  /** 溃决阈值：只从 owner 的设置里读；拿不到就 null（不编一个数）。 */
  function riotThreshold() {
    if (!WA.mobStampede || typeof WA.mobStampede.getSettings !== 'function') return null;
    try {
      const cfg = WA.mobStampede.getSettings();
      const n = Number(cfg && cfg.riotPanicThreshold);
      return isFinite(n) ? n : null;
    } catch (e) { return null; }
  }

  function riskOf(toRiot) {
    const cfg = settings();
    if (toRiot === null) return 'unknown';
    if (toRiot <= 0) return 'swept';
    if (toRiot <= cfg.high) return 'high';
    if (toRiot <= cfg.guarded) return 'guarded';
    return 'calm';
  }

  function cardOf(placeId, raw) {
    const p = raw && typeof raw === 'object' ? raw : {};
    const thr = riotThreshold();
    const panic = Math.max(0, Math.min(100, Number(p.panicLevel) || 0));
    const tension = Math.max(0, Math.min(100, Number(p.rumorTension) || 0));
    const crowd = Math.max(0, Number(p.crowdCount) || 0);
    const toRiot = thr === null ? null : Math.round(thr - panic);
    return {
      placeId: placeId,
      known: true,
      crowd: crowd,
      panic: panic,
      tension: tension,
      riot: p.isRioting === true,
      barricaded: p.barricaded === true,
      threshold: thr,
      toRiot: toRiot,
      risk: riskOf(toRiot),
      note: (p.isRioting === true)
        ? '已经溃决（暴动 / 闭锁）—— 这是结果，不是预言'
        : (thr === null
          ? '溃决阈值读不到（mob-stampede 的 getSettings 不可用）—— 所以「还差多少」留空，不编'
          : ('还差 ' + toRiot + ' 点恐慌到溃决（阈值 ' + thr + '）'))
    };
  }

  function view(placeId) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: true, enabled: false, reason: 'disabled', rows: [], text: '人群态势休眠（开关关着）' }; }
    stat.views++;
    const pl = places();
    if (!pl) {
      const why = (WA.mobStampede ? 'mob-stampede 在场但没有留过人群状态' : '`engines/mob-stampede.js` 未装载');
      return {
        ok: true, enabled: true, rows: [], total: 0,
        absentOwner: WA.mobStampede ? null : 'engines/mob-stampede.js',
        text: '人群态势读不到：' + why + ' —— 这不是「街上没人」，是接线缺口'
      };
    }
    const wanted = placeId ? String(placeId).trim() : '';
    const keys = Object.keys(pl).filter(function (k) { return !wanted || k === wanted; });
    const rows = keys.map(function (k) { return cardOf(k, pl[k]); });
    rows.sort(function (a, b) { return (b.panic || 0) - (a.panic || 0); });
    stat.places = rows.length;
    if (wanted && !rows.length) {
      return { ok: true, enabled: true, rows: [], total: 0, placeId: wanted,
        text: '「' + wanted + '」还没有人群记录 —— 没记过与没人，是两句话（这句是前者）' };
    }
    const riot = rows.filter(function (r) { return r.riot; }).length;
    const text = rows.length
      ? ('记着人群的地方 ' + rows.length + ' 处' + (riot ? '，其中 ' + riot + ' 处已溃决' : '，此刻没有溃决'))
      : '还没有任何一处留下人群记录';
    return { ok: true, enabled: true, rows: rows, total: rows.length, text: text };
  }

  function setSettings(patch) {
    if (!WA.settingsBus) return { ok: false, hint: 'settingsBus 不可用' };
    const merged = Object.assign({}, settings(), patch && typeof patch === 'object' ? patch : {});
    try { WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, merged)); }
    catch (e) { return { ok: false, hint: 'write-threw：' + (e && e.message ? e.message : '未知') }; }
    const back = settings();
    if (back.enabled !== merged.enabled) return { ok: false, hint: 'write-verify：写后回读不一致' };
    return { ok: true, settings: back };
  }

  function reset() { stat.views = 0; stat.places = 0; stat.refused = 0; stat.lastReason = ''; return { ok: true }; }

  WA.crowdFlow = {
    version: VERSION,
    view: view,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/crowd-flow.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/crowd-flow 已加载（' + VERSION + '）');
})();