/**
 * WorldAxis engines/standing.js (v2.651.0) — EXV38-02 观感/名声（V38-B1）
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   `power-anchor`（分量：tier / band / 强弱区间）与 `spotlight`（被谁注视）各算一段，
 *   **没有一台回答「在场者对我的评价是什么」**。玩家看得到别人的分量，却看不到
 *   「这份分量落到我身上、此时此刻是什么观感」。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `standing.view(who?)` 是**只读派生口**：给 who 就把 powerAnchor.get 的分量读数
 *   派生成一档 `standing`（band + 强弱区间 + 盲区），并**如实标注**「这是由分量派生的
 *   观感，独立的评价字段尚缺」；不给 who 就数出「有多少人立了分量锚」。
 *   **零世界写**：只调 `WA.powerAnchor.get/list` 与读快照，不 transact。
 *
 * ── 边界（写进头注）──────────────────────────────────────────────
 *   ① **零世界写**：不 own 键、不 transact。
 *   ② **不冒充有真评价**：`standing` 明写是 powerAnchor 的派生，不假装它是一个
 *      独立的名声/口碑字段 —— 真正的「谁在背后怎么议论我」属于 K3 传闻面（V39）。
 *   ③ **不编读数**：powerAnchor 缺席或查无此人就如实报，不补一档「像样」的评价。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  const LS_KEY = 'worldaxis_standing_settings_v1';
  const DEF = { enabled: true };
  const __REG = { key: LS_KEY, def: DEF, module: 'standing' };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { views: 0, composites: 0, refused: 0, lastReason: '' };
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }

  /** 由分量派生一档观感（不是真评价，明写「派生」）。 */
  function deriveStanding(row) {
    if (!row || row.ok === false) return null;
    const band = row.band;
    let bandText;
    switch (band) {
      case 0: bandText = '无足轻重'; break;
      case 1: bandText = '稍有名声'; break;
      case 2: bandText = '举足轻重'; break;
      case 3: bandText = '一方人物'; break;
      case 4: bandText = '执牛耳者'; break;
      case 5: bandText = '如日中天'; break;
      default: bandText = (row.tier != null ? ('档 ' + row.tier) : '未知');
    }
    return {
      band: band, bandText: bandText,
      range: (row.lo != null && row.hi != null) ? (row.lo + '~' + row.hi) : null,
      style: row.style || null,
      weakpoints: (row.weakpoints || []).slice(),
      derivedFrom: 'powerAnchor',
      note: '这是由「分量」派生的观感，不是在背后怎么议论我；真评价属 K3（V39）'
    };
  }

  function view(who) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: true, enabled: false, reason: 'disabled', total: 0, text: '休眠', rows: [] }; }
    stat.views++;
    const w = clean(who, 60);

    if (!WA.powerAnchor || typeof WA.powerAnchor.get !== 'function') {
      return { ok: true, enabled: true, total: 0, text: '未装载', note: 'WA.powerAnchor 不在场：观感派生不出来，不补默认档', rows: [] };
    }

    if (w) {
      let r = null;
      try { r = WA.powerAnchor.get(w); } catch (e) { r = null; }
      if (!r || r.ok === false) {
        return { ok: true, enabled: true, who: w, total: 0, text: '查无分量', note: 'powerAnchor 查无此人：' + ((r && r.reason) || 'not-found') + '，不编评价', standing: null, rows: [] };
      }
      stat.composites++;
      const st = deriveStanding(r);
      return {
        ok: true, enabled: true, who: w, total: 1,
        text: st.bandText + (st.range ? ('（' + st.range + '）') : ''),
        standing: st, sources: ['powerAnchor'],
        rows: [{ who: w, source: 'powerAnchor' }]
      };
    }

    let list = [];
    try { list = WA.powerAnchor.list() || []; } catch (e) { list = []; }
    const total = Array.isArray(list) ? list.length : 0;
    const text = total ? ('立分量锚 ' + total + ' 人') : '还没有人立分量锚（powerAnchor 尚无登记）';
    return { ok: true, enabled: true, total: total, text: text, rows: [] };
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

  function reset() { stat.views = 0; stat.composites = 0; stat.refused = 0; stat.lastReason = ''; return { ok: true }; }

  WA.standing = {
    view: view,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/standing.js', { kind: 'engine', ver: '2.651.0' });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/standing 已加载（2.651.0）');
  }
})();