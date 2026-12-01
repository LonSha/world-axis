/**
 * WorldAxis engines/whereabouts.js (2.620.0) — V33 EX3 地图三账合一（纯读）
 *
 * 缺口：人在哪、去哪、几时到，分在三本账里：
 *   world.where（所在地 / 在途）、dayRoute.build（接下来要做什么）、calendar（世界时）。
 *   此刻页、人物页、日程卡各读各的，地图页一本都不读 —— 地图上看不到人。
 *   三处各写一份「在路上（…）」的措辞，迟早对不上。
 *
 * 机制：本模块是「人在哪」的唯一读口与唯一措辞。
 *   · of(name)   ⇒ 一个人：位置、在途起止与剩余分钟、到站时间、下一站、每项的来源。
 *   · board()    ⇒ 按地点分组：在此处的人、正在来此处的人；位置不明的人单列。
 *   · text(pos)  ⇒ world.where 回执的唯一中文措辞（schedule-loop 的今日行程、人物页、地图页共用）。
 *
 * 边界：
 *   · 只读：不写存档、不推进行程、不调 arrive（读口不能有副作用）。
 *   · 位置不明就说不明（no-journey / halted），不按排班或出生地猜。
 *   · 到站时间只在世界钟有 ISO 时刻时才算；没有就只报「还剩 n 分钟」，不编时刻。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.620.0';
  const ROUTE_CAP = 8;   // dayRoute.build 一次最多展开 8 人（它自己的上界）
  const stat = { reads: 0, boards: 0, lastReason: '' };

  function safe(fn, fb) { try { const v = fn(); return v === undefined ? fb : v; } catch (e) { return fb; } }
  function state() { return safe(function () { return WA.store.get() || {}; }, {}); }

  /** world.where 回执 → 中文。整个仓库只此一份措辞。 */
  function text(pos) {
    if (!pos || !pos.ok) return '位置读不到';
    if (pos.inTransit) return '在路上（' + pos.from + ' → ' + pos.to + '，还剩 ' + pos.left + ' 分钟）';
    if (pos.place) return '在' + pos.place;
    if (pos.reason === 'halted') return '行程中止，位置不明';
    return '位置没有登记';
  }
  function where(name) {
    return safe(function () { return WA.world && typeof WA.world.where === 'function' ? (WA.world.where(name) || { ok: false }) : { ok: false, reason: 'world-absent' }; },
      { ok: false, reason: 'world-failed' });
  }
  /** 到站时间：世界钟 ISO 时刻 + 剩余分钟。只做墙钟加法，不经设备时区。 */
  function eta(left, clock) {
    const iso = String((clock || {}).iso || '');
    const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d)/.exec(iso);
    if (!m || !Number.isFinite(left) || left < 0) return null;
    const ms = Date.parse(m[1] + 'Z');
    if (!Number.isFinite(ms)) return null;
    const at = new Date(ms + left * 60000);
    if (!Number.isFinite(at.getTime())) return null;
    return at.toISOString().slice(0, 16).replace('T', ' ');
  }
  /** 登记过的人：人物表 ∪ 走过行程的人（去重、保序，可复算）。 */
  function names(d) {
    const out = new Set();
    const add = function (n) { const s = String(n == null ? '' : n).trim(); if (s) out.add(s); };
    const ps = d.people && typeof d.people === 'object' ? d.people : {};
    Object.keys(ps).forEach(function (k) { add(ps[k] && ps[k].name || k); });
    ((d.world && Array.isArray(d.world.journeys)) ? d.world.journeys : []).forEach(function (j) { if (j) add(j.person); });
    return Array.from(out);
  }
  function placeNames(d) {
    return ((d.world && Array.isArray(d.world.places)) ? d.world.places : []).map(function (p) { return p && p.name; }).filter(Boolean);
  }
  /** 下一站：dayRoute 的「接下来」一段（只取 known）。一次批量取，不逐人 build。 */
  function nextMap(list) {
    const out = Object.create(null);
    if (!list.length || !WA.dayRoute || typeof WA.dayRoute.build !== 'function') return out;
    const r = safe(function () { return WA.dayRoute.build({ who: list.slice(0, ROUTE_CAP), maxPeople: ROUTE_CAP }); }, null);
    ((r && Array.isArray(r.rows)) ? r.rows : []).forEach(function (row) {
      const seg = row && row.segs && row.segs.next;
      if (seg && seg.state === 'known' && seg.text) out[row.who] = seg.text;
    });
    return out;
  }
  function row(name, nexts, clock, covered) {
    const pos = where(name);
    const r = { name: name, text: text(pos), place: pos.ok && !pos.inTransit ? (pos.place || null) : null,
      inTransit: !!(pos.ok && pos.inTransit), from: pos.inTransit ? pos.from : null, to: pos.inTransit ? pos.to : null,
      left: pos.inTransit ? pos.left : null, eta: null, nextState: nexts[name] ? 'known' : covered ? 'unknown' : 'outside-limit', next: nexts[name] || null, sources: ['world.where'] };
    if (r.inTransit) { r.eta = eta(r.left, clock); if (r.eta) r.sources.push('calendar'); }
    if (r.next) r.sources.push('dayRoute');
    return r;
  }

  /** 一个人在哪。 */
  function of(name) {
    stat.reads++;
    const n = String(name == null ? '' : name).trim();
    if (!n) { stat.lastReason = 'missing-name'; return { ok: false, reason: 'missing-name' }; }
    stat.lastReason = 'read';
    return Object.assign({ ok: true }, row(n, nextMap([n]), state().clock, true));
  }
  /** 按地点分组。地点顺序取世界登记顺序；没登记的地点（行程里出现的）排在后面。 */
  function board() {
    stat.boards++;
    const d = state();
    const list = names(d);
    const nexts = nextMap(list);
    const rows = list.map(function (n, i) { return row(n, nexts, d.clock, i < ROUTE_CAP); });
    // Map 保留登记顺序；行程中才出现的地点首次遇到时追加。
    const groups = new Map();
    function group(place) {
      if (!groups.has(place)) groups.set(place, { place: place, here: [], coming: [] });
      return groups.get(place);
    }
    placeNames(d).forEach(group);
    const arrivals = [], unknown = [];
    rows.forEach(function (r) {
      if (r.place) group(r.place).here.push(r);
      else if (r.inTransit && r.to) {
        group(r.to).coming.push(r);
        if (Number.isFinite(r.left) && r.left >= 0) arrivals.push(r);
      } else unknown.push(r);
    });
    const places = Array.from(groups.values()).filter(g => g.here.length || g.coming.length);
    arrivals.sort((a, b) => a.left - b.left);
    stat.lastReason = rows.length ? 'built' : 'no-people';
    return { ok: true, places: places, unknown: unknown, arrivals: arrivals, total: rows.length };
  }

  WA.whereabouts = {
    of: of, board: board, text: text,
    stat: function () { return Object.assign({ ok: true, ns: 'whereabouts' }, stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/whereabouts.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/whereabouts 已加载（' + VERSION + '）');
})();