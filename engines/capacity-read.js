/**
 * WorldAxis engines/capacity-read.js (v2.651.0) — EXV38-08 场所承载（V38-B3）
 *
 * ── 它治什么（缺口）───────────────────────────────────────────────
 *   K1「读不到」：`environmental-capacity` 有 `regionStatus(regionId)`（各资源的
 *   存量 / 压力 / 占比）、`service-network` 有 `servicesAt(placeId)` 与
 *   `checkServiceImpact(placeId, serviceType)`、`environment-interference` 会打断日常 ——
 *   三台各算一段，**没有一台回答玩家那句：「这地方现在装得下什么、缺什么」**。
 *   现场证据：`ui/` 对 `envCapacity` / `servicesAt` 的产品读点为 0。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `capacityRead.view(placeId)` 是**只读合读口**：一处场所 → 
 *   `{ services: {total, active, degraded}, resources: [...], shortOf: [], strain, text }`。
 *   `cap` / `used` 的语义**在本文件里写死并说明**：`cap` = 该处登记的服务位总数，
 *   `used` = 其中还在运转的位数（这不是「装多少人」，玩家别把它当人数上限）。
 *   零 transact、零落键。
 *
 * ── 边界（写进头注，比断言更重要）────────────────────────────────
 *   ① **不判可用性**：某个服务到底「可用 / 降级 / 断」由 `service-network` 的
 *      `checkServiceImpact` 判；本模块只数位、只点名，不自己算效率或工期。
 *   ② **两种缺席分开**：owner 未装载（点名文件）与 owner 在场但此地零登记
 *      （「这地方什么都还没立」）是两句话。
 *   ③ **短什么要说到底**：`shortOf[]` 里每一项都带原因（`degraded` / `dismantled`），
 *      不写一句「服务不足」了事。
 *   ④ **压力只念 owner 的档**：`strain` 直接取 `regionStatus` 给出的 `strain`，
 *      本模块不重算阈值（那是第二本账）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_capacity_read_settings_v1';
  const DEF = { enabled: true };
  const __REG = { key: LS_KEY, def: DEF, module: 'capacityRead' };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { views: 0, places: 0, refused: 0, lastReason: '' };

  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }

  function servicesOf(placeId) {
    if (!WA.serviceNetwork || typeof WA.serviceNetwork.servicesAt !== 'function') return null;
    try {
      const r = WA.serviceNetwork.servicesAt(placeId);
      if (!r || r.ok === false) return null;
      return Array.isArray(r.facilities) ? r.facilities : [];
    } catch (e) { return null; }
  }

  function resourcesOf(regionId) {
    if (!WA.envCapacity || typeof WA.envCapacity.regionStatus !== 'function') return null;
    try {
      const r = WA.envCapacity.regionStatus(regionId);
      if (!r || r.ok === false) return null;
      return Array.isArray(r.resources) ? r.resources : [];
    } catch (e) { return null; }
  }

  function view(placeId) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: true, enabled: false, reason: 'disabled', text: '场所承载休眠（开关关着）' }; }
    const pid = clean(placeId, 60);
    if (!pid) { stat.refused++; stat.lastReason = 'missing-place'; return { ok: false, reason: 'missing-place' }; }
    stat.views++;

    const absent = [];
    const facs = servicesOf(pid);
    const res = resourcesOf(pid);
    if (facs === null) absent.push('service-network');
    if (res === null) absent.push('environmental-capacity');

    if (facs === null && res === null) {
      return { ok: true, enabled: true, placeId: pid, cap: null, used: null, shortOf: [], absentOwners: absent,
        text: '「' + pid + '」的承载读不到：service-network 与 environmental-capacity 都不在场 —— 接线缺口，不是这地方空的' };
    }

    const list = facs || [];
    const active = list.filter(function (f) { return f && f.status === 'operational'; }).length;
    const degraded = list.filter(function (f) { return f && f.status === 'degraded'; }).length;
    // 短什么：降级 / 停摆的每一个都点名（服务类型 + 原因），并去重。
    const shortOf = [];
    list.forEach(function (f) {
      if (!f) return;
      if (f.status === 'operational') return;
      const name = clean(f.serviceType, 30) || clean(f.id, 30) || '（没标服务的设施）';
      const item = name + '（' + clean(f.status, 20) + '）';
      if (shortOf.indexOf(item) < 0) shortOf.push(item);
    });

    // 资源侧：只念 owner 给的 strain，另把「占比 < 0.30」的挑出来当「紧」的读数（边界写在文案里）。
    const tight = [];
    const levels = [];
    (res || []).forEach(function (r) {
      if (!r) return;
      if (r.strain && levels.indexOf(r.strain) < 0) levels.push(r.strain);
      const ratio = Number(r.ratio);
      if (isFinite(ratio) && ratio < 0.30) tight.push(clean(r.resourceType || r.resourceId, 30) + '（余 ' + ratio.toFixed(2) + '）');
    });

    const cap = list.length;
    const used = active;
    const bits = [];
    if (facs !== null) bits.push('服务位 ' + cap + ' 个，在运转 ' + used + ' 个' + (degraded ? '（降级 ' + degraded + '）' : ''));
    if (res !== null) bits.push('资源 ' + (res || []).length + ' 项' + (levels.length ? '（压力档 ' + levels.join(' / ') + '）' : ''));
    if (shortOf.length) bits.push('缺：' + shortOf.join('、'));
    if (tight.length) bits.push('余量见底：' + tight.join('、'));
    stat.places++;
    return {
      ok: true, enabled: true, placeId: pid,
      cap: facs !== null ? cap : null, used: facs !== null ? used : null,
      services: { total: cap, active: used, degraded: degraded },
      resources: res || [], levels: levels, tight: tight,
      shortOf: shortOf, absentOwners: absent,
      note: 'cap / used 是**服务位**，不是人数上限（人数在 crowd-flow 里）',
      text: bits.length ? ('「' + pid + '」：' + bits.join('；')) : ('「' + pid + '」什么都还没立 —— 服务与资源两侧都是空的')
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

  function reset() { stat.views = 0; stat.places = 0; stat.refused = 0; stat.lastReason = ''; return { ok: true }; }

  WA.capacityRead = {
    version: VERSION,
    view: view,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/capacity-read.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/capacity-read 已加载（' + VERSION + '）');
})();