/**
 * WorldAxis engines/witness-pool.js (v2.653.0) — EXV39-09 目击者池
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   E2 已有两台：07 数人头、08 传情绪。第三件缺的是**谁看见了**。
 *   开工前实测：`witnessPool` 全仓 **0 命中**。
 *
 *   既有 `knowledge-map`（V38）管的是「某人知道什么」（认知地图），
 *   `misbelief` 管「他信了个假的」。**都不回答：这件事当时有几个人在场。**
 *
 *   而这是世界最要紧的一个数：
 *     · 巷子里发生的事，只有一个醉汉看见 —— 于是它可以变成任何样子；
 *     · 菜市口杀头，三千人看见 —— 于是它只能是那个样子。
 *   没有「在场人数」，07 的计数与 08 的传染都缺一个**归属**：
 *   情绪在传，但传给了谁？谣言在走，但谁作证？
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `witnessPool.open({ scene, expected })`   —— 一个场景开场，登记预期人数
 *   `witnessPool.attend({ scene, tag, count })` —— 某一群无名者到场（从 07 的人群类借名）
 *   `witnessPool.leave({ scene, tag, count, reason })` —— 离场（**必须给理由**）
 *   `witnessPool.close({ scene })`            —— 收场，返回**最终在场人数**
 *   `witnessPool.read({ scene })`             —— 此刻在场多少人、由哪些群组成
 *
 *   在场人数是**这件事的可信度上限**：一个人看见的叫「据说」，三千人看见的叫「都看见了」。
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时全部写口回 `disabled`。
 *   ② **零模型调用**：整数加减 + 封闭表，逐字节可复现。
 *   ③ **不发明在场者**：本台只记「多少无名者」，**不产出姓名**、不替 07 建档。
 *   ④ **不许为负**：任何场景的在场人数恒 ≥ 0；减到 0 以下夹回 0 并如实报 `clamped`。
 *   ⑤ **离场必须给理由**（`left` / `fled` / `driven` / `died` / `other`），
 *      缺则拒收 `missing-reason` —— 「人少了」必须查得出为什么。
 *   ⑥ **收场后不许再加人**：`closed` 的场景 `attend()` 回 `scene-closed`。
 *      没有这条，「三千人看见」可以在事后被补成「三万人看见」。
 *   ⑦ **收场只能一次**：重复 `close()` 回 `already-closed` 并原样带回上次的结论。
 *   ⑧ **空态分五种**：模块关着 / 场景没开 / 场景已收 / 群未到场 / 理由缺失。
 *   ⑨ **只写一个 store 键**（`witnessPool`），不碰 `anonymousMass` / `knowledgeMap`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `anonymous-mass`（07）—— 城里一共多少人（分母）。
 *   · `crowd-contagion`（08）—— 情绪传得多快（比例）。
 *   · `knowledge-map`     —— 某人知道什么。
 *   · 本台                —— **这件事当时有几个人在场**（事件的可信度上限）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_witness_pool_settings_v1';
  const STORE_KEY = 'witnessPool';

  /** 离场理由（封闭表）。 */
  const LEAVE_REASONS = ['left', 'fled', 'driven', 'died', 'other'];
  /** 可信度档：人数越多，这事的说法越难被改写（阈值是**世界常识**，不是参数）。 */
  const CRED_TIERS = [
    { at: 1000, word: '都看见了', weight: 1.0 },
    { at: 100, word: '许多人都看见了', weight: 0.85 },
    { at: 10, word: '好些人看见了', weight: 0.65 },
    { at: 2, word: '有人看见了', weight: 0.4 },
    { at: 1, word: '只有一个人看见', weight: 0.15 },
    { at: 0, word: '无人看见', weight: 0 }
  ];

  const DEF = { enabled: false, maxScenes: 48, maxGroups: 16 };
  const __REG = { key: LS_KEY, def: DEF, module: 'witnessPool',
    bounds: { maxScenes: [4, 256], maxGroups: [2, 64] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { opens: 0, attends: 0, leaves: 0, closes: 0, refused: 0, clamped: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('witness-pool'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }
  /** 非整数一律拒收（同 EXV39-07 的教训：Math.trunc 会静默吞掉「半个目击者」）。 */
  function intOf(v) {
    const n = Number(v);
    if (!isFinite(n)) return null;
    if (Math.floor(n) !== n) return null;
    return n;
  }

  function readAll() {
    try {
      const s = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {};
      const rows = s[STORE_KEY];
      if (Array.isArray(rows)) return { ok: true, rows: rows };
      if (rows == null) return { ok: true, rows: [] };
      return { ok: false, rows: [], reason: 'shape-bad' };
    } catch (e) { return { ok: false, rows: [], reason: 'store-threw' }; }
  }
  function writeAll(rows) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') return { ok: false, reason: 'store-absent' };
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'witness:pool');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, scene) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].scene === scene) return rows[i];
    return null;
  }
  function sumOf(row) {
    let n = 0;
    const g = (row && row.groups) || {};
    Object.keys(g).forEach(function (k) { if (isFinite(g[k])) n += g[k]; });
    return n;
  }
  /** 按在场人数给出可信度档（边界：0 人 ⇒ 无人看见，权重 0）。 */
  function credibilityOf(count) {
    const c = Math.max(0, Number(count) || 0);
    for (let i = 0; i < CRED_TIERS.length; i++) {
      if (c >= CRED_TIERS[i].at) return { tier: i, word: CRED_TIERS[i].word, weight: CRED_TIERS[i].weight, count: c };
    }
    return { tier: CRED_TIERS.length - 1, word: '无人看见', weight: 0, count: c };
  }

  /** 一个场景开场。 */
  function open(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const scene = clean(s.scene, 48);
    if (!scene) { stat.refused++; stat.lastReason = 'missing-scene'; return { ok: false, reason: 'missing-scene' }; }
    const cap = Math.max(4, Number(cfg.maxScenes) || DEF.maxScenes);
    const cur = rowsNow();
    const stored = cur.ok ? findRow(cur.rows, scene) : null;
    if (stored && stored.closed) {
      stat.refused++; stat.lastReason = 'scene-closed';
      return { ok: false, reason: 'scene-closed', note: '这场已经收过场了 —— 收场后不许重开（否则「三千人看见」能被事后改成「三万人看见」）' };
    }
    if (!stored && cur.ok && cur.rows.length >= cap) {
      stat.refused++; stat.lastReason = 'too-many-scenes';
      return { ok: false, reason: 'too-many-scenes', cap: cap, got: cur.rows.length };
    }
    const expected = intOf(s.expected);
    const out = { ok: true, scene: scene, expected: expected === null ? null : expected,
      present: stored ? sumOf(stored) : 0, groups: stored ? Object.keys(stored.groups || {}) : [], closed: false };
    if (cur.ok) {
      const kept = cur.rows.filter(function (r) { return !r || r.scene !== scene; });
      kept.push({ scene: scene, expected: out.expected, groups: (stored && stored.groups) || {},
        closed: false, openedAt: now(), at: now() });
      const w = writeAll(kept);
      if (!w.ok) out.persist = w.reason;
    } else { out.persist = cur.reason || 'read-bad'; }
    stat.opens++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 某一群无名者到场。 */
  function attend(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const scene = clean(s.scene, 48);
    if (!scene) { stat.refused++; stat.lastReason = 'missing-scene'; return { ok: false, reason: 'missing-scene' }; }
    const tag = clean(s.tag, 40);
    if (!tag) { stat.refused++; stat.lastReason = 'missing-tag'; return { ok: false, reason: 'missing-tag' }; }
    const cnt = intOf(s.count);
    if (cnt === null || cnt <= 0) {
      stat.refused++; stat.lastReason = 'bad-count';
      return { ok: false, reason: 'bad-count', note: '到场人数必须是正整数' };
    }
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, scene);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    // ⑥ 收场后不许再加人
    if (stored.closed) { stat.refused++; stat.lastReason = 'scene-closed'; return { ok: false, reason: 'scene-closed' }; }
    const capG = Math.max(2, Number(cfg.maxGroups) || DEF.maxGroups);
    const groups = Object.assign({}, stored.groups || {});
    if (groups[tag] === undefined && Object.keys(groups).length >= capG) {
      stat.refused++; stat.lastReason = 'too-many-groups';
      return { ok: false, reason: 'too-many-groups', cap: capG, got: Object.keys(groups).length };
    }
    const before = isFinite(groups[tag]) ? groups[tag] : 0;
    groups[tag] = before + cnt;
    const kept = cur.rows.filter(function (r) { return !r || r.scene !== scene; });
    kept.push(Object.assign({}, stored, { groups: groups, at: now() }));
    const w = writeAll(kept);
    const out = { ok: true, scene: scene, tag: tag, added: cnt, before: before, count: groups[tag],
      present: sumOf({ groups: groups }), credibility: credibilityOf(sumOf({ groups: groups })) };
    if (!w.ok) out.persist = w.reason;
    stat.attends++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 某一群离场（**必须给理由**）。 */
  function leave(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const scene = clean(s.scene, 48);
    if (!scene) { stat.refused++; stat.lastReason = 'missing-scene'; return { ok: false, reason: 'missing-scene' }; }
    const tag = clean(s.tag, 40);
    if (!tag) { stat.refused++; stat.lastReason = 'missing-tag'; return { ok: false, reason: 'missing-tag' }; }
    const cnt = intOf(s.count);
    if (cnt === null || cnt <= 0) {
      stat.refused++; stat.lastReason = 'bad-count';
      return { ok: false, reason: 'bad-count', note: '离场人数必须是正整数' };
    }
    const reason = clean(s.reason, 24);
    if (!reason) {
      stat.refused++; stat.lastReason = 'missing-reason';
      return { ok: false, reason: 'missing-reason', allowed: LEAVE_REASONS.slice(),
        note: '人少了必须给理由（' + LEAVE_REASONS.join(' / ') + '）' };
    }
    if (LEAVE_REASONS.indexOf(reason) < 0) {
      stat.refused++; stat.lastReason = 'bad-reason';
      return { ok: false, reason: 'bad-reason', allowed: LEAVE_REASONS.slice() };
    }
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, scene);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    if (stored.closed) { stat.refused++; stat.lastReason = 'scene-closed'; return { ok: false, reason: 'scene-closed' }; }
    const groups = Object.assign({}, stored.groups || {});
    if (groups[tag] === undefined) { stat.refused++; stat.lastReason = 'group-absent'; return { ok: false, reason: 'group-absent', tag: tag }; }
    const before = groups[tag];
    let after = before - cnt;
    let clamped = false;
    if (after < 0) { after = 0; clamped = true; stat.clamped++; }
    if (after === 0) delete groups[tag]; else groups[tag] = after;
    const kept = cur.rows.filter(function (r) { return !r || r.scene !== scene; });
    kept.push(Object.assign({}, stored, { groups: groups, at: now() }));
    const w = writeAll(kept);
    const total = sumOf({ groups: groups });
    const out = { ok: true, scene: scene, tag: tag, asked: cnt, left: Math.min(before, cnt),
      short: cnt - Math.min(before, cnt), reason: reason, before: before,
      present: total, credibility: credibilityOf(total), clamped: clamped };
    if (clamped) out.note = '这群只有 ' + before + ' 人，实际离场 ' + Math.min(before, cnt) + ' 人';
    if (!w.ok) out.persist = w.reason;
    stat.leaves++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 收场：定下最终在场人数（此后不许再改）。 */
  function close(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const scene = clean(s.scene, 48);
    if (!scene) { stat.refused++; stat.lastReason = 'missing-scene'; return { ok: false, reason: 'missing-scene' }; }
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, scene);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    const total = sumOf(stored);
    const cred = credibilityOf(total);
    // ⑦ 只能收一次
    if (stored.closed) {
      stat.refused++; stat.lastReason = 'already-closed';
      return { ok: false, reason: 'already-closed', scene: scene, present: total, credibility: cred,
        note: '已经收过场了 —— 结论不可改写' };
    }
    const kept = cur.rows.filter(function (r) { return !r || r.scene !== scene; });
    kept.push(Object.assign({}, stored, { closed: true, finalCount: total, closedAt: now(), at: now() }));
    const w = writeAll(kept);
    const out = { ok: true, scene: scene, present: total, credibility: cred, closed: true,
      expected: isFinite(stored.expected) ? stored.expected : null };
    if (isFinite(stored.expected) && stored.expected > 0) {
      out.expectedGap = total - stored.expected;
      out.note = total === stored.expected ? '与预期一致（' + total + ' 人）'
        : '与预期差 ' + Math.abs(out.expectedGap) + ' 人（预期 ' + stored.expected + '，实到 ' + total + '）';
    }
    if (!w.ok) out.persist = w.reason;
    stat.closes++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 只读：此刻在场多少、由哪些群组成、可信度第几档。 */
  function read(spec) {
    const cfg = settings();
    const s = (spec && typeof spec === 'object') ? spec : { scene: spec };
    const scene = clean(s.scene, 48);
    if (!scene) return { ok: false, reason: 'missing-scene' };
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, scene);
    if (!stored) return { ok: false, reason: 'not-tracked' };
    const total = stored.closed && isFinite(stored.finalCount) ? stored.finalCount : sumOf(stored);
    return { ok: true, scene: scene, present: total, groups: Object.assign({}, stored.groups || {}),
      closed: !!stored.closed, credibility: credibilityOf(total),
      expected: isFinite(stored.expected) ? stored.expected : null };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let openN = 0, closedN = 0, biggest = null;
    rows.forEach(function (r) {
      if (!r) return;
      if (r.closed) closedN++; else openN++;
      const t = r.closed && isFinite(r.finalCount) ? r.finalCount : sumOf(r);
      if (!biggest || t > biggest.present) biggest = { scene: r.scene, present: t };
    });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 witnessPool 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      scenes: rows.length,
      open: openN,
      closed: closedN,
      biggest: biggest,
      leaveReasons: LEAVE_REASONS.slice(),
      tiers: CRED_TIERS.map(function (t) { return { at: t.at, word: t.word, weight: t.weight }; }),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.witnessPool = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    LEAVE_REASONS: LEAVE_REASONS.slice(),
    open: open,
    attend: attend,
    leave: leave,
    close: close,
    read: read,
    view: view,
    clear: clear,
    getSettings: settings,
    setSettings: function (patch) {
      if (!WA.settingsBus) return { ok: false, reason: 'settings-bus-absent' };
      const merged = Object.assign({}, settings(), patch && typeof patch === 'object' ? patch : {});
      try { WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, merged)); }
      catch (e) { return { ok: false, reason: 'write-threw', error: String((e && e.message) || e) }; }
      return { ok: true, settings: settings() };
    },
    /** 纯函数面（专锁直接测）。 */
    sumOf: sumOf,
    credibilityOf: credibilityOf,
    intOf: intOf,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/witness-pool.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/witness-pool 已加载（' + VERSION + '）');
  }
})();
