/**
 * WorldAxis engines/trust-repair.js (2.620.0) — V33 EX2 信任修复轴
 *
 * 缺口：human-realism.settleGrudge 只写三个布尔值（compensationAccepted / truceAgreed /
 *   heartForgiven）。停火之后两个人再怎么守约、再怎么失约，信任都没有写入，也没有读回。
 *   于是「停火」被读成了「和好」，「又失约一次」什么也不改变。
 *
 * 机制：after 链每轮一次 tick()（order 32，晚于 scheduleLoop.tick 31 —— 读的是本轮刚结的约）：
 *   ① 立账：一笔恩怨进入「收下赔偿」或「停火」而未释怀时，立一条修复账。
 *      立账那一刻双方之间已经结过的约记为基线，不算数（旧账不能拿来刷信任）。
 *   ② 守约：双方之间此后每结一条「到场」的约，守约 +1；满 REQUIRED（3）次 ⇒ 已恢复。
 *      「迟到」不加也不减。
 *   ③ 回落：此后有一条「失约」，或两人之间又记下一笔新恩怨 ⇒ 又破了，守约清零；
 *      再守约可重新进入修复。
 *   每条依据（第几轮、在哪、什么结果）写进 trustRepair.items[恩怨 id].evidence，人物页读回。
 *
 * 边界：
 *   · 只读 humanRealism 与 appointment，不改它们的字段；信任的写入只有本容器一处。
 *   · 彻底释怀（heartForgiven）的恩怨不立账：那已经不是「修复中」。
 *   · 约定只按双方姓名配对（无序），不认第三人的约。
 *   · 容器 trustRepair.items 上界 200（__BOUNDED_CAPS / evict.SITES 同数），每条 evidence 上界 6、
 *     已计入的约定 id 上界 32（超出时最旧先出，计数不回退）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.620.0';
  const LS_KEY = 'worldaxis_trust_repair_settings_v1';
  const DEF = { enabled: true };
  const __REG = { key: LS_KEY, def: DEF, module: 'trustRepair' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const CAP = 200;
  const EVIDENCE_CAP = 6;
  const SEEN_CAP = 32;
  const REQUIRED = 3;
  const STATUS_TEXT = { repairing: '在修复中', restored: '已恢复', broken: '又破了' };
  const stat = { ticks: 0, opened: 0, kept: 0, restored: 0, broken: 0, lastReason: '' };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function round() { try { return WA.evolution && WA.evolution.roundOf ? WA.evolution.roundOf() : 0; } catch (e) { return 0; } }
  function state() { try { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; } catch (e) { return {}; } }
  function grudges() {
    try { return WA.humanRealism && typeof WA.humanRealism.listGrudges === 'function' ? (WA.humanRealism.listGrudges() || []) : []; }
    catch (e) { return []; }
  }
  function pair(a, b) { return [String(a), String(b)].sort().join('\u0001'); }
  /** 双方之间已结的约（无序配对），按结算轮次、id 排序，可复算。 */
  function settledBetween(d, a, b) {
    const key = pair(a, b), out = [];
    const m = d.actors && typeof d.actors === 'object' ? d.actors : {};
    Object.keys(m).forEach(function (k) {
      (Array.isArray(m[k] && m[k].appointments) ? m[k].appointments : []).forEach(function (x) {
        if (x && x.id && x.result && x.result !== '未到' && pair(x.who, x.withWhom) === key) out.push(x);
      });
    });
    out.sort(function (p, q) { return ((Number(p.atRound) || 0) - (Number(q.atRound) || 0)) || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0); });
    return out;
  }
  function repairable(g) { return !!(g && g.id && !g.heartForgiven && (g.truceAgreed || g.compensationAccepted)); }
  function others(all, g) {
    const key = pair(g.who, g.target);
    return all.filter(function (o) { return o && o.id && o.id !== g.id && pair(o.who, o.target) === key; }).map(function (o) { return o.id; });
  }

  function trim(items) {
    const ks = Object.keys(items);
    if (ks.length <= CAP) return 0;
    ks.sort(function (a, b) { return (Number(items[a].at) || 0) - (Number(items[b].at) || 0) || (a < b ? -1 : a > b ? 1 : 0); });
    const result = WA.evict.object(items, 'trustRepair.items', ks);
    if (!result.ok) throw new Error(result.reason);
    return result.dropped;
  }
  function note(it, r, kind, text) {
    it.evidence.push({ round: r, kind: kind, text: text });
    if (it.evidence.length > EVIDENCE_CAP) it.evidence.splice(0, it.evidence.length - EVIDENCE_CAP);
    it.at = r;
  }
  function push(arr, id) {
    arr.push(id);
    if (arr.length > SEEN_CAP) arr.splice(0, arr.length - SEEN_CAP);
  }
  function has(arr, id) { return Array.isArray(arr) && arr.indexOf(id) >= 0; }

  /** 本轮有没有要记的：没有就不开事务（避免每轮空写一次存档）。 */
  function pending(snap, all) {
    const known = ((snap.trustRepair || {}).items) || {};
    return all.some(function (g) {
      if (!repairable(g)) return false;
      const it = known[g.id];
      if (!it) return true;
      if (settledBetween(snap, g.who, g.target).some(function (x) { return !has(it.base, x.id) && !has(it.seen, x.id); })) return true;
      return others(all, g).some(function (oid) { return !has(it.prior, oid) && !has(it.after, oid); });
    });
  }

  /** 每轮一次：立账 → 逐条读新结的约 → 读新恩怨。全部在一次事务里写完。 */
  function tick() {
    const cfg = settings();
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: true, reason: 'disabled', changed: 0 }; }
    if (!WA.humanRealism || typeof WA.humanRealism.listGrudges !== 'function') { stat.lastReason = 'human-realism-absent'; return { ok: false, reason: 'human-realism-absent' }; }
    if (!WA.store || typeof WA.store.transact !== 'function') { stat.lastReason = 'store-absent'; return { ok: false, reason: 'store-absent' }; }
    stat.ticks++;
    const r = round();
    const all = grudges();
    if (!pending(state(), all)) { stat.lastReason = 'nothing-to-do'; return { ok: true, reason: 'nothing-to-do', changed: 0, round: r }; }
    let changed = 0;
    const local = { opened: 0, kept: 0, restored: 0, broken: 0 };
    const tx = WA.store.transact(function (d) {
      d.trustRepair = d.trustRepair && typeof d.trustRepair === 'object' ? d.trustRepair : { items: {}, _stats: { calls: 0 } };
      d.trustRepair.items = d.trustRepair.items && typeof d.trustRepair.items === 'object' ? d.trustRepair.items : {};
      d.trustRepair._stats = d.trustRepair._stats || { calls: 0 };
      const items = d.trustRepair.items;
      all.forEach(function (g) {
        if (!repairable(g)) return;
        const rows = settledBetween(d, g.who, g.target);
        const rivals = others(all, g);
        let it = items[g.id];
        if (!it) {
          it = items[g.id] = { id: g.id, who: g.who, target: g.target, status: 'repairing', kept: 0, since: r, at: r,
            base: rows.map(function (x) { return x.id; }).slice(-SEEN_CAP), prior: rivals.slice(-SEEN_CAP), after: [], seen: [], evidence: [] };
          note(it, r, 'opened', g.truceAgreed ? '停火了，但信任要靠之后守约挣回来' : '收下了赔偿，但信任要靠之后守约挣回来');
          local.opened++; changed++;
          return;   // 立账这一轮只立账：基线之后的事从下一轮算起
        }
        ['base', 'prior', 'after', 'seen', 'evidence'].forEach(function (k) { if (!Array.isArray(it[k])) it[k] = []; });
        rows.forEach(function (x) {
          if (has(it.base, x.id) || has(it.seen, x.id)) return;
          push(it.seen, x.id); changed++;
          const at = '第 ' + x.atRound + ' 轮' + (x.place ? '在' + x.place : '');
          if (x.result === '到场') {
            if (it.status === 'restored') { note(it, r, 'kept', at + '又守了一次约'); return; }
            it.kept++; local.kept++;
            if (it.kept >= REQUIRED) {
              it.status = 'restored'; local.restored++;
              note(it, r, 'restored', at + '守约，累计 ' + it.kept + ' 次，信任回来了');
            } else {
              it.status = 'repairing';
              note(it, r, 'kept', at + '守约（' + it.kept + '/' + REQUIRED + '）');
            }
          } else if (x.result === '失约') {
            it.status = 'broken'; it.kept = 0; local.broken++;
            note(it, r, 'broken', at + '失约，信任又破了');
          } else {
            note(it, r, 'late', at + x.result + '，不算守约也不算失约');
          }
        });
        rivals.forEach(function (oid) {
          if (has(it.prior, oid) || has(it.after, oid)) return;
          push(it.after, oid);
          it.status = 'broken'; it.kept = 0; local.broken++; changed++;
          note(it, r, 'broken', '两人之间又结下了新的恩怨，信任又破了');
        });
      });
      d.trustRepair._stats.calls = (d.trustRepair._stats.calls || 0) + 1;
      trim(items);
      return true;
    }, 'trustRepair:tick');
    if (!tx || tx.ok !== true) { stat.lastReason = 'write-failed'; return { ok: false, reason: 'write-failed' }; }
    stat.opened += local.opened; stat.kept += local.kept; stat.restored += local.restored; stat.broken += local.broken;
    stat.lastReason = changed ? 'advanced' : 'nothing-to-do';
    return { ok: true, reason: stat.lastReason, changed: changed, round: r };
  }

  /** 读口：某人涉及的修复账（快照，改了不污染存档）。who 为空 ⇒ 全部。 */
  function view(who) {
    const items = ((state().trustRepair || {}).items) || {};
    const w = who == null ? '' : String(who);
    const rows = Object.keys(items).map(function (k) { return items[k]; })
      .filter(function (it) { return it && (!w || it.who === w || it.target === w); })
      .sort(function (a, b) { return ((Number(b.at) || 0) - (Number(a.at) || 0)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); })
      .map(function (it) {
        return { id: it.id, who: it.who, target: it.target, status: it.status, statusText: STATUS_TEXT[it.status] || it.status,
          kept: it.kept, required: REQUIRED, since: it.since,
          evidence: (it.evidence || []).map(function (e) { return Object.assign({}, e); }) };
      });
    return { ok: true, rows: rows };
  }

  if (WA.workflow && typeof WA.workflow.register === 'function') {
    // order 32：晚于 scheduleLoop.tick（31）—— 读的是本轮刚结的约。
    WA.workflow.register({ id: 'trustRepair.tick', chain: 'after', order: 32, critical: false, label: '信任修复·守约记账',
      async run() { tick(); } });
  }

  WA.trustRepair = {
    // setSettings 不导出：设置页由 __settingsRegs 现场生成，写口走 settingsBus。
    getSettings: settings,
    tick: tick, view: view,
    stat: function () { return Object.assign({ ok: true, ns: 'trustRepair', cap: CAP, required: REQUIRED }, stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/trust-repair.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/trust-repair 已加载（' + VERSION + '）');
})();
