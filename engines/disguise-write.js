/**
 * WorldAxis engines/disguise-write.js (v2.651.0) — EXV38-03 换装/易容写口（V38-B1）
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   `attire-state`（衣着）与 `masks`（假面·口径 vs 露馅）**只有读没有玩家写口**：
 *   玩家看得见自己穿什么/遮什么，却**改不了**。K2「做不了」在这一族上的具体形态
 *   就是：引擎能算，玩家一辈子碰不到那把写钥匙。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `disguiseWrite` 把两台的**既有写口**包成玩家动作：`setMask(who,{face,tell})` /
 *   `dropMask(who)` 转 `WA.masks.setMask/dropMask`；`setAttire(spec)` 转
 *   `WA.attireState.update(spec)`（cause/kind/state 原样透传，由 owner 校验）。本模块
 *   **不 own 任何键、不自己 transact**：世界写入仍是那两台 owner 的 transact，
 *   本模块只是一把递给玩家的钥匙。
 *
 * ── 边界（写进头注）──────────────────────────────────────────────
 *   ① **不重建写逻辑**（铁律 7）：校验/裁剪/容量/拒收码全在 owner 内，本模块透传，
 *      不复制一份——复制一份就是第二处真源。
 *   ② **触发他人认知刷新是留面**：改完 attire/mask 后「让别人重新认我」需要事件总线
 *      （shared-awareness）在真宿主里跑；本模块不假装已经广播，如实写在其返回的
 *      `rebroadcast:'pending'` 上，真广播属 V39 事件闭环。
 *   ③ **不编读数**：owner 拒收（reason）原样带出，不改写成成功。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  const LS_KEY = 'worldaxis_disguise_write_settings_v1';
  const DEF = { enabled: true };
  const __REG = { key: LS_KEY, def: DEF, module: 'disguiseWrite' };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { setMasks: 0, dropMasks: 0, setAttires: 0, refused: 0, lastReason: '' };
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }

  function guard() {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    return null;
  }

  /** 易容：设一张假面（口径 face ≠ 露馅 tell，owner 校验）。 */
  function setMask(who, mask) {
    const g = guard(); if (g) return g;
    const w = clean(who, 40);
    if (!w) { stat.refused++; stat.lastReason = 'missing-fields'; return { ok: false, reason: 'missing-fields' }; }
    if (!WA.masks || typeof WA.masks.setMask !== 'function') return { ok: false, reason: 'masks-unavailable' };
    const r = WA.masks.setMask(w, mask || {});
    if (r && r.ok) { stat.setMasks++; return Object.assign({}, r, { outcome: 'mask-set', rebroadcast: 'pending' }); }
    stat.refused++; stat.lastReason = (r && r.reason) || 'setMask-failed';
    return r;
  }

  /** 卸下假面。 */
  function dropMask(who) {
    const g = guard(); if (g) return g;
    const w = clean(who, 40);
    if (!w) { stat.refused++; stat.lastReason = 'missing-fields'; return { ok: false, reason: 'missing-fields' }; }
    if (!WA.masks || typeof WA.masks.dropMask !== 'function') return { ok: false, reason: 'masks-unavailable' };
    const r = WA.masks.dropMask(w);
    if (r && r.ok) { stat.dropMasks++; return Object.assign({}, r, { outcome: 'mask-dropped', rebroadcast: 'pending' }); }
    stat.refused++; stat.lastReason = (r && r.reason) || 'dropMask-failed';
    return r;
  }

  /** 换装：把完整的 attireState.update 规格透传给 owner（cause/kind/state 由 owner 校验）。 */
  function setAttire(spec) {
    const g = guard(); if (g) return g;
    if (!WA.attireState || typeof WA.attireState.update !== 'function') return { ok: false, reason: 'attire-unavailable' };
    const r = WA.attireState.update(spec || {});
    if (r && r.ok) { stat.setAttires++; return Object.assign({}, r, { outcome: 'attire-updated', rebroadcast: 'pending' }); }
    stat.refused++; stat.lastReason = (r && r.reason) || 'attire-update-failed';
    return r;
  }

  /** 只读：某人在「易容」这一面上的现状（有面具/无面具 + 衣着风格），供写后自检。 */
  function view(who) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: true, enabled: false, reason: 'disabled', total: 0, text: '休眠', rows: [] };
    const w = clean(who, 40);
    const out = { ok: true, enabled: true, who: w, mask: null, attireStyle: null, sources: [] };
    if (WA.masks && typeof WA.masks.read === 'function') {
      try { const m = WA.masks.read(w); if (m && m.ok) { out.mask = { face: m.face, tell: m.tell }; out.sources.push('masks'); } } catch (e) {}
    }
    if (WA.attireState && typeof WA.attireState.read === 'function') {
      try { const a = WA.attireState.read(w); if (a && a.ok) { out.attireStyle = a.outfitStyle || null; out.sources.push('attireState'); } } catch (e) {}
    }
    const bits = [];
    if (out.mask) bits.push('假面口径「' + out.mask.face + '」');
    if (out.attireStyle) bits.push(out.attireStyle);
    out.total = out.sources.length;
    out.text = bits.length ? bits.join(' · ') : '此人当前无面具、无衣着登记（可 setMask / setAttire 立起来）';
    out.rows = out.sources.map(function (k) { return { who: w, source: k }; });
    return out;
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

  function reset() { stat.setMasks = 0; stat.dropMasks = 0; stat.setAttires = 0; stat.refused = 0; stat.lastReason = ''; return { ok: true }; }

  WA.disguiseWrite = {
    setMask: setMask,
    dropMask: dropMask,
    setAttire: setAttire,
    view: view,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/disguise-write.js', { kind: 'engine', ver: '2.651.0' });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/disguise-write 已加载（2.651.0）');
  }
})();