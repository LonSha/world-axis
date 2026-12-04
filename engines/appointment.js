/**
 * WorldAxis engines/appointment.js (v2.527.0) — EXV28-23 承诺、邀约与到场
 * 读数：`ls engines | grep -iE 'appoint|meet|arriv'` 空；longline.promise 有 dueAt、
 *      agenda.upcoming 有期限表、freight 有 eta —— **货会到，人不会到**。
 * 机制：约定（对方/地点/时间窗/期待）→ 到场 / 迟到 / 失约三种结果，各自留痕。
 * 边界：不替玩家答应约定；时间走 clock；失约不得静默抹平（留 trace）。
 * v2.562.0：注入面名额（3 条）此前按「对象键顺序 × 数组顺序」占位 —— 先登记的远期约
 *   会把「下一轮就要赴的约」和「已经过了轮次还没结算的约」全部挤掉（实测：4 条约期里
 *   r+3 的三条占满名额，r+1 那条一个字都进不来）。现在候选与名额分开：候选只按
 *   「未到 + 视野内」筛，名额按 from 升序取（同 from 按 to → place → id 可复算）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.527.0';
  const LS_KEY = 'worldaxis_appointment_settings_v1';
  const DEF = { enabled: true, maxPerActor: 8, lateGrace: 1 };
  const __REG = { key: LS_KEY, def: DEF, module: 'appointment', bounds: { maxPerActor: [1, 24], lateGrace: [0, 6] } };
  const RESULT = ['到场', '迟到', '失约', '未到'];
  // v2.562.0：注入面的两个硬上限。**刻意不进设置面** —— 它们决定「模型这一轮看得到哪几条约」，
  //   与 `maxPerActor`（每人存几条）是两件事；把准入面暴露成旋钮会让「约被隐藏」变成配置问题，
  //   而它本来就是判据问题。
  const BLOCK_QUOTA = 3;      // 注入面列几条
  const BLOCK_HORIZON = 3;    // 只提示「几轮内」的约
  const stat = { made: 0, kept: 0, late: 0, missed: 0, refused: 0, echoed: 0, lastReason: '',
    // v2.562.0：注入面名额读数（覆盖式：最近一次 buildBlock 的选材现场）。
    //   `null` = 本进程从没构建过；`picked: 0` = 构建过但一条都没有 —— 两件事不许混。
    block: null };
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  function round() { try { return WA.evolution && WA.evolution.roundOf ? WA.evolution.roundOf() : 0; } catch (e) { return 0; } }
  function now() { try { return WA.clock.now('appointment'); } catch (e) { return Date.now(); } }
  function clean(v, n) { return typeof v === 'string' ? v.slice(0, n || 70) : ''; }
  function findActor(d, id) {
    const m = d.actors && typeof d.actors === 'object' ? d.actors : {};
    if (m[id]) return m[id];
    const ks = Object.keys(m);
    for (let i = 0; i < ks.length; i++) if (m[ks[i]] && m[ks[i]].name === id) return m[ks[i]];
    return null;
  }
  function list(a) { return a && Array.isArray(a.appointments) ? a.appointments : []; }
  function make(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const who = clean(s.who || s.id, 40);
    const withWhom = clean(s.withWhom || s.with, 40);
    const place = clean(s.place, 40);
    if (!who) { stat.refused++; stat.lastReason = 'missing-who'; return { ok: false, reason: 'missing-who' }; }
    if (!withWhom) { stat.refused++; stat.lastReason = 'missing-with'; return { ok: false, reason: 'missing-with' }; }
    if (!place) { stat.refused++; stat.lastReason = 'missing-place'; return { ok: false, reason: 'missing-place' }; }
    const r = round();
    const from = Number.isFinite(s.from) ? Number(s.from) : (r + 1);
    const to = Number.isFinite(s.to) ? Number(s.to) : (from + 2);
    const row = { id: 'ap_' + r + '_' + (stat.made + 1), who: who, withWhom: withWhom, place: place,
      from: from, to: to > from ? to : from, expect: clean(s.expect, 80),
      result: '未到', createdAt: now(), createdRound: r };
    const requestKey = clean(s.requestKey, 120);
    let entry = null, repeated = false, tx;
    try {
      if (WA.store && WA.store.transact) {
        tx = WA.store.transact(function (d) {
          d.actors = d.actors || {};
          const a = findActor(d, who) || (d.actors[who] = { id: who, conditions: [] });
          a.appointments = list(a);
          entry = requestKey && a.appointments.find(function (x) { return x && x.requestKey === requestKey; });
          if (entry) { repeated = true; return true; }
          // A reload resets stat.made; IDs used by settle() must still be unique across actors.
          const used = new Set();
          Object.keys(d.actors).forEach(function (k) { list(d.actors[k]).forEach(function (x) { if (x) used.add(x.id); }); });
          let n = stat.made + 1;
          while (used.has(row.id)) row.id = 'ap_' + r + '_' + (++n);
          if (requestKey) row.requestKey = requestKey;
          a.appointments.push(row);
          if (a.appointments.length > cfg.maxPerActor) a.appointments.shift();
          entry = row;
          return true;
        }, 'appointment:make');
      }
    } catch (e) { tx = null; }
    if (!tx || tx.ok !== true || !entry) return { ok: false, reason: 'write-failed' };
    if (!repeated) stat.made++;
    return { ok: true, reason: 'made', id: entry.id, window: [entry.from, entry.to], repeated: repeated,
      persisted: tx.persisted, deferred: !!tx.deferred };
  }
  /** 判结果：到场 / 迟到（宽限内）/ 失约（超过窗口）。 */
  function settle(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    const id = String(s.id || '').trim();
    const atRound = Number.isFinite(s.atRound) ? Number(s.atRound) : round();
    const shown = s.showUp !== false;
    let out = null, tx;
    try {
      if (WA.store && WA.store.transact) {
        tx = WA.store.transact(function (d) {
          const m = d.actors && typeof d.actors === 'object' ? d.actors : {};
          Object.keys(m).forEach(function (k) {
            list(m[k]).forEach(function (x) {
              if (!out && x && x.id === id) {
                if (x.result !== '未到') { out = { ok: false, reason: 'already-settled' }; return; }
                if (!shown && atRound > x.to) { x.result = '失约'; }
                else if (!shown) { x.result = '未到'; return; }
                else if (atRound > x.to) { x.result = '失约'; }
                else if (atRound > x.from + cfg.lateGrace) { x.result = '迟到'; }
                else { x.result = '到场'; }
                x.atRound = atRound; x.at = now();
                out = { ok: true, reason: x.result, id: id, result: x.result, place: x.place };
              }
            });
          });
          return true;
        }, 'appointment:settle');
      }
    } catch (e) { tx = null; }
    if (!tx || tx.ok !== true) return { ok: false, reason: 'write-failed' };
    if (!out) return { ok: false, reason: 'entry-missing' };
    out.persisted = tx.persisted;
    out.deferred = !!tx.deferred;
    if (out.result === '到场') { stat.kept++; return out; }
    if (out.result === '迟到') { stat.late++; markTrace(out.place, '迟到'); return out; }
    if (out.result === '失约') { stat.missed++; markTrace(out.place, '失约'); return out; }
    return out;
  }
  // The trace sits where people waited. It names neither the parties nor the internal id, and never the reason.
  function markTrace(place, what) {
    try {
      if (WA.tracePost && typeof WA.tracePost.post === 'function') {
        WA.tracePost.post({ what: what === '失约' ? '有人等过了约期，也没等到约好的人' : '有人赶到时，已过了约好的时辰',
          kind: '缺席', place: clean(place, 40), life: 8, source: 'appointment' });
      }
    } catch (e) { /* 留痕失败不伪造 */ }
  }
  function state() { try { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; } catch (e) { return {}; } }
  function rowOf(d, id) {
    const m = d.actors && typeof d.actors === 'object' ? d.actors : {};
    const ks = Object.keys(m);
    for (let i = 0; i < ks.length; i++) {
      const x = list(m[ks[i]]).find(function (v) { return v && v.id === id; });
      if (x) return x;
    }
    return null;
  }
  // Only a party's own letter tied to this appointment counts as sending word.
  function wordOf(d, row) {
    return (Array.isArray(d.chronicle) ? d.chronicle : []).find(function (x) {
      return x && x.kind === 'letter' && x.about === row.id && (x.from === row.who || x.from === row.withWhom);
    }) || null;
  }
  /**
   * 捎话：一方托人带信说来不了。只寄信，**不结算约定**；信何时到、到没到都由 letterPost 的裁决决定。
   * 约期过了但还没结算时仍可寄，届时就是一封迟到的解释。
   */
  function excuse(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const id = clean(s.id, 40), from = clean(s.from || s.who, 40), text = clean(s.text || s.content, 140);
    if (!id) return { ok: false, reason: 'missing-id' };
    if (!text) { stat.refused++; stat.lastReason = 'missing-text'; return { ok: false, reason: 'missing-text' }; }
    const row = rowOf(state(), id);
    if (!row) return { ok: false, reason: 'entry-missing' };
    if (row.result !== '未到') { stat.refused++; stat.lastReason = 'already-settled'; return { ok: false, reason: 'already-settled' }; }
    if (!from || (from !== row.who && from !== row.withWhom)) { stat.refused++; stat.lastReason = 'not-a-party'; return { ok: false, reason: 'not-a-party' }; }
    if (!WA.letterPost || typeof WA.letterPost.send !== 'function') return { ok: false, reason: 'write-failed' };
    const ack = WA.letterPost.send({ from: from, to: from === row.who ? row.withWhom : row.who, content: text, about: id,
      delay: Number.isFinite(s.delay) ? s.delay : undefined });
    if (!ack || ack.ok !== true) return { ok: false, reason: (ack && ack.reason) || 'write-failed' };
    return { ok: true, reason: 'sent', id: id, letterId: ack.id, arriveRound: ack.arriveRound,
      repeated: !!ack.repeated, deferred: !!ack.deferred, persisted: ack.persisted };
  }
  const ABSENCE_MEMORY = 8;   // 落空的约在结算后几轮内仍进当事人视野
  /**
   * 某人对自己经手的落空约定知道什么。判据只有信的裁决与裁决轮次：
   *   约期内送到 ⇒ 事先知道；约期后送到 ⇒ 先空等、事后才知道；在途/遗失/被截 ⇒ 不知缘由；
   *   截信人 ⇒ 知道缘由，也知道收件人不知道。旁人一律空。
   */
  function absence(spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    const viewer = clean(s.who || s.viewer, 40);
    if (!settings().enabled || !viewer) return [];
    const d = state(), r = round(), out = [];
    const m = d.actors && typeof d.actors === 'object' ? d.actors : {};
    Object.keys(m).forEach(function (k) {
      list(m[k]).forEach(function (row) {
        if (!row || (row.result !== '失约' && row.result !== '迟到') || !Number.isFinite(row.atRound)) return;
        if (row.atRound > r || r - row.atRound > ABSENCE_MEMORY || row.reunion) return;
        const party = viewer === row.who || viewer === row.withWhom;
        const lt = wordOf(d, row);
        const judged = !!(lt && Number.isFinite(lt.verdictRound) && lt.verdictRound <= r);
        const said = lt ? '「' + clean(lt.content, 140) + '」' : '';
        let line = '';
        if (!party) {
          if (judged && lt.verdict === 'intercepted' && lt.interceptedBy === viewer) {
            line = '本人截下' + lt.from + '给' + lt.to + '的口信，说' + row.place + '之约来不了：' + said + '（' + lt.to + '没收到）';
          }
        } else {
          const head = '与' + (viewer === row.who ? row.withWhom : row.who) + '在' + row.place + '的约' + row.result;
          if (!lt) line = head + '：双方之间没有捎过话';
          else if (lt.from === viewer) line = head + '：本人托人捎过话' + said;
          else if (judged && lt.verdict === 'arrived') {
            line = lt.verdictRound <= row.to ? head + '：约期内就收到对方口信' + said
              : head + '：本人先空等了一场，第 ' + lt.verdictRound + ' 轮才收到对方口信' + said;
          } else line = head + '：没收到对方任何口信，不知缘由';
        }
        if (line) out.push({ round: row.atRound, id: row.id, text: line });
      });
    });
    out.sort(function (a, b) { return b.round - a.round || String(a.id).localeCompare(String(b.id)); });
    return out.map(function (x) { return x.text; });
  }
  // An explicit later conversation belongs to the settled appointment. Keep one receipt across reloads.
  function together(a, b) {
    if (!WA.world || !WA.world.where || !WA.world.getSettings().enabled) return false;
    const x = WA.world.where(a), y = WA.world.where(b);
    return !!(x.ok && y.ok && x.arrived && y.arrived && !x.inTransit && !y.inTransit && x.place && x.place === y.place);
  }
  function revisit(spec) {
    const s = spec || {}, turn = round(), who = clean(s.who, 40), line = clean(s.line, 160);
    if (!settings().enabled || !who || !line) return { ok: false };
    const current = view({ who: who });
    const row = current.ok && current.appointments.find(function (x) { return x && x.id === s.id; });
    if (!row || !Number.isFinite(row.atRound) || turn <= row.atRound || row.result === '未到') return { ok: false };
    if (row.reunion) return { ok: true, repeated: true };
    const pos = WA.world.where(row.withWhom);
    if (!together(row.withWhom, who)) return { ok: false };
    const tx = WA.store.transact(function (d) {
      const x = list(findActor(d, who)).find(function (v) { return v && v.id === row.id; });
      if (!x || x.result !== row.result || x.atRound !== row.atRound) return false;
      if (!x.reunion) x.reunion = { round: turn, place: pos.place, line: line, sealOffered: s.sealOffered === true };
      return true;
    }, 'appointment:revisit');
    return { ok: !!(tx && tx.ok), deferred: !!(tx && tx.deferred), persisted: tx && tx.persisted };
  }
  /**
   * v2.625.0（R305 SNS-2 / EX-8）：失约回声 —— 把「有人等空了」记到**等的那个人**身上。
   *
   * 缺口现场：失约只留了一条**匿名**环境痕迹（markTrace 写「有人等过了约期」），
   *   `absence()` 也只每轮临时给当事人一段文本；human-realism / elsewhere / opinion 里
   *   `失约` 零命中 —— 于是重逢时，「他记得你放过他鸽子」这件事没有任何一条账支撑，
   *   模型只能现编。本函数只做一件幂等的事：把未回声的失约交给 human-realism 记一笔
   *   `breach_trust`，并在原记录上钉 `echoAt`（同一笔失约永不回声第二次）。
   *
   * 边界：不替玩家道歉、不写和解；owner 缺席时如实 refused，不伪造记恨。
   */
  /**
   * v2.626.0（R306 债①）：被放约的人到底叫什么。
   *
   *   缺口现场：echoMissed 的 target 取默认「你」—— appointment 没有宿主玩家名解析口
   *   （story-window 里有 hostPlayerName 但没导出，硬导出会被 dead-export 判 self-only）。
   *   于是「记到谁头上」这件事一直是占位符：真宿主里玩家叫「林」「阿青」，账上却写「你」。
   *   不为什么不自己在引擎里读 name1：身份解析在本仓**已经有 owner**（world-bridge 的 playerOf：
   *   设置里的显式玩家 ID 优先，否则读宿主 name1），并且已经把结果作为 worldKey().player 暂露出去。
   *   再抄一份 name1 解析就是第二个真源：面板里改了玩家 ID、记账却不跟着变。
   *   所以这里只「问 owner」：拿不到就空串，绝不编一个名字填上去。
   */
  function hostPlayer() {
    try {
      const wb = WA.worldBridge;
      if (!wb || typeof wb.worldKey !== 'function') return '';
      const wk = wb.worldKey();
      return clean(wk && wk.player, 40);
    } catch (e) { return ''; }
  }
  function echoMissed(spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    const explicit = clean(s.player, 40);
    const hosted = explicit ? '' : hostPlayer();
    const player = explicit || hosted || '你';
    const limit = Math.max(1, Math.min(12, Number(s.limit) || 6));
    const out = { ok: true, echoed: 0, skipped: 0, refused: 0, items: [], target: player,
      targetSource: explicit ? 'explicit' : (hosted ? 'identity' : 'fallback') };
    if (!settings().enabled) return { ok: false, reason: 'disabled' };
    let d = {};
    try { d = WA.store && WA.store.get ? (WA.store.get() || {}) : {}; } catch (e) { return { ok: false, reason: 'store-unavailable' }; }
    const m = d.actors && typeof d.actors === 'object' ? d.actors : {};
    const pending = [];
    Object.keys(m).forEach(function (k) {
      const holder = clean(m[k].name || k, 40);
      list(m[k]).forEach(function (x) {
        if (!x || x.result !== '失约' || x.echoAt) return;
        pending.push({ holder: holder, row: x });
      });
    });
    out.skipped = pending.length;
    if (!pending.length) return out;
    pending.slice(0, limit).forEach(function (c) {
      if (!WA.humanRealism || typeof WA.humanRealism.recordGrudge !== 'function') { out.refused++; return; }
      let r = null;
      try {
        r = WA.humanRealism.recordGrudge({ who: c.holder, target: player, kind: 'breach_trust', intensity: 40,
          reason: '约在' + clean(c.row.place, 20) + '见面，没等到人' });
      } catch (e) { r = null; }
      if (!r || r.ok !== true) { out.refused++; return; }
      const tx = WA.store.transact(function (dd) {
        const x = list(findActor(dd, c.holder)).find(function (v) { return v && v.id === c.row.id; });
        if (!x || x.echoAt) return false;
        x.echoAt = { round: round(), grudge: r.id || r.grudgeId || '', at: now() };
        return true;
      }, 'appointment:echo');
      if (tx && tx.ok) { out.echoed++; stat.echoed++; out.items.push({ who: c.holder, id: c.row.id, place: c.row.place }); }
      else out.refused++;
    });
    out.skipped = Math.max(0, pending.length - out.echoed);
    return out;
  }
  function view(spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    const who = clean(s.who || s.id, 40);
    let d = {};
    try { d = WA.store && WA.store.get ? (WA.store.get() || {}) : {}; } catch (e) { d = {}; }
    const a = findActor(d, who);
    if (!a) return { ok: false, reason: 'actor-missing' };
    return { ok: true, id: who, appointments: list(a), open: list(a).filter(function (x) { return x.result === '未到'; }).length };
  }
  /**
   * v2.562.0：注入面名额的**唯一**分配判据。
   *
   *   旧写法把「筛候选」和「数名额」塞进同一个双重循环：
   *     `if (lines.length >= 3) return;` —— 名额一满，后面所有候选**连看都不看**。
   *   于是名额由**遍历顺序**决定：`Object.keys(actors)` 的注册顺序 × 每人 `appointments` 的
   *   追加顺序。先登记的远期约永久占位。
   *
   *   实测（/tmp/probe562.js）：
   *     · s1  同一个人 4 条：3 条 r+3、1 条 r+1 ⇒ 列出的是那三条 r+3，**下一轮要赴的约不见了**；
   *     · s2  两个人的同一局面 ⇒ 一样；
   *     · s5  `from = r-2`（**已经过了轮次**却仍是「未到」，最紧急的一类）⇒ 同样被挤掉；
   *     · s8  同 from 的 4 条 ⇒ 按数组顺序取前 3，换个插入顺序结论就变（不可复算）。
   *
   * 判据三条：
   *   ① 名额够就**原样返回**（顺序不变）—— 名额不是瓶颈时不该重排；
   *   ② 不够时按 `from` 升序：**最近要发生的先**，已经过轮的（from < r）排最前；
   *   ③ 同 from 按 `to` 升序 → 同 from/to 按 `place` 字典序 → 再按 `id` 字典序（可复算）。
   */
  function pickBlock(cand) {
    if (cand.length <= BLOCK_QUOTA) return cand.slice();
    const byWhen = function (a, b) {
      const d = (Number(a.row.from) || 0) - (Number(b.row.from) || 0);
      if (d !== 0) return d;
      const t = (Number(a.row.to) || 0) - (Number(b.row.to) || 0);
      if (t !== 0) return t;
      const p = String(a.row.place || ''), q = String(b.row.place || '');
      if (p !== q) return p < q ? -1 : 1;
      const x = String(a.row.id || ''), y = String(b.row.id || '');
      return x < y ? -1 : (x > y ? 1 : 0);
    };
    return cand.slice().sort(byWhen).slice(0, BLOCK_QUOTA);
  }
  function buildBlock(speaker) {
    const cfg = settings();
    if (!cfg.enabled) return '';
    let d = {};
    try { d = WA.store && WA.store.get ? (WA.store.get() || {}) : {}; } catch (e) { d = {}; }
    const m = d.actors && typeof d.actors === 'object' ? d.actors : {};
    const r = round();
    // ① 收候选：只按「未到 + 视野内」筛，**不看名额**（名额一满就 return 正是旧写法的事故点）
    const cand = [];
    Object.keys(m).forEach(function (k) {
      const who = clean(m[k].name || k, 20);
      list(m[k]).forEach(function (x) {
        if (!x || x.result !== '未到') return;
        if (x.from - r > BLOCK_HORIZON) return;
        cand.push({ row: x, who: who });
      });
    });
    // ② 分名额（判据唯一正身）
    const picked = pickBlock(cand);
    stat.block = {
      candidates: cand.length, picked: picked.length,
      quota: BLOCK_QUOTA, horizon: BLOCK_HORIZON,
      // 已经到轮次（from <= r）却还没结算的条数 —— 这一栏答「有几条约已经该发生了」
      dueNow: cand.filter(function (c) { return (Number(c.row.from) || 0) <= r; }).length,
      mode: cand.length === 0 ? 'empty' : (cand.length <= BLOCK_QUOTA ? 'all-fit' : 'nearest-first')
    };
    const recent = [];
    Object.keys(m).forEach(function (k) {
      list(m[k]).forEach(function (x) {
        const v = x && x.reunion;
        if (!speaker || (speaker !== x?.who && speaker !== x?.withWhom)) return;
        if (!v || !v.line || !Number.isFinite(v.round) || v.round > r || r - v.round > 3) return;
        recent.push({ round: v.round, id: x.id, text: x.who + '与' + x.withWhom + '在' + v.place + '重逢时（只限当事人知道）：' + v.line });
      });
    });
    recent.sort(function (a, b) { return b.round - a.round || String(a.id).localeCompare(String(b.id)); });
    const memory = recent.length ? '[最近的会面]\n' + recent[0].text : '';
    // 落空的约只给说话人本人（当事人或截信人），无说话人时不出。
    const missed = speaker ? absence({ who: speaker }).slice(0, 2) : [];
    const parts = [];
    if (picked.length) {
      parts.push('[还没结的约]\n' + picked.map(function (c) {
        const x = c.row;
        return '- ' + c.who + '与' + x.withWhom + '约在' + x.place
          + '（第 ' + x.from + '–' + x.to + ' 轮）' + (x.expect ? '：' + x.expect : '');
      }).join('\n'));
    }
    if (memory) parts.push(memory);
    if (missed.length) parts.push('[落空的约（只限本人知道）]\n' + missed.map(function (t) { return '- ' + t; }).join('\n'));
    return parts.join('\n');
  }
  WA.appointment = {
    getSettings: settings, setSettings: function (p) { return WA.settingsBus ? WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, Object.assign({}, settings(), p || {}))) : { ok: false, reason: 'no-settings-bus' }; },
    RESULTS: RESULT.slice(), make: make, settle: settle, together: together, revisit: revisit, view: view, buildBlock: buildBlock,
    excuse: excuse, echoMissed: echoMissed,
    // v2.562.0：`stat` 的浅拷贝必须单独再拷 `block`（对象）—— 否则外部改返回值会污染下一次读数。
    stat: function () { return Object.assign({}, stat,
      { block: stat.block ? Object.assign({}, stat.block) : null }); }
  };
  if (WA.registerModule) WA.registerModule('engines/appointment.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/appointment 已加载（' + VERSION + '）');
})();