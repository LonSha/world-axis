/**
 * WorldAxis engines/epistemic-graph.js (v2.656.0) — 认知边图：推断闭包与可解释诊断
 *
 * ── 治的缺口（现场实测）────────────────────────────────────────────────
 *  本仓已有两处「谁可以知道」的裁决面：`engines/noesis.js` 的 `knows(person, factId)`
 *  （四源 + 时点闸门合读，答「这条边在不在」，三态 known:true/false/null）与
 *  `engines/anti-omniscience.js` 的四道屏障（答「此刻能不能感知」）。两处都只答
 *  **一条边**，没有一处能答下面两件事：
 *    ① **推出来的知识算不算知道** —— `听他说张家出事，我推出李家也受牵连`：
 *       依据齐全时 `INFERRED` 这条边应当转正；依据缺一条时必须**一直不转正**。
 *       `knows` 不处理依赖链，「推得出来」与「听人说过」在读数上于是同形。
 *    ② **看不到的到底是为什么** —— `knows` 只回 `reason:'not-holder'` + `deniedBy:[...]`；
 *       当否决来自「推断依据缺一条」时，那个码与「他根本不在知情名单」长得一样。
 *       于是面板只能写「不知道」，写不出「他不知道是因为他不知道前提」。
 *
 *  本模块只做这两件事，**不接管 `knows` 的任何裁决**：`knows` 仍是单边裁决的唯一出口；
 *  本模块算的是「从已可见的那些边能走到哪里」（闭包）与「走不到时断在哪一跳」（诊断）。
 *
 * ── 七条否定式边界（缺一条这一层就白做）───────────────────────────────
 *  ① **不动点，不是一趟**：`INFERRED` 边可能互相依赖（A 依赖 B、B 依赖 A）。只跑一趟
 *     会随数组顺序变化 —— 同一份 state、两种顺序、两种结论，等于没有判据。本模块迭到
 *     **集合不再变化**为止；互相依赖且都缺外部依据的环自然永不转正（这不是漏洞，
 *     正是「推不出来就是推不出来」），并单独报 `basis-cycle` 而不是混进 `basis-hidden`。
 *  ② **依据必须全部可见**：`basisFactIds` 缺一条 ⇒ 不转正（不是「部分可见也算」）。
 *     部分可见转正会让「听过一半」变成「知道全部」，那是本仓反复治的那类失真。
 *  ③ **能力门槛先判，再判推断**：`requiresAbilities` 缺一项 ⇒ 该角色连这条边的门都没进，
 *     不参与任何推断（不然会出现「看不懂古文的人靠推断读懂了古文」）。
 *  ④ **并集不是交集**：多角色视角取**并集** —— 一场戏里男主不知道、女主知道，镜头外的
 *     模型该知道这件事（这是「插件可用全知设定、正文受限」的分工前提）。取交集会把
 *     「有一个人在場就知道」错判成「没人知道」。**先并集、后归因**：某条边只要任一角色
 *     可见，就不许在 `reasons` 里留否决码（先记否决、后判放行的写法会产出
 *     `ids` 含该边而 `reasons` 说它被否决的自相矛盾读数）。
 *  ⑤ **unknown ≠ absent**：没有 `grant`（`no-grant`）与 `grant` 指向不存在的事实
 *     （`no-fact`）两件事**分开报**；后者是**账坏了**，不是「他不知道」。合成一个码之后
 *     坏账会静默变成「此人不知情」，再也修不了。**没有 grant 的事实不进 `reasons`**，
 *     于是调用方读得到「图里没这条边」而不是「被图否决」。
 *  ⑥ **显式否决可表达**：`grant.denied === true` + `grant.code` 表示「这条边登记过且被否决」
 *     （`noesis.knows` 的 known:false 就落成这种边）。否则「他知道但被否决」与「没登记」
 *     在图里都只是「没 grant」，两种完全不同的处境又合成一个。
 *  ⑦ **不改入参**：`visible` / `recall` / `whyHidden` / `fromNoesis` 全部只读，不改传入的
 *     state、facts、数组；没有任何写口，不落盘、不写账本。事实的唯一写口仍是
 *     `memory.upsertFact`（本模块不碰）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.657.0';
  const MAX_ROUNDS = 200;

  const SOURCE_TYPES = Object.freeze({
    ACTOR: 'ACTOR',            // 本人就是事实主体/发生者
    WITNESS: 'WITNESS',        // 亲眼所见
    HEARSAY: 'HEARSAY',        // 听人说
    INFERRED: 'INFERRED',      // 由其他已知事实推出（必须带 basisFactIds）
    RUMOR_FALSE: 'RUMOR_FALSE' // 明知是假/被改写（知道「有这说法」，不等于知道真相）
  });
  const VALID_SOURCE = Object.freeze(Object.keys(SOURCE_TYPES).map(function (k) { return SOURCE_TYPES[k]; }));

  /** 诊断码。每一个码都在这里有名字；没名字的结论不许出现。**全部小写**，与调用方字面一致。 */
  const CODES = Object.freeze({
    VISIBLE: 'visible',
    NO_ACTOR: 'no-actor',
    NO_FACT: 'no-fact',
    NO_GRANT: 'no-grant',
    LACK_ABILITY: 'lack-ability',
    BASIS_HIDDEN: 'basis-hidden',
    BASIS_CYCLE: 'basis-cycle',
    EMPTY_BASIS: 'empty-basis',
    BAD_SOURCE: 'bad-source',
    DECLARED_HIDDEN: 'declared-hidden',
    BAD_STATE: 'bad-state'
  });
  const KNOWN_CODES = Object.freeze(Object.keys(CODES).map(function (k) { return CODES[k]; }));

  function isCode(v) { return typeof v === 'string' && KNOWN_CODES.indexOf(v) >= 0; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function str(v) { return String(v === null || v === undefined ? '' : v); }
  function empty() { return { version: 1, places: [], actors: [], facts: [], grants: [], flags: [] }; }

  /**
   * 结构校验。错误码形式（`{ code, at }`），不抛异常 —— 抛异常会让「账坏了」在调用方
   * 变成一个 try/catch 之后的静默空集，与「没人知道」同形。
   * 除了形状，**还校验引用是否落地**：grant 指向不存在的 actor/fact、basis 指向不存在的
   * fact，三处都算坏账（只建索引不校验，正是「坏账静默变成不知情」的来源）。
   */
  function validate(state) {
    const errors = [];
    if (!state || typeof state !== 'object') return { ok: false, errors: [{ code: CODES.BAD_STATE, at: 'root' }] };
    if (state.version !== 1) errors.push({ code: CODES.BAD_STATE, at: 'version', got: state.version });
    ['places', 'actors', 'facts', 'grants'].forEach(function (k) {
      if (!Array.isArray(state[k])) errors.push({ code: CODES.BAD_STATE, at: k, got: typeof state[k] });
    });
    if (errors.length) return { ok: false, errors: errors };
    const actorIds = new Set(), factIds = new Set(), placeIds = new Set();
    arr(state.actors).forEach(function (a) {
      if (!a || !a.id) { errors.push({ code: CODES.BAD_STATE, at: 'actors.id' }); return; }
      if (actorIds.has(a.id)) errors.push({ code: CODES.BAD_STATE, at: 'actors.id', got: 'dup:' + a.id });
      actorIds.add(a.id);
      if (!Array.isArray(a.abilities)) errors.push({ code: CODES.BAD_STATE, at: 'actors.abilities', id: a.id });
    });
    arr(state.places).forEach(function (p) { if (p && p.id) placeIds.add(p.id); });
    arr(state.facts).forEach(function (f) {
      if (!f || !f.id) { errors.push({ code: CODES.BAD_STATE, at: 'facts.id' }); return; }
      if (factIds.has(f.id)) errors.push({ code: CODES.BAD_STATE, at: 'facts.id', got: 'dup:' + f.id });
      factIds.add(f.id);
      if (typeof f.content !== 'string') errors.push({ code: CODES.BAD_STATE, at: 'facts.content', id: f.id });
      if (f.requiresAbilities !== undefined && !Array.isArray(f.requiresAbilities)) {
        errors.push({ code: CODES.BAD_STATE, at: 'facts.requiresAbilities', id: f.id });
      }
      if (f.placeId && !placeIds.has(f.placeId)) errors.push({ code: CODES.BAD_STATE, at: 'facts.placeId', id: f.id, got: f.placeId });
    });
    arr(state.grants).forEach(function (g) {
      if (!g || !g.factId) { errors.push({ code: CODES.BAD_STATE, at: 'grants.factId' }); return; }
      if (!g.actorId) errors.push({ code: CODES.BAD_STATE, at: 'grants.actorId', factId: g.factId });
      else if (!actorIds.has(g.actorId)) errors.push({ code: CODES.BAD_STATE, at: 'grants.actorId', factId: g.factId, got: 'unknown:' + g.actorId });
      if (!factIds.has(g.factId)) errors.push({ code: CODES.BAD_STATE, at: 'grants.factId', got: 'unknown:' + g.factId });
      if (g.denied === true) {
        // 显式否决边：可带码，且**不要求** basis（它本来就是「不成立」的那一侧）。
        // 码必须来自本模块码表，或带 `noesis-` 前缀（`fromNoesis` 把 knows 的 reason 原样带过来：
        // 那是**上游**的归因码，不该被本模块改成自己的 `declared-hidden`，否则
        // 「此人不在知情名单」与「时辰未到」在下游读数上又合成一个）。
        if (g.code !== undefined && !isCode(g.code) && !/^noesis-/.test(str(g.code))) {
          errors.push({ code: CODES.BAD_SOURCE, at: 'grants.code', factId: g.factId, got: g.code });
        }
        return;
      }
      if (VALID_SOURCE.indexOf(str(g.sourceType)) < 0) {
        errors.push({ code: CODES.BAD_SOURCE, at: 'grants.sourceType', factId: g.factId, got: g.sourceType });
      }
      if (str(g.sourceType) === SOURCE_TYPES.INFERRED && !arr(g.basisFactIds).length) {
        errors.push({ code: CODES.BAD_STATE, at: 'grants.basisFactIds', factId: g.factId, actorId: g.actorId });
      }
      arr(g.basisFactIds).forEach(function (b) {
        if (!factIds.has(b)) errors.push({ code: CODES.BAD_STATE, at: 'grants.basisFactIds', factId: g.factId, got: b });
      });
    });
    return { ok: errors.length === 0, errors: errors };
  }

  function indexOf(state) {
    const facts = new Map(), actors = new Map(), grantsByActor = new Map();
    arr(state.facts).forEach(function (f) { if (f && f.id) facts.set(f.id, f); });
    arr(state.actors).forEach(function (a) { if (a && a.id) actors.set(a.id, a); });
    arr(state.grants).forEach(function (g) {
      if (!g || !g.actorId) return;
      if (!grantsByActor.has(g.actorId)) grantsByActor.set(g.actorId, []);
      grantsByActor.get(g.actorId).push(g);
    });
    return { facts: facts, actors: actors, grantsByActor: grantsByActor };
  }

  function normActorIds(actorIdOrIds) {
    if (typeof actorIdOrIds === 'string') return actorIdOrIds ? [actorIdOrIds] : [];
    if (Array.isArray(actorIdOrIds) || actorIdOrIds instanceof Set) {
      const seen = new Set(), out = [];
      Array.from(actorIdOrIds).forEach(function (id) {
        if (typeof id === 'string' && id && !seen.has(id)) { seen.add(id); out.push(id); }
      });
      return out;
    }
    return [];
  }

  /**
   * 单角色可见性（不动点）。返回 `{ visible:Set, denied:Map(factId->code), rounds, converged, noActor }`。
   * 已收录进 `visible` 的不再回退：本函数**只增不减（单调）**，否则不动点不收敛。
   */
  function visibleOne(state, idx, actorId) {
    const actor = idx.actors.get(actorId);
    const denied = new Map();
    const visible = new Set();
    if (!actor) return { visible: visible, denied: denied, rounds: 0, converged: true, noActor: true };
    const abilities = new Set(arr(actor.abilities).map(String));
    const pending = [];
    arr(idx.grantsByActor.get(actorId)).forEach(function (g) {
      const fid = str(g.factId);
      const fact = idx.facts.get(fid);
      if (!fact) { denied.set(fid, CODES.NO_FACT); return; }
      if (g.denied === true) { denied.set(fid, str(g.code) || CODES.DECLARED_HIDDEN); return; }
      if (VALID_SOURCE.indexOf(str(g.sourceType)) < 0) { denied.set(fid, CODES.BAD_SOURCE); return; }
      const need = arr(fact.requiresAbilities);
      const lacking = need.filter(function (a) { return !abilities.has(String(a)); });
      if (lacking.length) { denied.set(fid, CODES.LACK_ABILITY); return; }
      if (str(g.sourceType) === SOURCE_TYPES.INFERRED) {
        if (!arr(g.basisFactIds).length) { denied.set(fid, CODES.EMPTY_BASIS); return; }
        pending.push({ g: g, fact: fact, id: fid });
        return;
      }
      visible.add(fid);
      denied.delete(fid);
    });
    // 边界 ①：不动点。每轮把「依据已全部可见」的转正，直到一整轮没有任何变化。
    let rounds = 0;
    let converged = true;
    let changed = true;
    while (changed) {
      changed = false;
      rounds += 1;
      for (let i = pending.length - 1; i >= 0; i--) {
        const item = pending[i];
        const basis = arr(item.g.basisFactIds).map(String);
        const all = basis.every(function (b) { return visible.has(b); });
        if (all) {
          visible.add(item.id);
          denied.delete(item.id);
          pending.splice(i, 1);
          changed = true;
        }
      }
      if (changed && rounds >= MAX_ROUNDS) { converged = false; break; }
    }
    // 剩下的都是「依据永远凑不齐」的。再分两种：环 vs 真缺依据。
    //   环的判据：依据**全部落在这一批从未转正的边里**（直接自依赖是最小的一环）。
    //   只判「依据含自己」会漏掉互相依赖（A 依赖 B、B 依赖 A）—— 实测那种环
    //   会被错报成 `basis-hidden`，于是诊断面板上写的「缺一条前提」其实是「循环论证」。
    const remaining = new Set(pending.map(function (x) { return x.id; }));
    pending.forEach(function (item) {
      const basis = arr(item.g.basisFactIds).map(String);
      const cyclic = basis.indexOf(item.id) >= 0
        || (basis.length > 0 && basis.every(function (b) { return remaining.has(b); }));
      denied.set(item.id, cyclic ? CODES.BASIS_CYCLE : CODES.BASIS_HIDDEN);
    });
    return { visible: visible, denied: denied, rounds: rounds, converged: converged, noActor: false };
  }

  /**
   * 可见事实 id 集合。多角色取并集（边界 ④）。
   * `reasons` 只包含**被明确否决**的边；图里没有 grant 的边**不出现**（边界 ⑤）。
   * @returns {{ok:boolean, ids:string[], denied:Object, reasons:Object, actors:Object, rounds:number, converged:boolean, code?:string}}
   */
  function visible(state, actorIdOrIds) {
    const ids = normActorIds(actorIdOrIds);
    const out = { ok: false, ids: [], denied: {}, reasons: {}, actors: {}, rounds: 0, converged: true };
    if (!state || typeof state !== 'object') { out.code = CODES.BAD_STATE; return out; }
    if (!ids.length) { out.code = CODES.NO_ACTOR; return out; }
    const idx = indexOf(state);
    const union = new Set();
    const codesByFact = new Map();   // factId -> { code, by }
    let rounds = 0;
    let anyActor = false;
    ids.forEach(function (id) {
      const r = visibleOne(state, idx, id);
      out.actors[id] = {
        ok: !r.noActor,
        code: r.noActor ? CODES.NO_ACTOR : CODES.VISIBLE,
        ids: r.noActor ? [] : Array.from(r.visible).sort(),
        denied: r.noActor ? {} : plainOf(r.denied),
        rounds: r.rounds,
        converged: r.converged
      };
      if (r.noActor) return;
      anyActor = true;
      rounds = Math.max(rounds, r.rounds);
      if (r.converged === false) out.converged = false;
      r.visible.forEach(function (fid) { union.add(fid); });
      r.denied.forEach(function (code, fid) {
        if (!codesByFact.has(fid)) codesByFact.set(fid, { code: code, by: id });
      });
    });
    out.ok = anyActor;
    out.code = anyActor ? undefined : CODES.NO_ACTOR;
    out.ids = Array.from(union).sort();
    // 边界 ④：先并集、后归因 —— 任一角色可见的边，不许在 reasons 里留否决码
    codesByFact.forEach(function (rec, fid) {
      if (!union.has(fid)) out.reasons[fid] = rec.code;
    });
    out.denied = out.reasons;          // 旧名保留给既有调用方（同源，不另存一份）
    out.rounds = rounds;
    return out;
  }
  function plainOf(map) {
    const o = {};
    map.forEach(function (v, k) { o[k] = v; });
    return o;
  }

  /**
   * 召回：该角色**能看到**的事实条目。同一事实多条边时取最早 `knownAtDay`；
   * 内容优先 `distortedContent`（他手里的那一版），并在 `distorted:true` 上如实标出。
   * 边界 ⑦：只读；`knownAtDay` 缺失按 0 算（「没说哪天」不等于「最后才知道」）。
   */
  function recall(state, actorId) {
    if (!state || typeof state !== 'object') return [];
    const idx = indexOf(state);
    const vis = visible(state, actorId);
    if (!vis.ok) return [];
    const seen = new Set(vis.ids);
    const byFact = new Map();
    const dayOf = function (g) { return (g.knownAtDay === null || g.knownAtDay === undefined) ? 0 : Number(g.knownAtDay); };
    arr(idx.grantsByActor.get(str(actorId))).forEach(function (g) {
      const fid = str(g.factId);
      if (!seen.has(fid)) return;
      if (g.denied === true) return;
      if (!byFact.has(fid)) byFact.set(fid, []);
      byFact.get(fid).push(g);
    });
    const out = [];
    byFact.forEach(function (gs, factId) {
      const fact = idx.facts.get(factId);
      if (!fact) return;
      // 两天件事分开算（口径与附件 0.9.7 一致，但拆成两条独立规则）：
      //   · **时序**取最早 `knownAtDay`（「他最早哪天听说的」—— 面板与预算按它排位）；
      //   · **文本**优先 `distortedContent`：只要他手里任何一版被改写，那版就是他记住的
      //     （听第二遍听到错话，不会让他退回第一遍的原版）。两者若取同一条 grant，
      //     会出现「最早那条是原版，于是他用原版说话」—— 失真召回于是永远召不回来。
      const sorted = gs.slice().sort(function (a, b) { return dayOf(a) - dayOf(b); });
      const early = sorted[0];
      const dist = sorted.filter(function (g) { return typeof g.distortedContent === 'string' && g.distortedContent !== ''; })[0];
      out.push({
        id: factId,
        content: dist ? dist.distortedContent : str(fact.content),
        distorted: !!dist,
        sourceType: str((dist || early).sourceType),
        knownAtDay: early.knownAtDay === undefined ? null : early.knownAtDay,
        floor: fact.floor === undefined ? null : fact.floor,
        grants: sorted.length
      });
    });
    out.sort(function (x, y) {
      const fx = (x.floor === null ? 0 : x.floor), fy = (y.floor === null ? 0 : y.floor);
      if (fx !== fy) return fx - fy;
      return x.id < y.id ? -1 : (x.id > y.id ? 1 : 0);
    });
    return out;
  }

  /**
   * 为什么看不到 / 为什么看得到。**第一处断点**（不是全部原因）——
   * 返回全部原因会让「修哪一条」无从回答。
   * 口径直接取自 `visible()`，所以与 `ids` **不会自相矛盾**（同一份裁决，不是第二份实现）。
   */
  function whyHidden(state, actorId, factId) {
    const who = str(actorId), fid = str(factId);
    if (!state || typeof state !== 'object') return { ok: false, code: CODES.BAD_STATE, visible: false, id: fid };
    if (!who) return { ok: false, code: CODES.NO_ACTOR, visible: false, id: fid };
    const idx = indexOf(state);
    if (!idx.actors.get(who)) return { ok: false, code: CODES.NO_ACTOR, visible: false, id: fid };
    if (!idx.facts.get(fid)) return { ok: false, code: CODES.NO_FACT, visible: false, id: fid };
    const vis = visible(state, who);
    if (vis.ids.indexOf(fid) >= 0) return { ok: true, code: CODES.VISIBLE, visible: true, id: fid, by: who };
    const code = vis.reasons[fid];
    if (!code) {
      return { ok: true, code: CODES.NO_GRANT, visible: false, id: fid, by: who,
        hint: '没有任何认知边（不是「看不见」，是「没登记」）' };
    }
    if (code === CODES.BASIS_HIDDEN || code === CODES.BASIS_CYCLE || code === CODES.EMPTY_BASIS) {
      const inferred = arr(idx.grantsByActor.get(who)).filter(function (g) {
        return str(g.factId) === fid && str(g.sourceType) === SOURCE_TYPES.INFERRED && g.denied !== true;
      });
      const missing = [];
      inferred.forEach(function (g) {
        arr(g.basisFactIds).map(String).forEach(function (b) { if (vis.ids.indexOf(b) < 0 && missing.indexOf(b) < 0) missing.push(b); });
      });
      return { ok: true, code: code, visible: false, id: fid, by: who, missing: missing,
        hint: code === CODES.BASIS_CYCLE ? '推断依据里含它自己（自证），推不出来'
          : '推断依据缺 ' + missing.length + ' 条，推出不成立' };
    }
    if (code === CODES.LACK_ABILITY) {
      const abilities = new Set(arr(idx.actors.get(who).abilities).map(String));
      const missing = arr(idx.facts.get(fid).requiresAbilities).filter(function (a) { return !abilities.has(String(a)); }).map(String);
      return { ok: true, code: code, visible: false, id: fid, by: who, missing: missing,
        hint: '缺少专长，连这条边的门都没进' };
    }
    if (code === CODES.DECLARED_HIDDEN || idx.grantsByActor.get(who)) {
      return { ok: true, code: code, visible: false, id: fid, by: who,
        hint: '这条边登记过且被明确否决（不是「没登记」）' };
    }
    return { ok: true, code: code, visible: false, id: fid, by: who };
  }

  /**
   * 闭包：从种子事实出发按规则推到不动点。与 state 无关（纯函数）——
   * 「规则」是 caller 的知识，不是账本的知识。
   *   rules: [{ if: [factId], then: factId, code?: 'any' }]
   * @returns {{ok:boolean, ids:string[], added:string[], rounds:number, fired:string[], reason?:string}}
   */
  function closure(seeds, rules) {
    const out = { ok: true, ids: [], added: [], rounds: 0, fired: [] };
    const set = new Set();
    arr(seeds).forEach(function (s) { if (typeof s === 'string' && s) set.add(s); });
    const rs = arr(rules).filter(function (r) { return r && typeof r.then === 'string' && r.then && Array.isArray(r.if); });
    let changed = true;
    while (changed) {
      changed = false;
      out.rounds += 1;
      rs.forEach(function (r) {
        if (set.has(r.then)) return;
        const all = r.if.every(function (x) { return set.has(x); });
        if (!all) return;
        set.add(r.then);
        out.added.push(r.then);
        out.fired.push(r.then);
        changed = true;
      });
      if (changed && out.rounds >= MAX_ROUNDS) { out.ok = false; out.reason = 'too-many-rounds'; break; }
    }
    out.ids = Array.from(set).sort();
    return out;
  }

  /**
   * 运行期适配（**唯一的数据接线口**）：把一个视角人物的真实认知状况翻成图 state。
   *   · `noesis.knows(who, factKey)` === true  ⇒ `WITNESS` 边（有 fidelity 失真则带上
   *     `distortedContent`，让 `recall` 优先吐他手里的那一版）；
   *   · === false ⇒ `denied` 边（带 `noesis-<reason>` 码，边界 ⑥：与「没登记」分开）；
   *   · === null（not-registered）⇒ **不建边**（边界 ⑤：缺席不是否决，也不是知情）；
   *   · 抛错/无 noesis ⇒ 不建边，并在 `stat` 记一笔（不静默当成「不知道」）。
   * 返回 state **不改入参**（facts 只读）。`noesis` 缺席时返回 `{state, refused:'no-noesis'}`。
   */
  function fromNoesis(actorId, facts) {
    const who = str(actorId);
    const st = empty();
    const diag = { ok: true, edges: 0, known: 0, denied: 0, unknown: 0, distorted: 0, faults: 0 };
    if (!who) { diag.ok = false; diag.reason = 'no-actor'; return { state: st, diag: diag }; }
    st.actors.push({ id: who, abilities: [] });
    const n = WA.noesis;
    if (!n || typeof n.knows !== 'function') { diag.ok = false; diag.reason = 'no-noesis'; return { state: st, diag: diag }; }
    const list = arr(facts);
    list.forEach(function (f) {
      if (!f || f.id === undefined || f.id === null) return;
      const fid = str(f.id);
      if (!fid) return;
      st.facts.push({ id: fid, content: str(f.content) });
    });
    list.forEach(function (f) {
      if (!f || f.id === undefined || f.id === null) return;
      const fid = str(f.id);
      if (!fid) return;
      let r = null;
      try { r = n.knows(who, fid); } catch (e) { diag.faults += 1; return; }
      if (!r || r.ok !== true) { diag.faults += 1; return; }
      if (r.known === true) {
        const g = { actorId: who, factId: fid, sourceType: SOURCE_TYPES.WITNESS };
        let fx = null;
        try { if (typeof n.fidelity === 'function') fx = n.fidelity(who, fid); } catch (e) { fx = null; }
        if (fx && fx.ok === true && fx.faithful === false && typeof fx.value === 'string' && fx.value) {
          g.distortedContent = fx.value;  // 失真只报不改：吐的是他手里的那一版，原账不动
          diag.distorted += 1;
        }
        st.grants.push(g);
        diag.known += 1;
      } else if (r.known === false) {
        st.grants.push({ actorId: who, factId: fid, sourceType: SOURCE_TYPES.WITNESS, denied: true,
          code: 'noesis-' + str(r.reason || 'denied') });
        diag.denied += 1;
      } else {
        diag.unknown += 1;   // 不建边
      }
      diag.edges += 1;
    });
    return { state: st, diag: diag };
  }

  WA.epistemicGraph = {
    VERSION: VERSION,
    SOURCE_TYPES: SOURCE_TYPES,
    CODES: CODES,
    MAX_ROUNDS: MAX_ROUNDS,
    empty: empty,
    validate: validate,
    visible: visible,
    recall: recall,
    whyHidden: whyHidden,
    closure: closure,
    fromNoesis: fromNoesis
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/epistemic-graph.js', { kind: 'engine', ver: VERSION });
  }
})();