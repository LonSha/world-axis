/**
 * WorldAxis engines/scene-narrative.js (v2.231.0) — OP-8 场景与历史按因果讲清楚
 *
 * 核心职责：
 *   当前场景只呈现相关人物、地点、待处理变化和可采取行动。
 *   已结束事项给出「做了什么、付了什么、影响谁、留下什么」。
 *   历史可从一件物品、一个地点或一次决定追溯已证因果。
 *   场外变化经实际感知/传讯进入当前视角。
 *   将核心变化转成叙事条件，不要求正文输出仪表盘。
 *
 * 数据与接线：
 *   优先补 chronicle-view 字段映射和已结算来源链接。
 *   按可见性与当前场景聚合现有 buildBlock；完整状态不重复注入。
 *   beat 管节奏，不为制造高潮捏造后果。
 *   新场景读取实际状态，不复制上一场快照继续讲。
 *
 * 边界：
 *   1. 只读聚合：不改存档、不写 stat、不隐式写盘。
 *   2. 叙事化不得改变事实——只做「取来源字段 + 拼展示行」，不编描述。
 *   3. 场外秘密不泄露给主角：只呈现主角已感知或已收到的变化。
 *   4. 不复制上一场快照继续讲：每帧读取实际状态。
 *   5. 因果追溯只走已结算的 causal chains，不凭空推断。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  function clean(v, max) {
    return WA.inputGuard ? WA.inputGuard.text(v, max || 60) : String(v == null ? '' : v).slice(0, max || 60);
  }

  function num(v) {
    var n = Number(v);
    return (typeof n === 'number' && isFinite(n)) ? n : null;
  }

  function state() {
    return (WA.store && WA.store.get) ? (WA.store.get() || {}) : {};
  }

  var _stat = { scenes: 0, traces: 0, refused: 0, lastReason: '', faults: {} };
  function noteFault(code) { _stat.refused++; _stat.faults[code] = (_stat.faults[code] || 0) + 1; _stat.lastReason = code; }

  // null 表示确定不应入镜；空串表示档案没有地点，只能用于未指定地点的概览。
  function scenePosition(person, p) {
    var pos = WA.world && typeof WA.world.where === 'function' ? WA.world.where(person) : null;
    if (pos && pos.ok) {
      if (pos.inTransit || pos.reason === 'halted') return null;
      if (pos.arrived) return clean(pos.place, 60);
    }
    var status = clean(p.status || p.action, 30);
    if (status === 'traveling' || status === 'on_the_road' || status === 'transit') return null;
    return clean(p.location || p.place, 60);
  }

  function presentAt(people, place) {
    var names = [], keys = Object.keys(people || {});
    for (var i = 0; i < keys.length && names.length < 8; i++) {
      var p = people[keys[i]];
      if (!p) continue;
      var name = clean(p.name || keys[i].replace(/^p_/, ''), 60);
      var loc = scenePosition(name, p);
      if (loc !== null && (!place || loc === place)) names.push(clean(name, 40));
    }
    return names;
  }

  /**
   * 当前场景摘要：按实际状态聚合相关人物、地点、待处理变化和可采取行动。
   * 不复制上一场快照，每帧实时读取。
   * 严格按真实物理地点过滤在场人，途中旅行人员不冒充在场。
   */
  function currentScene(opts) {
    var o = opts || {};
    var s = state();
    // 场景标签（story label）
    var label = '';
    if (WA.playtime && typeof WA.playtime.story === 'function') {
      try { var sr = WA.playtime.story(); if (sr && sr.ok) label = sr.label || ''; } catch (e) {}
    }
    if (!label && s.clock) label = clean(s.clock.label, 40);

    // 当前地点：优先入参，次从 region 取
    var place = clean(o.place || (s.region && s.region.currentPlace) || '', 60);

    var present = presentAt(s.people, place);

    // 待处理变化：从 causal chains 取 pending/delayed
    var viewer = clean(o.who || o.viewer, 40);
    var pending = [];
    var chains = ((s.causal || {}).chains) || [];
    if (Array.isArray(chains)) {
      pending = chains.filter(function (c) {
        if (!c) return false;
        var st = clean(c.stage || c.status, 20);
        if (st !== 'pending' && st !== 'delayed') return false;
        // 若有明确观察者，只呈现与该人相关或发生在当前地点的变化
        if (viewer) {
          var aff = Array.isArray(c.affected) ? c.affected : (c.who ? [c.who] : []);
          var isRelated = aff.indexOf(viewer) >= 0 || aff.indexOf('p_' + viewer) >= 0;
          var isAtPlace = place && c.place && clean(c.place, 60) === place;
          if (!isRelated && !isAtPlace && !c.public) return false;
        }
        return true;
      }).map(function (c) {
        return {
          id: clean(c.id, 40),
          title: clean(c.title || c.key || c.id, 60),
          stage: clean(c.stage || c.status, 20),
          summary: clean(c.summary || c.note || '', 80)
        };
      }).slice(0, 6);
    }

    // 可采取行动：从 actionDesk 取可用路由
    var availableActions = [];
    if (WA.actionDesk && typeof WA.actionDesk.diagnose === 'function') {
      try {
        var diag = WA.actionDesk.diagnose();
        if (diag && Array.isArray(diag.routes)) {
          availableActions = diag.routes.slice(0, 12);
        }
      } catch (e) {}
    }

    _stat.scenes++;
    return {
      ok: true,
      storyLabel: label,
      place: place,
      present: present,
      pendingChanges: pending,
      availableActions: availableActions,
      note: '本帧按实际状态聚合，不复制上一场快照；场外秘密不泄露'
    };
  }

  /**
   * 已结束事项的「做了什么、付了什么、影响谁、留下什么」。
   * 从 chronicle 归档和 causal 已结算链提取。
   */
  function resolvedSummary(opts) {
    var o = opts || {};
    var s = state();
    var rows = [];

    // 已结算的 causal chains
    var chains = ((s.causal || {}).chains) || [];
    if (Array.isArray(chains)) {
      chains.forEach(function (c) {
        if (!c) return;
        var st = clean(c.stage || c.status, 20);
        if (st === 'settled' || st === 'terminal' || st === 'resolved' || st === 'closed') {
          rows.push({
            ref: 'cau:' + clean(c.id, 40),
            title: clean(c.title || c.key || c.id, 60),
            whatWasDone: clean(c.action || c.summary || '', 80),
            whatWasPaid: clean(c.cost || c.penalty || '', 60),
            affectedWhom: Array.isArray(c.affected) ? c.affected.slice(0, 4) : (c.who ? [clean(c.who, 40)] : []),
            whatRemained: clean(c.immediate || c.note || c.consequence || '', 80),
            at: num(c.at) || num(c.settledAt) || 0,
            source: 'causal'
          });
        }
      });
    }

    // 已结束的 chronicle 条目
    var chron = Array.isArray(s.chronicle) ? s.chronicle : [];
    chron.forEach(function (c) {
      if (!c || typeof c !== 'object') return;
      if (clean(c.visibility, 20) === 'hidden') return;
      var kind = clean(c.kind, 20);
      if (kind === 'resolved' || kind === 'completed' || kind === 'finished' || kind === 'settled') {
        rows.push({
          ref: clean(c.id, 40) || ('chr:' + rows.length),
          title: clean(c.title, 80),
          whatWasDone: clean(c.summary || c.desc || '', 80),
          whatWasPaid: clean(c.cost || '', 60),
          affectedWhom: Array.isArray(c.refs) ? c.refs.slice(0, 4) : [],
          whatRemained: clean(c.note || c.consequence || '', 80),
          at: num(c.at) || 0,
          source: 'chronicle'
        });
      }
    });

    // 按时间排序
    rows.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    var limit = num(o.limit) || 12;
    var capped = rows.length > limit;
    return {
      ok: true,
      rows: capped ? rows.slice(-limit) : rows,
      count: Math.min(rows.length, limit),
      total: rows.length,
      capped: capped,
      note: '已结束事项按已结算来源聚合；来源缺失者如实标注，不编描述'
    };
  }

  /**
   * 从一个起点（物品/地点/决定）追溯已证因果链。
   * 走已结算的 causal chains 与关联的真实设施、生产、共同体履约记录，不凭空推断。
   */
  function traceFrom(seed, opts) {
    var key = clean(seed, 60);
    if (!key) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    var s = state();
    var matched = [];

    // 1. 优先检索因果链（causal chains）
    var chains = ((s.causal || {}).chains) || [];
    if (Array.isArray(chains)) {
      chains.forEach(function (c) {
        if (!c) return;
        var title = clean(c.title || c.key || c.id, 60);
        var id = clean(c.id, 40);
        var refs = Array.isArray(c.refs) ? c.refs : [];
        if (id.indexOf(key) >= 0 || title.indexOf(key) >= 0 || refs.indexOf(key) >= 0) {
          matched.push({
            ref: 'cau:' + id,
            title: title,
            stage: clean(c.stage || c.status, 20),
            summary: clean(c.summary || c.note || '', 80),
            action: clean(c.action || '', 60),
            immediate: clean(c.immediate || c.consequence || '', 80),
            refs: refs.slice(0, 4),
            at: num(c.at) || num(c.settledAt) || 0,
            settled: (clean(c.stage || c.status, 20) === 'settled' || clean(c.stage || c.status, 20) === 'terminal'),
            source: 'causal'
          });
        }
      });
    }

    // 2. 跨模块业务实体真实因果追溯
    // 设施 (serviceNetwork)
    if (s.serviceNetwork && Array.isArray(s.serviceNetwork.facilities)) {
      s.serviceNetwork.facilities.forEach(function (fac) {
        if (!fac) return;
        if (fac.id === key || fac.name === key || (fac.id && fac.id.indexOf(key) >= 0)) {
          matched.push({
            ref: 'fac:' + fac.id,
            title: '设施: ' + fac.name,
            stage: fac.status,
            summary: '状态: ' + fac.status + ', 负载: ' + fac.load + '/' + fac.capacity,
            action: fac.status === 'operational' ? '正常运营' : '维护/降级',
            immediate: fac.status === 'degraded' ? '服务降级容量折半' : '已恢复服务',
            refs: [fac.placeId],
            at: fac.lastMaintained || fac.createdAt || 0,
            settled: fac.status === 'operational',
            source: 'serviceNetwork'
          });
        }
      });
    }

    // 工单 (production)
    if (s.production && Array.isArray(s.production.orders)) {
      s.production.orders.forEach(function (ord) {
        if (!ord) return;
        if (ord.id === key || ord.name === key || (ord.id && ord.id.indexOf(key) >= 0)) {
          matched.push({
            ref: 'ord:' + ord.id,
            title: '工单: ' + (ord.recipe || ord.id),
            stage: ord.status,
            summary: '进度: ' + ord.progress + '/' + ord.days + ', 待交: ' + ord.qty,
            action: ord.status === 'completed' ? '交付完结' : '在产推进',
            immediate: ord.deferred ? '曾发生延期' : '按期交付',
            refs: [ord.who, ord.place],
            at: ord.updatedAt || ord.createdAt || 0,
            settled: ord.status === 'completed' || ord.status === 'delivered',
            source: 'production'
          });
        }
      });
    }

    matched.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    _stat.traces++;
    return {
      ok: true,
      seed: key,
      traces: matched,
      count: matched.length,
      note: '追溯只走已记录的因果链，不凭空推断；未结算的链如实标注 settled=false'
    };
  }

  function latestReceipt(inbox, eventId) {
    var latest = null, latestAt = -Infinity;
    for (var m of inbox) {
      if (!m || m.delivered === false || (m.ref || m.topic || m.id) !== eventId) continue;
      var accepted = ['delivered', 'received', 'read'];
      if ((m.stage && !accepted.includes(m.stage)) || (m.status && !accepted.includes(m.status))) continue;
      // 旧回执只记 at；同刻或都缺时间时，后登记的记录优先。
      var at = num(m.receivedAt ?? m.at ?? -Infinity) ?? -Infinity;
      if (at >= latestAt) { latest = m; latestAt = at; }
    }
    return latest && { ref: clean(eventId, 40), basis: 'inbox', title: clean(latest.title || '收到传讯', 60),
      summary: clean(latest.text || latest.summary, 80), at: Number.isFinite(latestAt) ? latestAt : 0 };
  }

  /**
   * 场外变化经实际感知/传讯进入当前视角。
   * 严格保护局部知情：只呈现主角已目击或通过信使/回执已获知的场外变化，不泄露远方秘密。
   */
  function perceivedHorizon(who, opts) {
    var person = clean(who, 40);
    var o = opts || {};
    var s = state();
    var isAllKnowing = o.allKnowing === true;

    // 从 noesis state 取该人物已感知的事实
    var items = [];
    var noe = s.noesis || {};
    var people = noe.people || {};
    var pdata = people[person] || {};
    var facts = pdata.facts || {};
    var fkeys = person ? Object.keys(facts).filter(function (key) {
      var f = facts[key];
      return f && typeof f === 'object' && f.known !== false;
    }).slice(0, 8) : [];
    items = fkeys.map(function (fk) {
      var f = facts[fk] || {};
      return {
        factId: clean(fk, 40),
        summary: clean(f.summary || f.text || '', 80),
        certainty: clean(f.certainty || (f.known ? 'known' : ''), 20),
        receivedAt: num(f.at) || num(f.receivedAt) || 0
      };
    });

    // 从 chronicle 取 horizon（远方）事件
    var chron = Array.isArray(s.chronicle) ? s.chronicle : [];
    var pRecord = s.people ? (s.people['p_' + person] || s.people[person]) : null;

    var inbox = pRecord && Array.isArray(pRecord.inbox) ? pRecord.inbox : [];
    var horizon = [];
    for (var i = 0; i < chron.length && horizon.length < 4; i++) {
      var c = chron[i];
      if (!c || !c.horizon || clean(c.visibility, 20) === 'hidden') continue;
      var witnessed = person && Array.isArray(c.witnesses) &&
        (c.witnesses.indexOf(person) >= 0 || c.witnesses.indexOf('p_' + person) >= 0);
      if (isAllKnowing) {
        horizon.push({ ref: clean(c.id, 40), basis: 'author',
          title: clean(c.title, 60), summary: clean(c.summary || c.desc, 80), at: num(c.at) || 0 });
        continue;
      }
      // 收件人名单和 refs 不证明到达；同名标题和缺失的 id 都不能关联两份记录。
      if (!person) continue;
      var hasId = typeof c.id === 'string' && !!c.id.trim();
      var receipt = hasId && latestReceipt(inbox, c.id);
      var view = hasId && WA.epistemicView && WA.epistemicView.buildView(person, c.id, { registeredOnly: true });
      if (view && view.summary) {
        var firsthand = witnessed && view.source === 'witnessed';
        var held = { ref: clean(c.id, 40), basis: firsthand ? 'witness' : 'belief',
          title: firsthand ? '本人目击' : '本人所持版本', summary: clean(view.summary, 100),
          source: clean(view.source, 30), certainty: clean(view.certainty, 20), at: num(view.at) || 0 };
        if (receipt) held.receipt = receipt;
        horizon.push(held);
        continue;
      }
      // 单有目击名单只证明目击过，不证明看见了纪事里的每个细节。
      var witnessOnly = witnessed && { ref: clean(c.id, 40), basis: 'witness', title: '目击细节未记录', summary: '', at: num(c.at) || 0 };
      if (!hasId) { if (witnessOnly) horizon.push(witnessOnly); continue; }
      var fact = Object.prototype.hasOwnProperty.call(facts, c.id) && facts[c.id];
      if (receipt) {
        horizon.push(receipt);
      } else if (fact && typeof fact === 'object' && fact.known !== false && (fact.summary || fact.text)) {
        horizon.push({ ref: clean(c.id, 40), basis: 'fact', title: clean(fact.title || '已知线索', 60),
          summary: clean(fact.summary || fact.text, 80), at: num(fact.receivedAt) || num(fact.at) || 0 });
      } else if (witnessOnly) horizon.push(witnessOnly);
    }
    return {
      ok: true,
      who: person,
      isAllKnowing: isAllKnowing,
      perceivedItems: items,
      horizonEvents: horizon,
      note: '场外变化只经实际感知/传讯进入视角；未收到的消息不出现'
    };
  }

  /**
   * OPV3-1: 世界情境投影
   * 只读聚合：当前人物、地点、时段、在场人、可见变化、临近承诺、可用行动、阻塞行动。
   * 无状态持久化，纯只读投影；无待办时给出 nothing_to_do 明确标识。
   */
  /**
   * 场景历史因果回声反查（OPV3-8）：历史在当下被消费，反事实不进真历史，非可知视角过滤
   */
  function traceCausalEchoes(placeId, viewer, opts) {
    var pid = clean(placeId, 60);
    var who = clean(viewer, 40);
    var o = opts || {};
    var s = state();
    var echoes = [];

    function viewerKnowsTopic(viewerName, topicId) {
      if (!viewerName || !topicId) return false;
      if (WA.epistemicView && typeof WA.epistemicView.buildView === 'function') {
        var bv = WA.epistemicView.buildView(viewerName, topicId);
        if (bv && bv.known) return true;
      }
      return false;
    }

    // 1. 生产施工事故回声
    var incidents = ((s.aftermathImpact || {}).incidents) || [];
    incidents.forEach(function (inc) {
      if (!inc) return;
      if (pid && inc.placeId && inc.placeId !== pid) return;
      // 视角过滤：当事人或有认知记录者方可知
      if (who) {
        var isParty = (inc.faultParty === who || inc.operator === who || inc.supervisor === who || inc.injuredPerson === who);
        var knows = isParty;
        if (!knows && (viewerKnowsTopic(who, 'incident_' + inc.id) || viewerKnowsTopic(who, inc.id))) {
          knows = true;
        }
        if (!knows) return; // 秘密/局外事故绝不透传
      }
      echoes.push({
        id: inc.id,
        kind: 'incident',
        summary: (inc.faultParty || '有人') + '因' + (inc.faultDegree === 'reckless_command' ? '强令带病作业' : '操作失误') + '导致设施断轴损坏',
        who: inc.faultParty,
        status: inc.status,
        impactOnNow: inc.status === 'unsettled' ? '责任赔偿尚未结清，人际关系高度紧张' : '已完成物资代偿和解，但过失留痕',
        at: inc.createdAt
      });
    });

    // 2. 承诺与违约回声
    var promises = ((s.customLax || {}).promises) || [];
    promises.forEach(function (p) {
      if (!p) return;
      if (who) {
        var isParty = (p.promiser === who || p.beneficiary === who);
        var knows = isParty;
        if (!knows && viewerKnowsTopic(who, 'promise_' + p.id)) {
          knows = true;
        }
        if (!knows) return;
      }
      if (p.status === 'defaulted' || p.status === 'remedied') {
        echoes.push({
          id: p.id,
          kind: 'promise',
          summary: p.promiser + '对' + p.beneficiary + '违背「' + p.subject + '」的约定',
          who: p.promiser,
          status: p.status,
          impactOnNow: p.status === 'defaulted' ? '信任污点未除，履约声望折损' : '虽经加倍赔偿弥补，历史违约事实不可磨灭',
          at: p.defaultedAt || p.createdAt
        });
      }
    });

    // 3. 设施抢修与修缮回声
    var facs = ((s.serviceNetwork || {}).facilities) || [];
    facs.forEach(function (f) {
      if (!f || (pid && f.placeId !== pid)) return;
      var rLog = Array.isArray(f.repairLog) ? f.repairLog : [];
      rLog.forEach(function (rl) {
        if (!rl) return;
        if (who && rl.worker !== who && !viewerKnowsTopic(who, 'repair_' + f.id)) {
          return;
        }
        echoes.push({
          id: 'rep_' + f.id + '_' + rl.at,
          kind: 'repair',
          summary: rl.worker + '投入物料修复了「' + f.name + '」',
          who: rl.worker,
          status: 'completed',
          impactOnNow: '设施已恢复运转能力，历史修缮物料已真实消耗',
          at: rl.at
        });
      });
    });

    // 4. 连锁冲击与供应链波动回声 (EXV3-8)
    var chains = ((s.aftermathImpact || {}).cascadingChains) || [];
    chains.forEach(function (c) {
      if (!c) return;
      var hitNode = (c.nodes || []).filter(function (n) { return n && n.placeId === pid; })[0];
      if (!hitNode) return;
      var shockSummary = '受「' + c.sourcePlaceId + '」事故波及，本地面临' + (hitNode.impactType === 'supply_break' ? '供应链断供' : '物流阻滞');
      if (hitNode.intervened) {
        shockSummary += '（已采取' + (hitNode.interventionAction === 'containment' ? '行政隔离' : '紧急调配') + '）';
      }
      echoes.push({
        id: 'shock_' + c.id + '_' + hitNode.index,
        kind: 'cascading_shock',
        summary: shockSummary,
        who: hitNode.intervenedBy || 'local_depot',
        status: hitNode.status,
        impactOnNow: hitNode.status === 'contained' ? '冲击已被成功隔离阻断' : (hitNode.status === 'mitigated' ? '紧急储备平抑了短缺' : '物资供应紧张，物价高企'),
        at: c.createdAt
      });
    });

    // 5. 群体社会记忆与争议回声 (EXV3-7)
    var claims = ((s.socialLegacy || {}).claims) || [];
    claims.forEach(function (clm) {
      if (!clm) return;
      if (who && clm.targetWho !== who && clm.claimant !== who && !viewerKnowsTopic(who, 'claim_' + clm.id)) {
        return;
      }
      echoes.push({
        id: clm.id,
        kind: 'social_claim',
        summary: clm.claimant + '主张：「' + clm.text + '」',
        who: clm.targetWho || clm.claimant,
        status: clm.stance,
        impactOnNow: clm.stance === 'misunderstanding' ? '坊间存有误解，合作门槛抬高' : (clm.stance === 'clarified' ? '当事人已当众出示证据澄清' : '公认好评，享有信任加成'),
        at: clm.createdAt
      });
    });

    return echoes.slice(0, 10);
  }

  function situation(opts) {
    var o = opts || {};
    var s = state();
    var viewer = clean(o.who || o.viewer, 40);
    var viewerRecord = s.people && viewer && s.people['p_' + viewer];
    var place = clean(o.place || (s.region && s.region.currentPlace) || (viewerRecord && scenePosition(viewerRecord.name || viewer, viewerRecord)) || '', 60);
    var present = presentAt(s.people, place);

    // 2. 可见变化
    var visibleChanges = [];
    var chains = ((s.causal || {}).chains) || [];
    if (Array.isArray(chains)) {
      visibleChanges = chains.filter(function (c) {
        if (!c) return false;
        var st = clean(c.stage || c.status, 20);
        if (st !== 'pending' && st !== 'delayed') return false;
        if (viewer) {
          var aff = Array.isArray(c.affected) ? c.affected : (c.who ? [c.who] : []);
          var isRelated = aff.indexOf(viewer) >= 0 || aff.indexOf('p_' + viewer) >= 0;
          var isAtPlace = place && c.place && clean(c.place, 60) === place;
          if (!isRelated && !isAtPlace && !c.public) return false;
        }
        return true;
      }).map(function (c) {
        return {
          id: clean(c.id, 40),
          title: clean(c.title || c.key || c.id, 60),
          stage: clean(c.stage || c.status, 20),
          summary: clean(c.summary || c.note || '', 80)
        };
      }).slice(0, 6);
    }

    // 3. 临近承诺与待办
    var approachingPromises = [];
    if (WA.pendingCenter && typeof WA.pendingCenter.items === 'function') {
      try {
        var piRes = WA.pendingCenter.items({ limit: 8 });
        if (piRes && piRes.ok && Array.isArray(piRes.rows)) {
          approachingPromises = piRes.rows.filter(function (r) {
            if (!r) return false;
            if (viewer && r.who && clean(r.who, 40) !== viewer) return false;
            return true;
          }).map(function (r) {
            return {
              id: clean(r.id, 40),
              source: clean(r.source, 30),
              title: clean(r.title || r.label || r.id, 60),
              deadline: num(r.deadline) || num(r.day) || null,
              status: clean(r.status, 20)
            };
          }).slice(0, 6);
        }
      } catch (e) {}
    }

    // 4. 可用行动与被阻塞行动（消费 actionDesk.board）
    var availableActions = [];
    var blockedActions = [];
    if (WA.actionDesk && typeof WA.actionDesk.board === 'function') {
      try {
        var bRes = WA.actionDesk.board({ person: viewer, place: place });
        if (bRes && bRes.ok && Array.isArray(bRes.rows)) {
          bRes.rows.forEach(function (rw) {
            if (!rw) return;
            var item = {
              id: clean(rw.id, 60),
              kind: clean(rw.kind || rw.owner, 30),
              label: clean(rw.label, 60),
              state: clean(rw.state, 20),
              why: clean(rw.why, 120),
              owner: clean(rw.owner || rw.kind, 30)
            };
            if (rw.state === 'ready') {
              availableActions.push(item);
            } else {
              blockedActions.push(item);
            }
          });
        }
      } catch (e) {}
    }

    // 5. 具名公共工程（Joint Projects）
    var jointProjects = [];
    if (s.coop && s.coop.projects && typeof s.coop.projects === 'object') {
      var pKeys = Object.keys(s.coop.projects);
      for (var pki = 0; pki < pKeys.length; pki++) {
        var pj = s.coop.projects[pKeys[pki]];
        if (!pj) continue;
        var pPlace = clean(pj.region || pj.place, 60);
        var isLocal = !place || !pPlace || pPlace === place;
        var isParticipant = viewer && Array.isArray(pj.participants) && pj.participants.indexOf(viewer) >= 0;
        if (isLocal || isParticipant) {
          jointProjects.push({
            id: pj.id,
            title: pj.title,
            status: pj.status,
            progress: pj.progress || 0,
            downgraded: !!pj.downgraded,
            absenceAlert: pj.status === 'suspended' ? '停工待援：存在缺席或争议' : null,
            workorderId: pj.workorderId || null
          });
        }
      }
    }

    // 6. 空闲状态判据
    var hasActiveProjects = jointProjects.some(function (p) { return p.status === 'active' || p.status === 'suspended'; });
    var isIdle = (availableActions.length === 0 && approachingPromises.length === 0 && visibleChanges.length === 0 && !hasActiveProjects);
    var idleStatus = isIdle ? 'nothing_to_do' : 'active';
    var idleText = isIdle ? '此处风平浪静，暂无紧急待办或即刻行动' : '场景中有正在展开的事件、工程或待办行动';

    // 7. OPV5-7: 空间微气候与情境感知
    var microclimate = null;
    if (WA.weather && typeof WA.weather.getMicroclimate === 'function') {
      try {
        var mcRes = WA.weather.getMicroclimate(place, { indoor: o.indoor, terrain: o.terrain });
        if (mcRes && mcRes.ok) microclimate = mcRes;
      } catch (e) {}
    }

    _stat.scenes++;
    return {
      ok: true,
      isProjection: true,
      viewer: viewer,
      place: place,
      present: present,
      visibleChanges: visibleChanges,
      approachingPromises: approachingPromises,
      availableActions: availableActions,
      blockedActions: blockedActions,
      jointProjects: jointProjects,
      sceneEchoes: traceCausalEchoes(place, viewer, o),
      microclimate: microclimate,
      idleStatus: idleStatus,
      idleText: idleText,
      hasPending: !isIdle,
      note: '情境投影纯只读，无世界状态持久化；切换场景实时更新'
    };
  }

  // 同类只选一项。相同优先级取最后登记的一项，不依赖读取次数轮换。
  function pickSceneRow(rows, rank) {
    let best = null, score = 0;
    for (const row of (Array.isArray(rows) ? rows : [])) {
      const n = row && rank(row);
      if (n > 0 && n >= score) { best = row; score = n; }
    }
    return best;
  }

  function dailySceneLines(s, viewer, present, local) {
    const lines = [], mutual = (a, b) => a !== b && present.has(a) && present.has(b) && (a === viewer || b === viewer);
    const care = pickSceneRow(s.careChain?.commitments, c => local(c.placeId) && mutual(c.caregiver, c.ward) &&
      (c.status === 'delayed' || c.status === 'breached' ? 2 : c.status === 'active' ? 1 : 0));
    if (care) {
      const delayed = care.status === 'delayed' || care.status === 'breached';
      // 转介至机构不等于原经手人又在值班；只认最后一笔同一承诺的具名交接。
      const history = Array.isArray(care.referralHistory) ? care.referralHistory : [];
      const ref = history.length && Array.isArray(s.careChain.referrals) && s.careChain.referrals.find(r => r && r.id === history[history.length - 1] && r.commitmentId === care.id);
      if (!history.length || (ref && ref.toCaregiver === care.caregiver)) {
        const delay = delayed && Number.isSafeInteger(care.delaysCount) && care.delaysCount > 0 ? '，照护已延误' + care.delaysCount + '次' : '';
        lines.push(clean(care.caregiver, 40) + (ref ? '接手了' : '约定照看') + clean(care.ward, 40) + (ref ? '的照护' : '') + delay + (care.status === 'breached' ? '，约定已失约' : '') + '。');
      }
    }
    const job = pickSceneRow(s.production?.jobs, j => local(j.place) && j.recipe &&
      (j.by === viewer || j.supervisedBy === viewer || (Array.isArray(j.crew) && j.crew.some(c => c && c.who === viewer))) &&
      (j.status === 'paused' ? 3 : j.status === 'running' ? 2 : j.status === 'done' ? 1 : 0));
    if (job) {
      const progress = Number.isSafeInteger(job.done) && Number.isSafeInteger(job.days) && job.days > 0 && job.done >= 0 && job.done <= job.days ? '，' + job.days + '天工期已做' + job.done + '天' : '';
      const phase = job.status === 'paused' ? (job.pausedReason === 'short-input' ? '因缺料停工' : '暂时停工') : job.status === 'done' ? '工序已完' : '仍在做';
      lines.push('经手的「' + clean(job.recipe, 44) + '」' + phase + progress + '。');
    }
    const guarantee = pickSceneRow(s.customLax?.guarantees, g => g.guarantor === viewer && g.debtor && g.creditor && (present.has(g.debtor) || present.has(g.creditor)) && Number.isFinite(g.maxLiability) && g.maxLiability > 0 && (g.status === 'claimed' ? 2 : g.status === 'active' ? 1 : 0));
    if (guarantee) {
      const g = guarantee, claim = g.status === 'claimed' && Number.isFinite(g.claimedAmount) && g.claimedAmount >= 0 && g.claimedAmount <= g.maxLiability ? '；已被索赔' + g.claimedAmount : '';
      lines.push('曾为' + clean(g.debtor, 40) + '向' + clean(g.creditor, 40) + '作保，上限' + g.maxLiability + claim + '。');
    }
    const favor = pickSceneRow(s.customLax?.favors, f => mutual(f.fromWho, f.toWho) && f.task && ['active','fulfilled','breached'].includes(f.status) ? 1 : 0);
    if (favor) {
      // 期待是施助人的态度，不是受助人的承诺。双方都可记得当时实际做的事。
      const expectation = favor.fromWho === viewer && favor.status === 'active' ? (favor.expectation === false ? '，当时不图回报' : favor.expectation === true ? '，当时盼着以后有人搭把手' : '') : '';
      lines.push(clean(favor.fromWho, 40) + '曾帮' + clean(favor.toWho, 40) + '做过「' + clean(favor.task, 48) + '」' + expectation + '。');
    }
    return lines;
  }

  function livelihoodLines(s, viewer, present, local, vis) {
    const rows = r => Array.isArray(r) ? r : [];
    const text = v => typeof v === 'string' && v.trim() ? clean(v, 36) : '';
    const localLines = [], personal = [];
    // 重逢时只取个人合同；同名组织、代收人不等于签约人。
    const c = vis.commission !== false && pickSceneRow(s.commission?.contracts, c =>
      c.principalKind === 'person' && c.agentKind === 'person' && c.principal !== c.agent &&
      (viewer === c.principal || viewer === c.agent) && present.has(c.principal) && present.has(c.agent) && text(c.title) &&
      ['active', 'completed'].includes(c.status) && Number.isSafeInteger(c.currentStage) && c.currentStage >= 0 && c.currentStage < rows(c.stages).length ? 1 : 0);
    if (c) {
      const stage = c.stages[c.currentStage], prev = c.stages[c.currentStage - 1];
      const verified = r => r && r.status === 'done' && text(r.receiptId) && text(r.label);
      const prefix = '「' + text(c.title) + '」：';
      if (c.status === 'active' && stage?.status === 'active' && text(stage.label)) localLines.push(prefix + (verified(prev) ? '「' + text(prev.label) + '」已有回执，' : '') + '眼下要办「' + text(stage.label) + '」。');
      if (c.status === 'completed' && verified(stage)) localLines.push(prefix + '末段「' + text(stage.label) + '」已有回执。');
    }
    let trade = null, seller = '';
    if (vis.stall !== false) for (const stall of rows(s.stalls?.rows)) {
      if (!stall || !local(stall.place) || !text(stall.owner)) continue;
      for (const r of rows(stall.ledger)) if (r && (r.buyer === viewer || stall.owner === viewer && !stall.away) && text(r.buyer) && text(r.resource) && Number.isFinite(r.qty) && r.qty > 0 && Number.isFinite(r.at) && (!trade || r.at >= trade.at)) { trade = r; seller = stall.owner; }
    }
    if (trade) {
      const buyer = trade.buyer === viewer, amount = buyer ? trade.total : trade.sellerNet;
      const money = Number.isFinite(amount) && amount >= 0 && text(trade.currency) ? (buyer ? '，实付' : '，税后入账') + amount + text(trade.currency) : '';
      localLines.push((buyer ? '曾从' + text(seller) + '的摊上买了' : '摊账记着' + text(trade.buyer) + '买走了') + text(trade.resource) + '×' + trade.qty + money + '。');
    }
    const v = vis.survey !== false && pickSceneRow(s.survey?.views, v => v.who === viewer && local(v.place) && ['heard','confirmed'].includes(v.know) ? 1 : 0);
    if (v) localLines.push(v.know === 'heard' ? '此地有过耳闻，勘察簿还没有本人的确认。' : '勘察簿上，此地已有本人确认的记录。');
    const p = vis.research !== false && pickSceneRow(s.research?.projects, p => p.by === viewer && text(p.hypothesis) && ['hypothesis','experimenting','failed','confirmed'].includes(p.status) ? 1 : 0);
    if (p) {
      const clue = rows(p.clues).find(k => k && !k.from && k.kind === 'prerequisite-missing' && rows(k.missing).some(text));
      const phase = Number.isSafeInteger(p.phase) && Number.isSafeInteger(p.phases) && p.phase > 0 && p.phase < p.phases ? '，已做完' + p.phases + '步中的' + p.phase + '步' : '';
      const inherited = rows(p.clues).some(k => k && text(k.from));
      const result = p.status === 'confirmed' && text(p.id) && rows(s.research.discoveries).some(d => d && d.projectId === p.id && d.by === viewer && d.result === p.result) && text(p.result);
      let fact = p.status === 'failed' ? '试验未成' + (clue ? '，当时缺「' + text(clue.missing.find(text)) + '」' : '') : p.status === 'confirmed' ? '试验已验证' + (result ? '，所得是「' + result + '」' : '') : (inherited ? '带着上次留下的线索再试' : p.status === 'experimenting' ? '正在试验' : '还只是假设') + phase;
      personal.push('「' + text(p.hypothesis) + '」' + fact + '。');
    }
    const t = pickSceneRow(s.training?.rows, t => t.who === viewer && text(t.ability) && ['points','stage'].includes(t.mode) && Number.isSafeInteger(t.sessions) && t.sessions > 0 ? 1 : 0);
    if (t) {
      const ab = rows(s.training.abilities).find(a => a && a.name === t.ability && a.mode === t.mode);
      const name = t.mode === 'stage' && Number.isSafeInteger(t.stage) && text(rows(ab?.stageNames)[t.stage]);
      personal.push('「' + text(t.ability) + '」实练过' + t.sessions + '次' + (name ? '，练到「' + name + '」' : '') + '。');
    }
    return { localLines, personal };
  }

  function encounterMemory(viewer, visibility) {
    const s = state(), place = s.region && s.region.currentPlace;
    if (!viewer || !place || visibility?.memory === false) return '';
    const present = new Set(Object.values(s.people || {}).filter(p => p && p.name && scenePosition(p.name, p) === place).map(p => p.name));
    if (!present.has(viewer)) return '';
    const lines = [], prior = new Map(), labels = { fulfilled: '履约', defaulted: '失约', remedied: '失约后已补偿' };
    let pair = null;
    // 承诺按登记顺序追加，只对照同一对在场当事人的两份约定。
    for (const p of (Array.isArray(s.customLax?.promises) ? s.customLax.promises : [])) {
      if (!p || !p.subject || p.promiser === p.beneficiary) continue;
      const other = p.promiser === viewer ? p.beneficiary : p.beneficiary === viewer ? p.promiser : '';
      if (!present.has(other)) continue;
      if (Object.prototype.hasOwnProperty.call(labels, p.status)) prior.set(other, p);
      else if (p.status === 'active' && prior.has(other)) pair = [prior.get(other), p];
    }
    if (pair) {
      const [a, b] = pair;
      lines.push(clean(a.promiser, 40) + '曾答应' + clean(a.beneficiary, 40) + '「' + clean(a.subject, 44) + '」（' + labels[a.status] + '）；这次是' + clean(b.promiser, 40) + '答应' + clean(b.beneficiary, 40) + '「' + clean(b.subject, 44) + '」。');
    }
    const sites = Array.isArray(s.region.places) ? s.region.places.filter(x => x && x.name === place) : [];
    const siteId = sites.length === 1 ? sites[0].id : null;
    let recent = null, facility = '';
    for (const f of (Array.isArray(s.serviceNetwork?.facilities) ? s.serviceNetwork.facilities : [])) {
      if (!f || !f.name || !f.placeId || (f.placeId !== place && f.placeId !== siteId) || !Array.isArray(f.repairLog)) continue;
      for (const r of f.repairLog) if (r && r.worker === viewer && (!recent || Number(r.at || 0) >= Number(recent.at || 0))) { recent = r; facility = f.name; }
    }
    if (recent) {
      const costs = Object.entries(recent.materials || {}).filter(([k, n]) => k && Number.isFinite(n) && n > 0).slice(0, 2);
      lines.push(clean(viewer, 40) + '亲手修过' + clean(facility, 48) + (costs.length ? '，用过' + costs.map(([k, n]) => clean(k, 18) + '×' + n).join('、') : '') + '。');
    }
    const local = p => !!p && (p === place || p === siteId);
    const daily = dailySceneLines(s, viewer, present, local);
    const life = livelihoodLines(s, viewer, present, local, visibility || {});
    // 照护、工序与重逢、旧物共享四句预算。稀少的旧事保留位置。
    const selected = daily.slice(0, 2).concat(life.localLines.slice(0, 1), lines, daily.slice(2), life.localLines.slice(1), life.personal).slice(0, 4);
    return selected.length ? '【眼前的旧事】' + selected.join(' ') : '';
  }

  WA.sceneNarrative = {
    encounterMemory: encounterMemory,
    currentScene: currentScene,
    situation: situation,
    traceCausalEchoes: traceCausalEchoes,
    resolvedSummary: resolvedSummary,
    traceFrom: traceFrom,
    perceivedHorizon: perceivedHorizon,
    stat: function () { return Object.assign({}, _stat, { faults: Object.assign({}, _stat.faults) }); },
    reset: function () { _stat.scenes = 0; _stat.traces = 0; _stat.refused = 0; _stat.lastReason = ''; _stat.faults = {}; return { ok: true }; }
  };
  WA.situation = situation;

  if (typeof WA.registerModule === 'function') WA.registerModule('engines/scene-narrative.js', { kind: 'engine', ver: '2.231.0' });
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/scene-narrative 已加载（2.231.0）');
  }
})();
