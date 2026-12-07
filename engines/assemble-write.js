/**
 * WorldAxis engines/assemble-write.js (v2.651.0) — EXV38-09 聚散 / 征用写口（V38-B3）
 *
 * ── 它治什么（缺口）───────────────────────────────────────────────
 *   K2「做不了」：`mob-stampede` 有 `setCrowdDensity` / `quellMob`，
 *   `environmental-capacity` 有 `withdraw(resourceId, amount)` —— **但 ui/ 对它们
 *   的引用数为 0**：玩家不能自己聚众、疏散，也不能征用一处场所的物资。
 *   于是「把人都叫到广场来」这件事，在界面上一辈子发生不了。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `assembleWrite.assemble({ placeId, add })`：读当前人数 → **交给 owner**
 *   `mobStampede.setCrowdDensity(placeId, 新数)`；超过场地服务位上限时**先按上限截断
 *   并如实报 `capped:true`**（上限取自 `capacityRead.view` 的 `cap`，没有就不截）。
 *   `disperse({ placeId, to, quell })`：显式给目标人数（不猜「散多少」）；
 *   `quell:true` 时再调 `mobStampede.quellMob`。
 *   `requisition({ placeId, resourceId, amount })`：转发 `envCapacity.withdraw`。
 *   **零 transact、零 draft**：写全部在 owner 里。
 *
 * ── 边界（写进头注，比断言更重要）────────────────────────────────
 *   ① **不自己改 store**：本模块一个 store 键都不碰；读人数只读快照。
 *   ② **不猜增量**：`disperse` 必须给目标人数 —— 「散一半」在不同场地是不同的数，
 *      猜出来的数会让玩家以为自己在指挥，其实在被引擎指挥。
 *   ③ **截断要报**：`capped` + `cap` 一起回，玩家才知道「来的不是全部」。
 *   ④ **owner 缺席点名**：三个 owner 任一不在场都点名文件，不假装「已经安排好了」。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_assemble_write_settings_v1';
  const DEF = { enabled: true, maxAdd: 500 };
  const __REG = { key: LS_KEY, def: DEF, module: 'assembleWrite', bounds: { maxAdd: [1, 2000] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { assembled: 0, dispersed: 0, requisitions: 0, capped: 0, refused: 0, lastReason: '' };

  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }
  function snap() { return (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {}; }

  function crowdAt(placeId) {
    const s = snap();
    const pl = (s.mobStampede && s.mobStampede.places) || null;
    const row = pl ? pl[placeId] : null;
    if (!row) return null;
    return Math.max(0, Number(row.crowdCount) || 0);
  }

  function capacityOf(placeId) {
    if (!WA.capacityRead || typeof WA.capacityRead.view !== 'function') return null;
    try {
      const r = WA.capacityRead.view(placeId);
      const cap = Number(r && r.cap);
      return isFinite(cap) ? cap : null;
    } catch (e) { return null; }
  }

  function owner() {
    return (WA.mobStampede && typeof WA.mobStampede.setCrowdDensity === 'function') ? WA.mobStampede : null;
  }

  function assemble(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const placeId = clean(s.placeId || s.place, 60);
    const add = Number(s.add);
    if (!placeId) { stat.refused++; stat.lastReason = 'missing-place'; return { ok: false, reason: 'missing-place' }; }
    if (!isFinite(add) || add <= 0) { stat.refused++; stat.lastReason = 'bad-amount'; return { ok: false, reason: 'bad-amount', need: 'add > 0' }; }
    const o = owner();
    if (!o) { stat.refused++; stat.lastReason = 'owner-absent'; return { ok: false, reason: 'owner-absent', file: 'engines/mob-stampede.js' }; }

    const before = crowdAt(placeId);
    const base = before === null ? 0 : before;
    const cap = capacityOf(placeId);
    let after = base + Math.min(add, cfg.maxAdd);
    let capped = false;
    if (cap !== null && cap > 0 && after > cap) { after = cap; capped = true; }
    let r = null;
    try { r = o.setCrowdDensity(placeId, after); }
    catch (e) { stat.refused++; stat.lastReason = 'owner-threw'; return { ok: false, reason: 'owner-threw', hint: (e && e.message) || 'unknown' }; }
    if (!r || r.ok === false) {
      stat.refused++; stat.lastReason = (r && (r.reason || r.refusal)) || 'owner-threw';
      return { ok: false, reason: (r && (r.reason || r.refusal)) || 'owner-threw' };
    }
    if (capped) stat.capped++;
    stat.assembled++;
    return {
      ok: true, reason: 'assembled', placeId: placeId, before: before, after: after,
      asked: add, cap: cap, capped: capped,
      hint: capped
        ? ('只来了 ' + after + ' 人 —— 这地方的服务位上限是 ' + cap + '，多的人挤不进来（不是没传到）')
        : ('「' + placeId + '」现在 ' + after + ' 人' + (before === null ? '（此前没有记录，按 0 起算）' : ''))
    };
  }

  function disperse(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const placeId = clean(s.placeId || s.place, 60);
    const to = Number(s.to);
    if (!placeId) { stat.refused++; stat.lastReason = 'missing-place'; return { ok: false, reason: 'missing-place' }; }
    if (!isFinite(to) || to < 0) { stat.refused++; stat.lastReason = 'missing-target'; return { ok: false, reason: 'missing-target', need: 'to >= 0（不猜「散一半」）' }; }
    const o = owner();
    if (!o) { stat.refused++; stat.lastReason = 'owner-absent'; return { ok: false, reason: 'owner-absent', file: 'engines/mob-stampede.js' }; }
    const before = crowdAt(placeId);
    let r = null;
    try { r = o.setCrowdDensity(placeId, Math.floor(to)); }
    catch (e) { stat.refused++; stat.lastReason = 'owner-threw'; return { ok: false, reason: 'owner-threw', hint: (e && e.message) || 'unknown' }; }
    if (!r || r.ok === false) {
      stat.refused++; stat.lastReason = (r && (r.reason || r.refusal)) || 'owner-threw';
      return { ok: false, reason: (r && (r.reason || r.refusal)) || 'owner-threw' };
    }
    let quelled = false;
    if (s.quell === true && typeof o.quellMob === 'function') {
      try { const q = o.quellMob(placeId, clean(s.method, 30) || 'order'); quelled = !!(q && q.ok !== false); }
      catch (e) { quelled = false; }
    }
    stat.dispersed++;
    return {
      ok: true, reason: 'dispersed', placeId: placeId, before: before, after: Math.floor(to), quelled: quelled,
      hint: ('「' + placeId + '」现在 ' + Math.floor(to) + ' 人' + (quelled ? '；已经压下去（quellMob）' : ''))
    };
  }

  function requisition(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const resourceId = clean(s.resourceId, 60);
    const amount = Number(s.amount);
    if (!resourceId) { stat.refused++; stat.lastReason = 'missing-resource'; return { ok: false, reason: 'missing-resource' }; }
    if (!isFinite(amount) || amount <= 0) { stat.refused++; stat.lastReason = 'bad-amount'; return { ok: false, reason: 'bad-amount', need: 'amount > 0' }; }
    if (!WA.envCapacity || typeof WA.envCapacity.withdraw !== 'function') {
      stat.refused++; stat.lastReason = 'owner-absent';
      return { ok: false, reason: 'owner-absent', file: 'engines/environmental-capacity.js' };
    }
    let r = null;
    try { r = WA.envCapacity.withdraw(resourceId, amount, s.opts || {}); }
    catch (e) { stat.refused++; stat.lastReason = 'owner-threw'; return { ok: false, reason: 'owner-threw', hint: (e && e.message) || 'unknown' }; }
    if (!r || r.ok === false) {
      const why = (r && (r.reason || r.refusal)) || 'owner-threw';
      stat.refused++; stat.lastReason = why;
      return { ok: false, reason: why, resourceId: resourceId, amount: amount };
    }
    stat.requisitions++;
    return { ok: true, reason: 'requisitioned', resourceId: resourceId, amount: amount, receipt: r,
      hint: ('征走了 ' + amount + ' 份「' + resourceId + '」—— 存量与压力由 environmental-capacity 记账') };
  }

  function view() {
    const cfg = settings();
    if (!cfg.enabled) return { ok: true, enabled: false, reason: 'disabled', text: '聚散/征用休眠（开关关着）' };
    const wired = { crowd: !!owner(), capacity: !!(WA.capacityRead && typeof WA.capacityRead.view === 'function'),
      resources: !!(WA.envCapacity && typeof WA.envCapacity.withdraw === 'function') };
    const miss = [];
    if (!wired.crowd) miss.push('engines/mob-stampede.js');
    if (!wired.resources) miss.push('engines/environmental-capacity.js');
    return {
      ok: true, enabled: true, wired: wired,
      text: miss.length
        ? ('写口没接上：' + miss.join(' / ') + ' 不在场 —— 这是接线缺口，不是没人可聚')
        : ('可聚众（上限 ' + cfg.maxAdd + '）/ 可疏散（给目标人数）/ 可征用（转发 envCapacity.withdraw）'
           + (wired.capacity ? '' : '；场地服务上限读不到，聚众不做截断'))
    };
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

  function reset() { stat.assembled = 0; stat.dispersed = 0; stat.requisitions = 0; stat.capped = 0; stat.refused = 0; stat.lastReason = ''; return { ok: true }; }

  WA.assembleWrite = {
    version: VERSION,
    assemble: assemble,
    disperse: disperse,
    requisition: requisition,
    view: view,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/assemble-write.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/assemble-write 已加载（' + VERSION + '）');
})();