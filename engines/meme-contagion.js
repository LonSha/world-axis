/**
 * WorldAxis engines/meme-contagion.js (v2.648.0) — EXV37-11 认知污染传染与纠偏
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   `engines/cognitive-poisoning.js` 整面只导出 `plantForgedIntel` 一条：它判「某人被骗了」，
 *   把假情报记进 `actors[目标].beliefs`。但一个人的疯念头**传不出他本人** ——
 *   被骗的是谁，世界里就永远只有那一个人被骗；也没有任何口子能把谣言收回来。
 *   后果三条：
 *     ① 谣言没有地理：同处一室与隔城千里一样（都一样，即都没有）；
 *     ② 谣言没有时间：种下就是终点，不会「越传越广」；
 *     ③ 谣言不能纠偏：真相大白之后，账上那条 belief 还在，且没有更正记录。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   念头有**载体（carrier）**与**深度（depth）**：
 *     seed(claim, from)        → depth 0，只有宿主一人携带；
 *     spread(id)               → 把 depth = 当前最深层 的携带者向外推**一层**，深度 +1；
 *     correct(id, by, proof)   → 凭证据反向消除（携带者作废，念头本身留档可查）。
 *
 *   扩散三源（一律**读**既有表，不另立关系 / 在场 / 设施表）：
 *     · 同场 same-scene —— `stagePresence.activeCast`（本轮在场名单）：**确定性**传染；
 *     · 关系 bond       —— `relationGraph.edgesOf(who)` 的邻居：按边权折算概率；
 *     · 同设施 service  —— `serviceNetwork.usage` 里同一 facilityId 的使用者：按概率下限。
 *
 * ── 三条口径（本模块存在的全部意义）────────────────────────────────
 *   ① **一跳只走一格**：spread 一次只从「当前最深层」向外推一层。
 *      没有闭包式 while —— 那会把整座城一次染完，等于没有地理。
 *   ② **同场必染、关系有概率但永不为零**：`hopChanceOf(w) = clamp(0.05 + 0.095w, 0.05, 1)`。
 *      概率下限是**可判的常量**：写成 0 就等于「扩散不存在」，而判据看不出来。
 *   ③ **纠偏要证据**：`correct` 的 proof 必须具名（witness / document / testimony /
 *      observation）+ 非空 ref，否则一律拒收 —— 没有证据的「纠正」只是另一种谣言。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① 不写 `cognitivePoisoning` 的 beliefs：那是伪造情报的账，本模块只记传染。
 *   ② 不造关系 / 在场 / 设施 / 位置表：四张表各有 owner，这里一律只读。
 *   ③ 容器有上界（maxMemes 40 / maxCarriers 80），超限挤最旧念头；
 *      「传染不上限」指的是**跳数**不设上限，不是容器无界。
 *   ④ 拒收码只用 disabled / missing-claim / missing-host / already-seeded / missing-id /
 *      not-found / corrected / missing-corrector / missing-proof / bad-proof-kind /
 *      empty-proof-ref / already-corrected / store-unavailable。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const VERSION = '2.648.0';
  // v2.651.0（V38 收口 · G19 随机源治理）：兜底不得裸调 Math.random ——
  //   有决策流（WA.rand.next）就走决策流，没有时退到本台内部的确定性序列：
  //   可重放、不污染宿主随机面。
  let __fbSeed = 20251208;
  function fallback01() {
    __fbSeed = (__fbSeed * 1103515245 + 12345) % 2147483648;
    return __fbSeed / 2147483648;
  }
  const LS_KEY = 'worldaxis_meme_contagion_settings_v1';
  const CAP_MEMES = 40;          // 同时存在的念头条数上界（与 store.__BOUNDED_CAPS / evict.SITES 同数）
  const CAP_CARRIERS = 80;       // 单条念头的携带者上界
  const HOP_FLOOR = 0.05;        // **概率下限**（权重 0 时就是它）：写成 0 就等于扩散不存在，且判据看不出来
  const HOP_STEP = 0.095;        // 每 1 点关系权重增加的概率（5% → 100% 线性）
  const MAX_ROUNDS = 3;          // 一次 spread 的参数上限（每次仍只推进 1 层）
  const PROOF_KINDS = ['witness', 'document', 'testimony', 'observation'];
  const DEF = { enabled: true, maxMemes: CAP_MEMES, maxCarriers: CAP_CARRIERS };
  const __REG = { key: LS_KEY, def: DEF, module: 'memeContagion', bounds: { maxMemes: [4, 200], maxCarriers: [8, 400] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  let shadow = null;
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF, shadow || {});
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function saveSettings(next) {
    shadow = null;
    if (!WA.settingsBus) { shadow = Object.assign({}, settings(), next || {}); return { ok: true }; }
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, Object.assign({}, settings(), next || {})));
  }
  const stat = { seeded: 0, hops: 0, infected: 0, corrected: 0, blocked: 0, lastReason: '', faults: {} };
  function noteFault(reason) { stat.faults[reason] = (stat.faults[reason] || 0) + 1; stat.blocked++; stat.lastReason = reason; }
  function clean(v, max) {
    return (WA.inputGuard && WA.inputGuard.text) ? WA.inputGuard.text(v, max || 60) : String(v == null ? '' : v).slice(0, max || 60);
  }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function readBox(d) {
    const b = d && d.memeContagion;
    return (b && typeof b === 'object' && !Array.isArray(b)) ? b : null;
  }
  /** 读出并**就地补齐**容器（只给 transact 用；读口不走这里，不会写）。 */
  function boxIn(d) {
    d.memeContagion = readBox(d) || { memes: {} };
    const b = d.memeContagion;
    b.memes = (b.memes && typeof b.memes === 'object' && !Array.isArray(b.memes)) ? b.memes : {};
    return b;
  }
  function memes() { const b = readBox(state()); return (b && b.memes && typeof b.memes === 'object') ? b.memes : {}; }
  function newId(at) {
    const noise = (WA.rand && typeof WA.rand.next === 'function') ? Math.floor(WA.rand.next('meme-contagion-id') * 100000) : Math.floor(fallback01() * 100000);
    return 'meme_' + (at || 0) + '_' + noise;
  }
  /** 关系边权重 → 传染概率。**下限写在这里**，页面只许调这个函数，不许自己乘。 */
  function hopChanceOf(weight) {
    const w = Number(weight);
    const safe = isFinite(w) ? Math.max(0, Math.min(10, w)) : 0;
    return Math.max(HOP_FLOOR, Math.min(1, HOP_FLOOR + safe * HOP_STEP));
  }
  /** 同场名单：stagePresence 的本轮在场角色（读既有表，不自己记在场）。 */
  function sceneOf() {
    const ps = state().stagePresence;
    return (ps && Array.isArray(ps.activeCast)) ? ps.activeCast.slice() : [];
  }
  /** 关系邻居：[{who, weight}]（读 relation-graph，不自己存边）。 */
  function bondNeighbors(who) {
    if (!WA.relationGraph || typeof WA.relationGraph.edgesOf !== 'function') return [];
    const r = WA.relationGraph.edgesOf(who);
    if (!r || !r.ok) return [];
    return r.edges.map(function (e) { return { who: e.other, weight: e.weight }; });
  }
  /** 同设施使用者：serviceNetwork.usage 里同一 facilityId 的其它人（读既有账）。 */
  function serviceMates(who) {
    const b = state().serviceNetwork;
    const usage = (b && Array.isArray(b.usage)) ? b.usage : [];
    const mine = {};
    usage.forEach(function (u) { if (u && u.who === who && u.facilityId) mine[u.facilityId] = true; });
    const out = {};
    usage.forEach(function (u) {
      if (!u || !u.facilityId || !mine[u.facilityId]) return;
      if (u.who && u.who !== who) out[u.who] = true;
    });
    return Object.keys(out);
  }
  function rollBelow(chance) {
    const p = Math.max(0, Math.min(1, Number(chance) || 0));
    if (WA.rand && typeof WA.rand.next === 'function') return WA.rand.next('meme-contagion') < p;
    return fallback01() < p;
  }

  /** 种下一颗念头：宿主是唯一携带者，深度 0。 */
  function seed(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const claim = clean(s.claim, 120);
    const from = clean(s.from, 40);
    if (!claim) { noteFault('missing-claim'); return { ok: false, reason: 'missing-claim' }; }
    if (!from) { noteFault('missing-host'); return { ok: false, reason: 'missing-host' }; }
    const at = clockNow('memeContagion');
    let out = null;
    WA.store.transact(function (draft) {
      const b = boxIn(draft);
      const dup = Object.keys(b.memes).map(function (k) { return b.memes[k]; })
        .filter(function (r) { return r && r.claim === claim && r.seedHost === from && !r.corrected; })[0];
      if (dup) { out = { ok: false, reason: 'already-seeded', id: dup.id }; return false; }
      const id = newId(at);
      b.memes[id] = {
        id: id, claim: claim, seedHost: from, seededAt: at,
        round: 0, depth: 0, carrierCount: 0,
        carriers: {},   // who -> { who, depth, via, chance, at }
        corrected: false, correctedBy: null, correctedAt: null, proof: null, curedCount: 0
      };
      b.memes[id].carriers[from] = { who: from, depth: 0, via: 'seed', chance: 1, at: at };
      b.memes[id].carrierCount = 1;
      // 容器上界：念头太多时挤最旧的一条（不静默无界增长）。
      const ids = Object.keys(b.memes);
      if (ids.length > cfg.maxMemes) {
        ids.sort(function (x, y) { return (b.memes[x].seededAt || 0) - (b.memes[y].seededAt || 0); });
        if (WA.evict && typeof WA.evict.object === 'function') WA.evict.object(b.memes, 'memeContagion.memes', ids, cfg.maxMemes);
        else ids.slice(0, ids.length - cfg.maxMemes).forEach(function (key) { delete b.memes[key]; });
      }
      out = { ok: true, id: id, claim: claim, seedHost: from, depth: 0, count: 1 };
      return true;
    }, 'memeContagion:seed');
    if (!out) { noteFault('store-unavailable'); return { ok: false, reason: 'store-unavailable' }; }
    if (out.ok) { stat.seeded++; stat.lastReason = 'seeded'; } else { noteFault(out.reason); }
    return out;
  }

  /**
   * 推一层：从「当前最深层」的携带者向外扩散一步。
   * `rounds` 只是**重复调用次数**（1..MAX_ROUNDS），每一轮仍只推进一层 ——
   *   一次性把图走到底就是「一次全城」，本函数没有这条路径。
   */
  function spread(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const id = clean(s.id, 60);
    if (!id) { noteFault('missing-id'); return { ok: false, reason: 'missing-id' }; }
    let rounds = 1;
    if (s.rounds !== undefined) {
      const n = Number(s.rounds);
      if (!isFinite(n) || Math.floor(n) !== n || n < 1 || n > MAX_ROUNDS) {
        noteFault('bad-rounds');
        return { ok: false, reason: 'bad-rounds', allowed: '1..' + MAX_ROUNDS };
      }
      rounds = n;
    }
    const at = clockNow('memeContagion');
    let out = null;
    WA.store.transact(function (draft) {
      const b = boxIn(draft);
      const rec = b.memes[id];
      if (!rec) { out = { ok: false, reason: 'not-found', id: id }; return false; }
      if (rec.corrected) { out = { ok: false, reason: 'already-corrected', id: id }; return false; }
      const all = { sameScene: 0, bond: 0, service: 0, taken: 0, full: 0 };
      const lastWave = [];
      let prevWave = [];   // 上一轮的战果（stalled 时用来兜住它，别被本轮空 added 覆盖）
      for (let step = 0; step < rounds; step++) {
        // 关键：frontier 只取**当前最深层**，这是「一跳一格」的全部实现。
        const frontier = Object.keys(rec.carriers).map(function (k) { return rec.carriers[k]; })
          .filter(function (r) { return r && r.depth === rec.depth; });
        if (!frontier.length) { out = { ok: true, id: id, round: rec.round, depth: rec.depth, count: 0, infected: [], blocked: all, stalled: true, total: Object.keys(rec.carriers).length }; return true; }
        const nextDepth = rec.depth + 1;
        const added = [];
        const scene = sceneOf();
        const tryAdd = function (who, via, chance) {
          const name = clean(who, 40);
          if (!name) return;
          if (rec.carriers[name]) { all.taken++; return; }
          if (Object.keys(rec.carriers).length >= cfg.maxCarriers) { all.full++; return; }
          // 同场是确定性的（同处一室，没有「也许没听见」）；其余按概率。
          if (via !== 'same-scene' && !rollBelow(chance)) { all[via]++; return; }
          const recRow = { who: name, depth: nextDepth, via: via, chance: via === 'same-scene' ? 1 : chance, at: at };
          rec.carriers[name] = recRow;
          added.push({ who: name, via: via, depth: nextDepth, chance: recRow.chance });
        };
        frontier.forEach(function (car) {
          // ① 同场：确定性传染
          scene.forEach(function (other) { if (other !== car.who) tryAdd(other, 'same-scene', 1); });
          // ② 关系：按边权概率
          bondNeighbors(car.who).forEach(function (nb) { tryAdd(nb.who, 'bond', hopChanceOf(nb.weight)); });
          // ③ 同设施：按概率下限
          serviceMates(car.who).forEach(function (other) { tryAdd(other, 'service', hopChanceOf(0)); });
        });
        rec.depth = nextDepth;
        rec.round = (rec.round || 0) + 1;
        rec.carrierCount = Object.keys(rec.carriers).length;
        lastWave.length = 0;
        Array.prototype.push.apply(lastWave, added);
        out = { ok: true, id: id, round: rec.round, depth: nextDepth, count: added.length, infected: added, blocked: all, total: rec.carrierCount };
        if (!added.length) {
          // 这一轮一个人也没新增：**保留上一轮的战果**，只标 stalled。
          //   否则 rounds:2 的第二次推进会把「已扩散 100 人」覆盖成 count 0 ——
          //   调用方读到「没扩散」，而事实是「扩散完了、走不动了」。
          if (prevWave.length) {
            out = { ok: true, id: id, round: rec.round - 1, depth: nextDepth - 1, count: prevWave.length,
              infected: prevWave, blocked: all, stalled: true, total: Object.keys(rec.carriers).length };
          } else {
            out = { ok: true, id: id, round: rec.round, depth: nextDepth, count: 0, infected: [],
              blocked: all, stalled: true, total: Object.keys(rec.carriers).length };
          }
          return true;
        }
        prevWave = added;   // 本轮战果留给下一轮：「上轮没人了」时兜住它（必须在判定之后才更新）
      }
      if (out && out.ok && rounds > 1) out.lastWave = lastWave;
      return true;
    }, 'memeContagion:spread');
    if (!out) { noteFault('store-unavailable'); return { ok: false, reason: 'store-unavailable' }; }
    if (out.ok) {
      stat.hops++;
      stat.infected += (out.count || 0);
      stat.lastReason = out.stalled ? 'stalled' : 'spread';
    } else { noteFault(out.reason); }
    return out;
  }

  /** 凭证据反向消除：proof = { kind, ref }，两种字段缺一不可。 */
  function correct(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const id = clean(s.id, 60);
    const by = clean(s.by, 40);
    if (!id) { noteFault('missing-id'); return { ok: false, reason: 'missing-id' }; }
    if (!by) { noteFault('missing-corrector'); return { ok: false, reason: 'missing-corrector' }; }
    const proof = s.proof;
    if (!proof || typeof proof !== 'object' || Array.isArray(proof)) {
      noteFault('missing-proof');
      return { ok: false, reason: 'missing-proof', note: '没有证据的「纠正」只是另一种谣言', allowedKinds: PROOF_KINDS.slice() };
    }
    const kind = clean(proof.kind, 20);
    if (PROOF_KINDS.indexOf(kind) < 0) { noteFault('bad-proof-kind'); return { ok: false, reason: 'bad-proof-kind', got: proof.kind, allowed: PROOF_KINDS.slice() }; }
    const ref = clean(proof.ref, 120);
    if (!ref) { noteFault('empty-proof-ref'); return { ok: false, reason: 'empty-proof-ref' }; }
    const at = clockNow('memeContagion');
    let out = null;
    WA.store.transact(function (draft) {
      const b = boxIn(draft);
      const rec = b.memes[id];
      if (!rec) { out = { ok: false, reason: 'not-found', id: id }; return false; }
      if (rec.corrected) { out = { ok: false, reason: 'already-corrected', id: id, correctedBy: rec.correctedBy }; return false; }
      const cured = Object.keys(rec.carriers).length;
      Object.keys(rec.carriers).forEach(function (k) { rec.carriers[k].cured = true; });
      rec.carriers = {};          // 反向消除：携带者清零，但念头本身留档（claim 不删）
      rec.carrierCount = 0;
      rec.corrected = true;
      rec.correctedBy = by;
      rec.correctedAt = at;
      rec.proof = { kind: kind, ref: ref };
      rec.curedCount = cured;
      out = { ok: true, id: id, cured: cured, correctedBy: by, proof: rec.proof, claim: rec.claim,
        note: '凭证据纠偏：携带者作废，念头留档（「曾经传过」不许被「已经澄清」抹掉）' };
      return true;
    }, 'memeContagion:correct');
    if (!out) { noteFault('store-unavailable'); return { ok: false, reason: 'store-unavailable' }; }
    if (out.ok) { stat.corrected++; stat.lastReason = 'corrected'; } else { noteFault(out.reason); }
    return out;
  }

  /** 读一条念头：携带者名单与深度（读口不写）。 */
  function read(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    const id = clean(s.id, 60);
    if (!id) return { ok: false, reason: 'missing-id' };
    const rec = memes()[id];
    if (!rec) return { ok: false, reason: 'not-found', id: id };
    const carriers = Object.keys(rec.carriers || {}).map(function (k) {
      const r = rec.carriers[k];
      return { who: r.who, depth: r.depth, via: r.via, chance: r.chance };
    }).sort(function (x, y) { return x.depth - y.depth; });
    return {
      ok: true, id: id, claim: rec.claim, seedHost: rec.seedHost,
      round: rec.round, depth: rec.depth, count: carriers.length,
      carriers: carriers, corrected: !!rec.corrected,
      correctedBy: rec.correctedBy || null, proof: rec.proof || null, curedCount: rec.curedCount || 0
    };
  }
  /** 列全部念头（页面/诊断用；不含携带者明细）。 */
  function list() {
    const m = memes();
    const rows = Object.keys(m).map(function (k) {
      const r = m[k] || {};
      return { id: k, claim: r.claim, depth: r.depth, count: r.carrierCount || 0, corrected: !!r.corrected };
    }).sort(function (x, y) { return (y.depth || 0) - (x.depth || 0); });
    return { ok: true, count: rows.length, memes: rows };
  }
  function resetStat() {
    stat.seeded = 0; stat.hops = 0; stat.infected = 0; stat.corrected = 0;
    stat.blocked = 0; stat.lastReason = ''; stat.faults = {};
    return { ok: true };
  }
  WA.memeContagion = {
    seed: seed, spread: spread, correct: correct, read: read, list: list,
    hopChanceOf: hopChanceOf,
    getSettings: settings, setSettings: saveSettings,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); },
    resetStat: resetStat,
    PROOF_KINDS: PROOF_KINDS.slice(),
    HOP_FLOOR: HOP_FLOOR, HOP_STEP: HOP_STEP,
    CAP_MEMES: CAP_MEMES, CAP_CARRIERS: CAP_CARRIERS, MAX_ROUNDS: MAX_ROUNDS
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/meme-contagion.js', { kind: 'engine', ver: VERSION });
  if (WA.log) WA.log('info', 'memeContagion 已加载（' + VERSION + '）：念头有载体、有深度、可被证据收回');
})();
