/**
 * WorldAxis engines/social-encounter.js (v2.330.0)
 * 通用市井偶遇与动态视线相交引擎 (Universal Social Encounter & Line-of-Sight Intersection)
 *
 * 核心架构哲学（Genre-Neutral Architecture）：
 * 无论古代集市、现代商业街、修仙坊市、西幻冒险者公会大厅或废土集市，
 * 当不同阵营、身份或关系的具身实体在同一公共微观空间重叠时，
 * 必然因人群密度与感官敏锐度触发动态偶遇、目光相交与微观社交互动：
 *  1. 偶遇检测 (Encounter Check)：
 *     - 基于空间拥挤度 (crowdDensity 0..100) 与角色隐蔽性 (stealthRating 0..100)；
 *  2. 视线交汇与反应仲裁 (Glance & Micro-Reaction)：
 *     - 'gaze_lock'（彼此警觉对视、目光穿过人群定格）；
 *     - 'brush_past'（擦肩而过、衣袂相拂或轻微碰肩）；
 *     - 'avoidance'（低头拉紧斗篷/兜帽隐匿避开视线）；
 *     - 'overhear_fragment'（人潮喧嚣中捕捉到一句关键敏感谈资）；
 *  3. 联动 anti-omniscience 与 spatial-acoustics，真实且自然，绝不全知造假。
 */
'use strict';

(function () {
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  WA.engines = WA.engines || {};

  const VERSION = '2.330.0';

  const VALID_INTERACTIONS = Object.freeze([
    'gaze_lock',
    'brush_past',
    'avoidance',
    'overhear_fragment'
  ]);

  const MAX_HISTORY = 40;

  function _cleanStr(s, max) {
    if (typeof s !== 'string') return '';
    return s.trim().slice(0, max || 60);
  }

  function _clamp(num, min, max) {
    const n = Number(num);
    if (!Number.isFinite(n)) return min;
    return Math.max(min, Math.min(max, n));
  }

  /**
   * 评估两个角色在某地点的偶遇与视线相交
   * @param {string} placeId 发生微观地点
   * @param {object} actorA { actorId, name, stealth, perception, relationScore }
   * @param {object} actorB { actorId, name, stealth, perception, relationScore }
   * @param {object} envOpts { crowdDensity: 0..100, isRestrictedZone: boolean, backgroundNoiseDb: number }
   */
  function evaluateEncounter(placeId, actorA, actorB, envOpts) {
    const pid = _cleanStr(placeId);
    if (!pid) return { ok: false, reason: 'missing-place-id' };

    if (!actorA || !actorA.actorId) return { ok: false, reason: 'missing-actor-a' };
    if (!actorB || !actorB.actorId) return { ok: false, reason: 'missing-actor-b' };

    const aidA = _cleanStr(actorA.actorId);
    const aidB = _cleanStr(actorB.actorId);
    if (!aidA || !aidB) return { ok: false, reason: !aidA ? 'missing-actor-a' : 'missing-actor-b' };
    if (aidA === aidB) return { ok: false, reason: 'cannot-encounter-self' };

    envOpts = envOpts || {};
    if (envOpts.visit && getRecentEncounters(MAX_HISTORY).some(r=>r.visit===envOpts.visit && r.placeId===pid)) return {ok:true,encountered:false,reason:'same-visit'};
    const density = _clamp(Number(envOpts.crowdDensity != null ? envOpts.crowdDensity : 50), 0, 100);

    const stA = _clamp(Number(actorA.stealth || 0), 0, 100);
    const perA = _clamp(Number(actorA.perception || 50), 0, 100);
    const stB = _clamp(Number(actorB.stealth || 0), 0, 100);
    const perB = _clamp(Number(actorB.perception || 50), 0, 100);

    // 感知 vs 潜行判定
    // A 是否察觉到 B
    const aSpottedB = (perA + (density > 70 ? 10 : 0)) >= (stB + (density < 30 ? 20 : 0));
    // B 是否察觉到 A
    const bSpottedA = (perB + (density > 70 ? 10 : 0)) >= (stA + (density < 30 ? 20 : 0));

    let interactionType = 'avoidance';
    let narrativeBrief = '';
    const nameA = _cleanStr(actorA.name) || aidA;
    const nameB = _cleanStr(actorB.name) || aidB;

    if (!aSpottedB && !bSpottedA) {
      // 双方在人潮中彼此错过
      narrativeBrief = `${nameA} 与 ${nameB} 各自淹没在流动的人潮中，未曾察觉彼此的存在。`;
      return {
        ok: true,
        placeId: pid,
        actorA: aidA,
        actorB: aidB,
        encountered: false,
        interactionType: 'missed',
        narrativeBrief: narrativeBrief
      };
    }

    if (aSpottedB && bSpottedA) {
      // 双方同时察觉
      if (density >= 70) {
        interactionType = 'brush_past';
        narrativeBrief = `在熙攘拥挤的人流中，${nameA} 与 ${nameB} 擦肩而过，衣袂相拂间彼此眼神微凝。`;
      } else {
        interactionType = 'gaze_lock';
        narrativeBrief = `${nameA} 与 ${nameB} 的视线穿过空旷空隙瞬间交汇锁定，空气中弥漫着一瞬的审视与警觉。`;
      }
    } else if (aSpottedB && !bSpottedA) {
      // 仅 A 发现 B
      if (stA >= 50) {
        interactionType = 'avoidance';
        narrativeBrief = `${nameA} 率先瞥见 ${nameB}，迅速低头隐入阴影人群，避开了对方视线。`;
      } else {
        interactionType = 'overhear_fragment';
        narrativeBrief = `${nameA} 在人群侧方悄然注意到 ${nameB} 的身影，并捕捉到对方低语的断续只言片语。`;
      }
    } else {
      // 仅 B 发现 A
      if (stB >= 50) {
        interactionType = 'avoidance';
        narrativeBrief = `${nameB} 认出 ${nameA}，巧妙侧身隐入街角货架之后，未惊动对方。`;
      } else {
        interactionType = 'overhear_fragment';
        narrativeBrief = `${nameB} 在人流外围锁定了 ${nameA} 的行踪，暗中观察其去向。`;
      }
    }

    const record = {
      placeId: pid,
      actorA: aidA,
      actorB: aidB,
      encountered: true,
      interactionType: interactionType,
      narrativeBrief: narrativeBrief,
      timestamp: clockNow('social-encounter')
    };

    if (typeof WA.store?.transact !== 'function') return {ok:false, reason:'store-unavailable'};
    const tx = WA.store.transact(d => {
      if (!Array.isArray(d.socialEncounter?.rows)) d.socialEncounter = {rows: []};
      d.socialEncounter.rows.push(Object.assign({}, record, {nameA, nameB, ...(envOpts.visit ? {visit:envOpts.visit} : {}), round: d.evolution?.round || 0}));
      if (WA.evict) WA.evict.array(d.socialEncounter.rows, 'socialEncounter.rows');
      else d.socialEncounter.rows.splice(0, Math.max(0, d.socialEncounter.rows.length - MAX_HISTORY));
    });
    if (!tx?.ok) return {ok:false, reason:'store-unavailable'};

    return Object.assign({ ok: true }, record);
  }

  function getRecentEncounters(limit) {
    const l = Math.min(MAX_HISTORY, Math.max(1, Number(limit || 10)));
    const rows = WA.store?.get?.()?.socialEncounter?.rows;
    return Array.isArray(rows) ? rows.slice(-l).reverse().map(r => Object.assign({}, r)) : [];
  }

  function buildBlock(options) {
    const state = WA.store?.get?.(), now = state?.evolution?.round || 0;
    const viewer = options?.viewer, people = state?.people || {};
    let actor = 'player';
    if (viewer !== undefined && viewer !== 'player') {
      if (!viewer) return '';
      if (Object.prototype.hasOwnProperty.call(people, viewer)) actor = viewer;
      else {
        const ids = Object.keys(people).filter(id => people[id]?.name === viewer);
        if (ids.length !== 1) return '';
        actor = ids[0];
      }
    }
    const row = getRecentEncounters(MAX_HISTORY).find(r =>
      (r.actorA === 'player' || r.actorB === 'player') &&
      (r.actorA === actor || r.actorB === actor) &&
      (r.interactionType === 'gaze_lock' || r.interactionType === 'brush_past') &&
      Number.isInteger(r.round) && r.round <= now && now - r.round <= 1);
    if (!row) return '';
    const who = row.actorA === actor ? row.actorB : row.actorA;
    const name = who === 'player' ? '玩家' : people[who]?.name || (row.actorA === actor ? row.nameB : row.nameA) || who;
    const label = s => _cleanStr(s).replace(/[\r\n\t<>]/g, ' ');
    return (options?.heading === false ? '' : '【亲历偶遇】') + '你曾在' + label(row.placeId) + '与' + label(name) + (row.interactionType === 'brush_past' ? '擦肩而过。' : '目光相遇。');
  }

  /**
   * OPV16-6: 市井动线交汇视线阻断与盲区背刺仲裁 (Blindspot Stalking & Backstab Readiness)
   * 结合视线遮蔽物、人流掩护与前方 120 度视野锥角，仲裁暗中尾随与盲区接近
   */
  function checkBlindspot(stalkerId, targetId, opts) {
    if (!stalkerId || !targetId) {
      return { ok: false, error: 'missing_stalker_or_target' };
    }
    const opt = opts || {};
    const envNoise = typeof opt.environmentNoiseDb === 'number' ? opt.environmentNoiseDb : 45;
    const distanceMeters = typeof opt.distanceMeters === 'number' ? Math.max(0.1, opt.distanceMeters) : 5.0;
    const isBehind = opt.isBehindTarget !== false; // 默认处于目标后方 120 度盲区内
    const crowdDensity = typeof opt.crowdDensity === 'number' ? Math.max(0, opt.crowdDensity) : 1.0;

    // 负控制拦截：若目标身处空旷极度安静密室（noise <= 25dB 且 density == 0），背向接近必因足音被察觉，无法盲区潜行
    if (envNoise <= 25 && crowdDensity === 0 && distanceMeters < 5.0) {
      return {
        ok: true,
        stalkerId: stalkerId,
        targetId: targetId,
        stealthSuccess: false,
        backstabReady: false,
        spottedReason: 'Acoustic footsteps echoed in dead-silent empty room; stealth impossible.',
        detectionScore: 95
      };
    }

    // 负控制拦截：若非处于目标后方盲区（例如正面对视），直接暴露
    if (!isBehind) {
      return {
        ok: true,
        stalkerId: stalkerId,
        targetId: targetId,
        stealthSuccess: false,
        backstabReady: false,
        spottedReason: 'Direct line-of-sight exposure; not in blindspot.',
        detectionScore: 100
      };
    }

    // 潜行成功判定：噪音掩护与人流掩护
    const stealthRating = typeof opt.stalkerStealth === 'number' ? opt.stalkerStealth : 60;
    const targetPerception = typeof opt.targetPerception === 'number' ? opt.targetPerception : 50;

    const noiseBonus = Math.max(0, (envNoise - 40) * 0.5);
    const crowdBonus = crowdDensity * 10;
    const totalStealthScore = stealthRating + noiseBonus + crowdBonus;

    const stealthSuccess = totalStealthScore > targetPerception;
    const backstabReady = stealthSuccess && distanceMeters <= 1.5;

    return {
      ok: true,
      stalkerId: stalkerId,
      targetId: targetId,
      stealthSuccess: stealthSuccess,
      backstabReady: backstabReady,
      distanceMeters: distanceMeters,
      totalStealthScore: Math.round(totalStealthScore * 10) / 10,
      targetPerception: targetPerception,
      narrativeStatus: backstabReady
        ? 'Stalker closed in to 1m unnoticed; lethal backstab strike primed.'
        : (stealthSuccess ? 'Tailing closely in crowd blindspot.' : 'Target felt uneasy glance and looked back.')
    };
  }

  function resetAll() {
    if (getRecentEncounters(1).length) {
      const tx = WA.store.transact(d => { d.socialEncounter.rows = []; });
      if (!tx?.ok) return {ok:false, reason:'store-unavailable'};
    }
    return { ok: true, reset: true };
  }

  const engine = {
    version: VERSION,
    evaluateEncounter: evaluateEncounter,
    getRecentEncounters: getRecentEncounters,
    buildBlock: buildBlock,
    checkBlindspot: checkBlindspot,
    resetAll: resetAll,
    diagnose: function () {
      return {
        ok: true,
        recentEncounterCount: getRecentEncounters(MAX_HISTORY).length,
        version: VERSION
      };
    }
  };

  WA.engines.socialEncounter = engine;
  WA.socialEncounter = engine;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = engine;
  }
})();
