/**
 * WorldAxis engines/consequence-schedule.js (v2.527.0) — EXV28-19/20/22 选择后果排期
 * 读数：choices_recent 回流（v2.404）只要求「结算」；path-echo 是**事后**回声；
 *      全仓无「未来应验条件」（`ls engines | grep consequence` 空）。
 * 机制：选择登记 1–3 条应验条件（谁/何时/何地/前提）→ 到点才落地一次（幂等）。
 * 边界：条件未满足不结算；重复落地拒收；不可比条件写 unknown，不硬算。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.527.0';
  const LS_KEY = 'worldaxis_consequence_settings_v1';
  const DEF = { enabled: true, maxPerChoice: 3, maxOpen: 40 };
  const __REG = { key: LS_KEY, def: DEF, module: 'consequenceSchedule',
    bounds: { maxPerChoice: [1, 5], maxOpen: [4, 120] } };
  const REV = ['reversible', 'paid', 'irreversible'];
  const stat = { scheduled: 0, settled: 0, missed: 0, refused: 0, lastReason: '' };
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  function round() { try { return WA.evolution && WA.evolution.roundOf ? WA.evolution.roundOf() : 0; } catch (e) { return 0; } }
  function now() { try { return WA.clock.now('consequenceSchedule'); } catch (e) { return Date.now(); } }
  function clean(v, n) { return typeof v === 'string' ? v.slice(0, n || 90) : ''; }
  function rows() {
    let d = {};
    try { d = WA.store && WA.store.get ? (WA.store.get() || {}) : {}; } catch (e) { d = {}; }
    return Array.isArray(d.consequences) ? d.consequences : [];
  }
  function schedule(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const choiceId = clean(s.choiceId || s.id, 60);
    const effect = clean(s.effect, 110);
    if (!choiceId) { stat.refused++; stat.lastReason = 'missing-choice'; return { ok: false, reason: 'missing-choice' }; }
    if (!effect) { stat.refused++; stat.lastReason = 'missing-effect'; return { ok: false, reason: 'missing-effect' }; }
    const c = s.cond && typeof s.cond === 'object' ? s.cond : {};
    const cond = { who: clean(c.who, 40), where: clean(c.where, 40), premise: clean(c.premise, 90),
      whenRound: Number.isFinite(c.whenRound) ? Number(c.whenRound) : null, unknown: c.unknown === true };
    const open = rows().filter(function (x) { return x && !x.settledAt && !x.missedAt; }).length;
    if (open >= cfg.maxOpen) { stat.refused++; stat.lastReason = 'too-many-open'; return { ok: false, reason: 'too-many-open', open: open }; }
    const mine = rows().filter(function (x) { return x && x.choiceId === choiceId; }).length;
    if (mine >= cfg.maxPerChoice) { stat.refused++; stat.lastReason = 'per-choice-cap'; return { ok: false, reason: 'per-choice-cap', have: mine }; }
    const rev = REV.indexOf(String(s.reversible || '')) >= 0 ? String(s.reversible) : 'reversible';
    const r = round();
    const row = { id: 'cq_' + r + '_' + (stat.scheduled + 1), choiceId: choiceId, effect: effect,
      cond: cond, reversible: rev, dueRound: Number.isFinite(s.dueRound) ? Number(s.dueRound) : (r + 3),
      createdAt: now(), createdRound: r, settledAt: 0, missedAt: 0 };
    let ok = false;
    try {
      if (WA.store && WA.store.transact) { WA.store.transact(function (d) { d.consequences = Array.isArray(d.consequences) ? d.consequences : []; d.consequences.push(row); return true; }, 'consequence:schedule'); ok = true; }
    } catch (e) { ok = false; }
    stat.scheduled++;
    return { ok: true, reason: ok ? 'scheduled' : 'scheduled-no-store', id: row.id, dueRound: row.dueRound, reversible: rev };
  }
  /** 条件核验（三态，互不顶替）。
   *
   * v2.657.0（V43 P1-2）：**`cond` 此前只被 `buildBlock` 当装饰读**。
   *   缺口原句（V42 §3）：「一条第 3 轮到期且条件写明第 20 轮的后果，第 0 轮即能用
   *   『邮船尚未到达』结算」。`schedule` 老老实实把 `whenRound/where/who/premise`
   *   存进了 `cond`，`due()` 与 `settle()` 却**一个都没看** —— 于是「应验条件」是
   *   一份写下来给人看、不参与任何判定的字段（本仓点名的招牌缺陷形态）。
   *
   * ── 三态口径（哪一条判得出、哪一条判不出，分开说）──────────────
   *   · `met`     有据可查且成立；
   *   · `unmet`   **判得出不成立**（轮次没到 / 世界有地点表而查无此地）；
   *   · `unknown` 判不了（自由文本前提 / 世界还没有那张表 / 没声明条件）。
   *   **只有 `unmet` 拦结算**；`unknown` 照旧按时间走 —— 「查不到」不许冒充
   *   「不成立」，否则一条正常后果会被一句自由文本永久锁死。
   */
  function condCheck(c, atRound) {
    const cond = c && typeof c === 'object' ? c : {};
    const who = clean(cond.who, 40), where = clean(cond.where, 40), premise = clean(cond.premise, 90);
    const whenRound = Number.isFinite(Number(cond.whenRound)) ? Number(cond.whenRound) : null;
    const cur = Number.isFinite(Number(atRound)) ? Number(atRound) : round();
    if (cond.unknown === true) return { state: 'unknown', cur: cur, reasons: ['declared-unknown'] };
    if (!who && !where && !premise && whenRound === null) {
      return { state: 'unknown', cur: cur, reasons: ['no-condition'] };
    }
    const unmet = [], unknown = [];
    // ① 轮次：数字可比 ⇒ 判得出。这正是「第 20 轮的条件在第 0 轮结算」的那一条。
    if (whenRound !== null && cur < whenRound) unmet.push('round:' + cur + '<' + whenRound);
    // ② 地点：世界有地点表而查无此地 ⇒ 不成立；没有地点表 ⇒ 判不了。
    if (where) {
      const st = (WA.store && WA.store.get) ? (WA.store.get() || {}) : {};
      const places = (st.world && Array.isArray(st.world.places)) ? st.world.places : null;
      if (!Array.isArray(places) || !places.length) unknown.push('where-no-table');
      else if (!places.some(function (p) { return p && p.name === where; })) unmet.push('where-unknown:' + where);
    }
    // ③ 人：只判「是否已在世界上登记」。未登记 ⇒ 判不了（不拿「还没出场」当「不成立」）。
    if (who) {
      const st2 = (WA.store && WA.store.get) ? (WA.store.get() || {}) : {};
      const ppl = st2.people || {};
      if (!ppl['p_' + who]) unknown.push('who-unregistered:' + who);
    }
    // ④ 前提：自由文本 ⇒ 判不了；恰好命中一条在册事实/事件 id ⇒ 算有据。
    if (premise) {
      const st3 = (WA.store && WA.store.get) ? (WA.store.get() || {}) : {};
      const facts = [].concat(st3.worldFacts || [], (st3.memory || {}).facts || []);
      const hit = facts.some(function (x) { return x && (x.id === premise || x.key === premise) && x.active !== false; })
        || (((st3.evolution || {}).events) || []).some(function (x) { return x && x.id === premise; });
      if (!hit) unknown.push('premise-free-text');
    }
    if (unmet.length) return { state: 'unmet', cur: cur, whenRound: whenRound, reasons: unmet.concat(unknown) };
    if (unknown.length) return { state: 'unknown', cur: cur, whenRound: whenRound, reasons: unknown };
    return { state: 'met', cur: cur, whenRound: whenRound, reasons: [] };
  }
  /** 到点且条件满足者。条件不全 ⇒ 只看时间，不擅自结算。
   *
   * v2.657.0（V43 P0-5 之一）：**已撤销的条目不再进「该来的事」**。
   *   缺口原句：`revoke()` 只写了 `revokedAt`，而 `due()` 的过滤只问 `settledAt/missedAt`
   *   ⇒ 撤销过的后果照样进 due、照样被 `buildBlock()` 注入成「该来的事」。
   *   撤销在账上是「撤了」，在世界面上却还是「会来」—— 两处口径相反。
   *   现在：`revokedAt` 与两个终态并列，一律不再到期候选。
   *
   * v2.657.0（V43 P1-2）：**条件判得出不成立的不进到期清单**。
   *   到期是「时间到了」，应验是「条件也成立」；此前两者被当成一件事，
   *   于是写着「第 20 轮才该发生」的后果从第 3 轮起就排在「该来的事」里。
   *   判不出的（`unknown`）照旧进 —— 见 `condCheck` 的三态口径。
   */
  function due(spec) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: true, items: [], reason: 'disabled' };
    const s = spec && typeof spec === 'object' ? spec : {};
    const r = Number.isFinite(s.atRound) ? Number(s.atRound) : round();
    const open = rows().filter(function (x) { return x && !x.settledAt && !x.missedAt && !x.revokedAt && Number(x.dueRound) <= r; });
    const items = [], held = [];
    open.forEach(function (x) {
      const ck = condCheck(x.cond, r);
      if (ck.state === 'unmet') { held.push({ id: x.id, effect: x.effect, reasons: ck.reasons }); return; }
      items.push(x);
    });
    return { ok: true, items: items, round: r, held: held,
      reason: items.length ? 'due' : (held.length ? 'conditions-unmet' : 'nothing-due') };
  }
  function settle(spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    const id = String(s.id || '').trim();
    const evidence = clean(s.evidence, 90);
    if (!id) return { ok: false, reason: 'missing-id' };
    if (!evidence) return { ok: false, reason: 'no-evidence' };
    // v2.657.0（V43 P0-5 之二）：**时点没到就不许结算**。
    //   缺口原句：`whenRound` / `dueRound = r + 20` 的后果在第 0 轮就被 settle 成功，
    //   于是「二十轮后才该发生的事」当场变成既定事实（实测：以「邮船尚未到达」为据
    //   结算成 settled）。到期判断本就在 `due()` 里，结算口再让一步，这条闸门等于不存在。
    //   口径：结算只对**已到期**的条目成立；未到期如实报 `premature` 并带出两个轮次，
    //   调用方据此等，而不是把「还没到」写成「已经发生」。
    const hit0 = rows().filter(function (x) { return x && x.id === id; })[0];
    if (hit0 && Number.isFinite(Number(hit0.dueRound))) {
      // 轮次来源：调用方显式给（`s.atRound`）优先，否则读世界（`evolution.roundOf`）。
      //   为什么不只读世界：`roundOf` 缺席时会恒回 0，于是「到期」永远不成立 ——
      //   那会把一条真实可结算的后果锁死（比提前结算更难发现）。
      const cur = Number.isFinite(Number(s.atRound)) ? Number(s.atRound) : round();
      if (cur < Number(hit0.dueRound)) {
        stat.refused++; stat.lastReason = 'premature';
        return { ok: false, reason: 'premature', id: id, round: cur, dueRound: Number(hit0.dueRound),
          note: '这条后果还没到期：到点前不得结算成既定事实' };
      }
    }
    if (hit0 && hit0.revokedAt) {
      stat.refused++; stat.lastReason = 'revoked';
      return { ok: false, reason: 'revoked', id: id };
    }
    // v2.657.0（V43 P1-2）：**条件判得出不成立 ⇒ 不许结算**。
    //   与上面的「未到期」是两条不同的闸：那一条问时间，这一条问应验条件。
    //   只拦 `unmet`；`unknown`（自由文本前提 / 世界还没那张表）放行 ——
    //   否则一句「等风转向」就能把一条正当后果永久锁死。
    if (hit0) {
      const cur0 = Number.isFinite(Number(s.atRound)) ? Number(s.atRound) : round();
      const ck = condCheck(hit0.cond, cur0);
      if (ck.state === 'unmet') {
        stat.refused++; stat.lastReason = 'condition-unmet';
        return { ok: false, reason: 'condition-unmet', id: id, round: cur0,
          unmet: ck.reasons.slice(),
          note: '应验条件判得出不成立：条件没成立之前，不能把它写成已经发生' };
      }
    }
    let state = '';
    try {
      if (WA.store && WA.store.transact) {
        WA.store.transact(function (d) {
          const arr = Array.isArray(d.consequences) ? d.consequences : [];
          for (let i = 0; i < arr.length; i++) {
            if (arr[i] && arr[i].id === id) {
              if (arr[i].settledAt) { state = 'already-settled'; break; }
              arr[i].settledAt = now(); arr[i].settleEvidence = evidence; arr[i].settleRound = round();
              state = 'settled'; break;
            }
          }
          return true;
        }, 'consequence:settle');
      }
    } catch (e) { state = 'write-failed'; }
    if (state === 'already-settled') { stat.refused++; stat.lastReason = 'already-settled'; return { ok: false, reason: 'already-settled' }; }
    if (state !== 'settled') return { ok: false, reason: state || 'entry-missing' };
    stat.settled++;
    return { ok: true, reason: 'settled', id: id };
  }
  /** 不可逆的选择不许撤回；付费撤要真扣代价（代价由调用方证明）。 */
  function revoke(spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    const id = String(s.id || '').trim();
    const paid = s.paid && typeof s.paid === 'object' ? s.paid : null;
    const hit = rows().filter(function (x) { return x && x.id === id; })[0];
    if (!hit) return { ok: false, reason: 'entry-missing' };
    if (hit.reversible === 'irreversible') return { ok: false, reason: 'irreversible' };
    if (hit.reversible === 'paid' && !paid) return { ok: false, reason: 'need-cost' };
    let ok = false;
    try {
      if (WA.store && WA.store.transact) {
        WA.store.transact(function (d) {
          const arr = Array.isArray(d.consequences) ? d.consequences : [];
          for (let i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === id) { arr[i].revokedAt = now(); arr[i].revokedBy = paid ? clean(paid.what, 60) : 'free'; ok = true; }
          return true;
        }, 'consequence:revoke');
      }
    } catch (e) { ok = false; }
    return ok ? { ok: true, reason: 'revoked', id: id } : { ok: false, reason: 'write-failed' };
  }
  function review(spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    const choiceId = clean(s.choiceId, 60);
    const all = rows().filter(function (x) { return x && (!choiceId || x.choiceId === choiceId); });
    return { ok: true, choiceId: choiceId, items: all,
      settled: all.filter(function (x) { return x.settledAt; }).length,
      // v2.657.0（V43 P0-5）：撤销过的也算「不再欠着」—— open 若把它算进来，
      //   撤销后读数会永远挂着一笔「还没发生」，与 due() 的新口径相反。
      revoked: all.filter(function (x) { return x.revokedAt; }).length,
      open: all.filter(function (x) { return !x.settledAt && !x.missedAt && !x.revokedAt; }).length };
  }
  function buildBlock() {
    const cfg = settings();
    if (!cfg.enabled) return '';
    const r = due({});
    if (!r.items.length) return '';
    return '[该来的事]\n' + r.items.slice(0, 3).map(function (x) {
      return '- ' + x.effect + (x.cond.who ? '（牵涉 ' + x.cond.who + '）' : '');
    }).join('\n');
  }
  WA.consequenceSchedule = {
    getSettings: settings, setSettings: function (p) { return WA.settingsBus ? WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, Object.assign({}, settings(), p || {}))) : { ok: false, reason: 'no-settings-bus' }; },
    REVERSIBLE: REV.slice(), schedule: schedule, due: due, settle: settle, revoke: revoke, review: review,
    buildBlock: buildBlock, stat: function () { return Object.assign({}, stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/consequence-schedule.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/consequence-schedule 已加载（' + VERSION + '）');
})();