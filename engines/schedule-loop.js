/**
 * WorldAxis engines/schedule-loop.js (2.620.0) — V33 EX1 人物日程闭环
 *
 * 缺口：appointment 能立约、能结算，world / travelDesk 能走路，但两头没接上。
 *   人物之间的约没人推动：没人动身、到了也没人结算、过了约期还挂着「未到」。
 *   玩家也看不到一条约走到了哪一步。
 *
 * 机制：after 链每轮跑一次 tick()，逐条看「未到」的约：
 *   ① 确认：第一次看到这条约，记一笔「已确认」。
 *   ② 动身：人物一方有确定的所在地、不在约定地点、不在路上，且约期前一轮起，
 *      走 travelDesk.plan / commit('depart')（与人物页「记下当面说好的约」同一条写口）。
 *   ③ 抵达：在途的一方由 world.arrive 结算（行程时间没走完时 arrive 自己会拒收）。
 *   ④ 结算：双方同在约定地点 ⇒ appointment.settle(showUp)；过了约期仍没碰上 ⇒ settle 失约。
 *   ⑤ 后果：失约时，等过的一方给缺席的一方捎一封信（letterPost.send）；
 *      痕迹由 appointment.settle 自己留（tracePost），这里不重复写。
 *   每一步写进 scheduleLoop.items[约定 id].steps，手札「此刻 → 今日行程」读回。
 *
 * 边界：
 *   · 玩家（「你」）参与的约只读不写：不替玩家动身，也不替玩家结算（appointment 的
 *     「不替玩家答应约定」同理延伸到「不替玩家赴约」）。
 *   · 等候方的信 about 用 'schedule:<约定 id>'，不用约定 id 本身 ——
 *     appointment.absence 把 about === 约定 id 的信读成「事先捎过话」，借用会篡改知情面。
 *   · 位置不明（no-journey / halted）就不动身，也不猜出发地。
 *   · 容器 scheduleLoop.items 上界 200（__BOUNDED_CAPS / evict.SITES 同数），每条 steps 上界 8。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.620.0';
  const LS_KEY = 'worldaxis_schedule_loop_settings_v1';
  const DEF = { enabled: true, lead: 1 };
  const __REG = { key: LS_KEY, def: DEF, module: 'scheduleLoop', bounds: { lead: [0, 3] } };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const PLAYER = '你';
  const CAP = 200;
  const STEP_CAP = 8;
  const HORIZON = 3;   // 今日行程：未结的约看几轮内；已结的约留几轮
  const stat = { ticks: 0, departed: 0, arrived: 0, settled: 0, letters: 0, skipped: 0, lastReason: '' };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function round() { try { return WA.evolution && WA.evolution.roundOf ? WA.evolution.roundOf() : 0; } catch (e) { return 0; } }
  function state() { try { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; } catch (e) { return {}; } }
  function where(who) {
    try { return WA.world && WA.world.where ? (WA.world.where(who) || { ok: false }) : { ok: false, reason: 'world-absent' }; }
    catch (e) { return { ok: false, reason: 'world-failed' }; }
  }
  function openRows(d) {
    const m = d.actors && typeof d.actors === 'object' ? d.actors : {};
    const out = [];
    Object.keys(m).forEach(function (k) {
      (Array.isArray(m[k] && m[k].appointments) ? m[k].appointments : []).forEach(function (x) { if (x && x.id) out.push(x); });
    });
    return out;
  }
  function involvesPlayer(row) { return row.who === PLAYER || row.withWhom === PLAYER; }

  // 有界：条目超 CAP 时按最后更新轮次挤出最旧的（同轮按 id，可复算）。
  function trim(items) {
    const ks = Object.keys(items);
    if (ks.length <= CAP) return 0;
    ks.sort(function (a, b) { return (Number(items[a].at) || 0) - (Number(items[b].at) || 0) || (a < b ? -1 : a > b ? 1 : 0); });
    const result = WA.evict.object(items, 'scheduleLoop.items', ks);
    if (!result.ok) throw new Error(result.reason);
    return result.dropped;
  }

  /** 一轮里攒下的步骤一次事务写完（逐条写会把一轮拆成几次存档）。 */
  function record(notes) {
    if (!notes.length || !WA.store || !WA.store.transact) return { ok: true, written: 0 };
    const tx = WA.store.transact(function (d) {
      d.scheduleLoop = d.scheduleLoop && typeof d.scheduleLoop === 'object' ? d.scheduleLoop : { items: {}, _stats: { calls: 0 } };
      d.scheduleLoop.items = d.scheduleLoop.items && typeof d.scheduleLoop.items === 'object' ? d.scheduleLoop.items : {};
      d.scheduleLoop._stats = d.scheduleLoop._stats || { calls: 0 };
      notes.forEach(function (n) {
        const it = d.scheduleLoop.items[n.id] || (d.scheduleLoop.items[n.id] = { id: n.id, at: n.round, steps: [], flags: {} });
        it.flags = it.flags || {};
        if (n.flag) { if (it.flags[n.flag]) return; it.flags[n.flag] = true; }
        it.steps.push({ round: n.round, step: n.step, text: n.text });
        if (it.steps.length > STEP_CAP) it.steps.splice(0, it.steps.length - STEP_CAP);
        it.at = n.round;
      });
      d.scheduleLoop._stats.calls = (d.scheduleLoop._stats.calls || 0) + 1;
      trim(d.scheduleLoop.items);
      return true;
    }, 'scheduleLoop:record');
    return { ok: !!(tx && tx.ok), written: notes.length };
  }
  function flagged(id, flag) {
    const it = ((state().scheduleLoop || {}).items || {})[id];
    return !!(it && it.flags && it.flags[flag]);
  }

  function depart(who, from, to) {
    if (!WA.travelDesk || !WA.travelDesk.getSettings || !WA.travelDesk.getSettings().enabled) return { ok: false, reason: 'travel-desk-off' };
    const plan = WA.travelDesk.plan({ from: from, to: to });
    if (!plan || !plan.ok) return { ok: false, reason: (plan && (plan.reason || plan.fault)) || 'plan-failed' };
    const ack = WA.travelDesk.commit('depart', { person: who, from: from, to: to, stamp: plan.stamp });
    return ack && ack.ok ? { ok: true } : { ok: false, reason: (ack && (ack.reason || ack.fault)) || 'commit-failed' };
  }

  /** 每轮推进一次。返回本轮做了什么（同时写进 stat）。 */
  function tick() {
    const cfg = settings();
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: true, reason: 'disabled', notes: 0 }; }
    if (!WA.appointment || typeof WA.appointment.settle !== 'function') { stat.lastReason = 'appointment-absent'; return { ok: false, reason: 'appointment-absent' }; }
    stat.ticks++;
    const r = round();
    const notes = [];
    openRows(state()).forEach(function (row) {
      if (row.result !== '未到') return;
      if (!flagged(row.id, 'confirmed')) {
        notes.push({ id: row.id, round: r, step: 'confirmed', flag: 'confirmed',
          text: row.who + '与' + row.withWhom + '约在' + row.place + '，第 ' + row.from + '–' + row.to + ' 轮' });
      }
      if (involvesPlayer(row)) { stat.skipped++; return; }   // 玩家的约：只读
      const parties = [row.who, row.withWhom];
      // ③ 抵达：行程时间走完的才会被 arrive 收下；world.advance 走完路程时会自己落成已抵达，
      //   所以「到了」按位置记（只记一次），不按 arrive 的回执记。
      parties.forEach(function (p) {
        let pos = where(p);
        if (pos.ok && pos.inTransit) { WA.world.arrive(p); pos = where(p); }
        if (pos.ok && pos.arrived && pos.place === row.place && flagged(row.id, 'departed:' + p)) {
          if (!flagged(row.id, 'arrived:' + p)) stat.arrived++;
          notes.push({ id: row.id, round: r, step: 'arrived', flag: 'arrived:' + p, text: p + '到了' + row.place });
        }
      });
      // ② 动身：约期前 lead 轮起，有确定所在地才走
      if (r >= row.from - cfg.lead && r <= row.to) {
        parties.forEach(function (p) {
          const pos = where(p);
          if (!pos.ok || pos.inTransit || pos.place === row.place) return;
          if (!pos.place) {
            notes.push({ id: row.id, round: r, step: 'no-origin', flag: 'no-origin:' + p, text: p + '的所在地没有登记，没法动身' });
            return;
          }
          const ack = depart(p, pos.place, row.place);
          if (ack.ok) { stat.departed++; notes.push({ id: row.id, round: r, step: 'departed', flag: 'departed:' + p, text: p + '从' + pos.place + '动身去' + row.place }); }
          else notes.push({ id: row.id, round: r, step: 'depart-refused', flag: 'refused:' + p + ':' + ack.reason, text: p + '没能动身（' + ack.reason + '）' });
        });
      }
      // ④ 结算
      const met = WA.appointment.together(row.who, row.withWhom) && where(row.who).place === row.place;
      if (met && r >= row.from) {
        const s = WA.appointment.settle({ id: row.id, showUp: true, atRound: r });
        if (s && s.ok) { stat.settled++; notes.push({ id: row.id, round: r, step: 'settled', text: '在' + row.place + '碰上了：' + s.result }); }
        return;
      }
      if (r > row.to) {
        const s = WA.appointment.settle({ id: row.id, showUp: false, atRound: r });
        if (!s || !s.ok) return;
        stat.settled++;
        notes.push({ id: row.id, round: r, step: 'settled', text: '过了约期没碰上：' + s.result });
        // ⑤ 后果：只有一方等在约定地点时，等的人才有话可捎
        const here = parties.filter(function (p) { const pos = where(p); return pos.ok && pos.arrived && pos.place === row.place; });
        if (here.length === 1 && WA.letterPost && typeof WA.letterPost.send === 'function') {
          const waiter = here[0], absent = waiter === row.who ? row.withWhom : row.who;
          const lt = WA.letterPost.send({ from: waiter, to: absent, about: 'schedule:' + row.id,
            content: '我在' + row.place + '等过了约期，没等到你。' });
          if (lt && lt.ok) {
            stat.letters++;
            notes.push({ id: row.id, round: r, step: 'letter', text: waiter + '给' + absent + '捎了信（第 ' + lt.arriveRound + ' 轮送到）' });
          }
        }
      }
    });
    record(notes);
    stat.lastReason = notes.length ? 'advanced' : 'nothing-to-do';
    return { ok: true, reason: stat.lastReason, notes: notes.length, round: r };
  }

  // V33 EX3：措辞以 whereabouts.text 为准（地图 / 人物页 / 今日行程同一份）；它缺席时用下面的同文兜底。
  function placeText(pos) {
    if (WA.whereabouts && typeof WA.whereabouts.text === 'function') return WA.whereabouts.text(pos);
    if (!pos || !pos.ok) return '位置读不到';
    if (pos.inTransit) return '在路上（' + pos.from + ' → ' + pos.to + '，还剩 ' + pos.left + ' 分钟）';
    if (pos.place) return '在' + pos.place;
    if (pos.reason === 'halted') return '行程中止，位置不明';
    return '位置没有登记';
  }

  /** 今日行程：几轮内要赴的约 + 几轮内刚结的约，每条带双方位置与最近几步。 */
  function today() {
    const d = state(), r = round();
    const items = ((d.scheduleLoop || {}).items) || {};
    const rows = openRows(d).filter(function (x) {
      if (x.result === '未到') return x.from - r <= HORIZON;
      return Number.isFinite(x.atRound) && r - x.atRound <= HORIZON;
    });
    rows.sort(function (a, b) { return (a.from - b.from) || (a.to - b.to) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
    return { ok: true, round: r, rows: rows.map(function (x) {
      const it = items[x.id];
      return { id: x.id, who: x.who, withWhom: x.withWhom, place: x.place, from: x.from, to: x.to, result: x.result,
        player: involvesPlayer(x),
        parties: [x.who, x.withWhom].map(function (p) { return { name: p, where: placeText(where(p)) }; }),
        steps: it && Array.isArray(it.steps) ? it.steps.map(function (s) { return Object.assign({}, s); }) : [] };
    }) };
  }

  if (WA.workflow && typeof WA.workflow.register === 'function') {
    // order 31：晚于 evolution.tick（30）—— 用的是本轮推进后的轮次。
    WA.workflow.register({ id: 'scheduleLoop.tick', chain: 'after', order: 31, critical: false, label: '人物日程·赴约推进',
      async run() { tick(); } });
  }

  WA.scheduleLoop = {
    // setSettings 不导出：设置页由 __settingsRegs 现场生成，写口走 settingsBus。
    getSettings: settings,
    tick: tick, today: today,
    stat: function () { return Object.assign({ ok: true, ns: 'scheduleLoop', cap: CAP }, stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/schedule-loop.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/schedule-loop 已加载（' + VERSION + '）');
})();
