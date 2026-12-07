/**
 * WorldAxis engines/knowledge-map.js (v2.651.0) — EXV38-04 认知地图（V38-B2）
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K1「读不到」：`shared-awareness`（谁以为谁知道，二阶认知）、`fact-age`（事实多旧）、
 *   `elapsed-evidence`（这条时间戳有没有据）、`hearsay-ledger`（谁听说了哪一版）
 *   四台各自成账，**没有一台按「人 × 事实」出表**。于是玩家永远不会知道
 *   「这件事到底有几个人知道、各自是第几轮知道的、谁只是我以为了解」。
 *   更直接的现场证据：`ui/pages/player-know-page.js` 头注里写着「契约共知
 *   （sharedAwareness）这一版不显示 —— 它的读口都要一个 pact id，而引擎没有
 *   列出全部的导出」。缺的正是这张表。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `knowledgeMap.view(opt)` 是**只读派生口**：把「谁 × 哪件事」摊成一张表，
 *   每格带 `since`（几时知道）/ `age`（距现在几轮）/ `certainty`（他自己确认的，
 *   还是我以为了解）/ `evidence`（二阶认知 / 亲耳听说）+ `via`（听谁说的）。
 *   两处来源都**只读快照**：`sharedAwareness.meta`（`assertMeta` 落的键）与
 *   `chronicle` 里 `kind:'hearsay'` 的版本行。零 transact、零落键。
 *
 * ── 边界（写进头注，比断言更重要）────────────────────────────────
 *   ① **零世界写**：本模块不 own 任何 store 键，不 transact。它只把别人记下的读出来。
 *   ② **不编来源**：`meta` 的键形如 `p_甲>p_乙:事实`，但本模块**不靠拆字符串还原**
 *      —— 一律读 entry 里的 `me` / `other` / `factId` 字段；字段缺就跳过那一行，
 *      绝不按 key 猜一个人名出来。
 *   ③ **两档 confidence 不许抹平**：`confirmed`（当面告知/亲眼见到对方收到）与
 *      `probable`（共同在场）与 `heard`（听来的版本）是三件事；把 latter 说成
 *      former 就是「把猜测当知情」。
 *   ④ **老化档缺席如实说**：`fact-age` 在**惰性档**（index.js LAZY_ORDER），
 *      首帧不在场。此时 `level` 一律写 `unclassified` 并给出缺席文件名，
 *      不自己重写一套阈值（那是第二本账，且永不与 owner 对齐）。
 *   ⑤ **空态分三种**：读口缺席 / 关着 / 在场但确实一条都没有 —— 三句话不同。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_knowledge_map_settings_v1';
  const DEF = { enabled: true, maxRows: 64, maxPerPerson: 8 };
  const __REG = { key: LS_KEY, def: DEF, module: 'knowledgeMap',
    bounds: { maxRows: [8, 256], maxPerPerson: [1, 32] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { views: 0, sheets: 0, rows: 0, skipped: 0, refused: 0, lastReason: '' };

  function snap() { return (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {}; }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 40); }
  /** 引擎内部用 `p_` 前缀存人名，界面上不该带前缀 —— 但原始串要留着（对齐别的读口用）。 */
  function bare(name) { return clean(name, 40).replace(/^p_/, ''); }

  function turnNow() {
    try {
      if (WA.evolution && typeof WA.evolution.roundOf === 'function') {
        const n = Number(WA.evolution.roundOf());
        return isFinite(n) ? n : null;
      }
    } catch (e) { /* 读数取不到就 null，不编 0 */ }
    return null;
  }

  /** 老化档：委托 fact-age 的 classify；它不在场（惰性档）就如实 unclassified。 */
  function levelOf(turns) {
    if (turns === null || turns === undefined || !isFinite(Number(turns))) return 'unclassified';
    if (!WA.factAge || typeof WA.factAge.classify !== 'function') return 'unclassified';
    try {
      const lv = WA.factAge.classify(Number(turns));
      return lv ? String(lv) : 'unclassified';
    } catch (e) { return 'unclassified'; }
  }

  function levelOwner() {
    return (WA.factAge && typeof WA.factAge.classify === 'function')
      ? 'factAge' : 'engines/fact-age.js';
  }

  /** 把两处来源摊成行（不做去重，去重在 merge 里做，两件事分开写才看得见）。 */
  function rawRows() {
    const s = snap();
    const out = [];

    // 源一：二阶认知（甲认为乙知道某事）—— 字段为准，key 不拆。
    const meta = (s.sharedAwareness && s.sharedAwareness.meta && typeof s.sharedAwareness.meta === 'object')
      ? s.sharedAwareness.meta : {};
    Object.keys(meta).forEach(function (k) {
      const e = meta[k] || {};
      const other = bare(e.other);
      const fact = clean(e.factId, 60);
      if (!other || !fact) { stat.skipped++; return; }
      out.push({
        who: other,
        whoRaw: clean(e.other, 40),
        fact: fact,
        since: (typeof e.at === 'number' && isFinite(e.at)) ? e.at : null,
        evidence: 'meta',
        via: bare(e.me) || '不明',
        basis: clean(e.basis, 30) || 'unknown',
        certainty: clean(e.certainty, 20) || 'unknown',
        round: null,
        text: ''
      });
    });

    // 源二：亲耳听说的版本（按听者）—— 被推翻与被取代的不算「他还知道」。
    const chron = Array.isArray(s.chronicle) ? s.chronicle : [];
    chron.forEach(function (x) {
      if (!x || x.kind !== 'hearsay') return;
      if (x.overturned || x.supersededAt) return;
      const who = bare(x.listener);
      const fact = clean(x.eventRef, 60);
      if (!who || !fact) { stat.skipped++; return; }
      const r = Number(x.round);
      out.push({
        who: who,
        whoRaw: clean(x.listener, 40),
        fact: fact,
        since: (typeof x.at === 'number' && isFinite(x.at)) ? x.at : null,
        evidence: 'hearsay',
        via: bare(x.from) || '不明',
        basis: 'heard',
        certainty: 'heard',
        round: isFinite(r) ? r : null,
        text: clean(x.content, 60)
      });
    });

    return out;
  }

  /** 同一 (人, 事实) 多条来源合并成一行：证据并列、since 取最早、档位算一次。 */
  function merge(list, now) {
    const map = {};
    const order = [];
    (list || []).forEach(function (r) {
      const key = r.who + '\u0001' + r.fact;
      if (!map[key]) {
        map[key] = {
          who: r.who, fact: r.fact, since: r.since, via: r.via,
          evidences: [r.evidence], certainty: r.certainty, basis: r.basis,
          round: r.round, text: r.text, extra: []
        };
        order.push(key);
        return;
      }
      const hit = map[key];
      if (r.since !== null && (hit.since === null || r.since < hit.since)) hit.since = r.since;
      if (hit.evidences.indexOf(r.evidence) < 0) hit.evidences.push(r.evidence);
      // confidence 取两者里更弱的那一档：合并后的结论不许比单条更硬。
      const rank = { confirmed: 3, probable: 2, heard: 1, unknown: 0 };
      if ((rank[r.certainty] || 0) < (rank[hit.certainty] || 0)) hit.certainty = r.certainty;
      if (!hit.text && r.text) hit.text = r.text;
      if (hit.round === null && r.round !== null) hit.round = r.round;
      hit.extra.push(r.via);
    });
    return order.map(function (k) {
      const h = map[k];
      const turns = (h.round !== null && now !== null) ? Math.max(0, now - h.round) : null;
      return {
        who: h.who, fact: h.fact, since: h.since, via: h.via,
        evidences: h.evidences, alsoVia: h.extra,
        certainty: h.certainty, basis: h.basis,
        round: h.round,
        age: turns, level: levelOf(turns),
        text: h.text
      };
    });
  }

  function collect(opt) {
    const cfg = settings();
    const o = opt && typeof opt === 'object' ? opt : {};
    const now = turnNow();
    let rows = merge(rawRows(), now);
    if (o.who) rows = rows.filter(function (r) { return r.who === bare(o.who); });
    if (o.fact) rows = rows.filter(function (r) { return r.fact === clean(o.fact, 60); });
    if (o.level) rows = rows.filter(function (r) { return r.level === clean(o.level, 20); });
    const people = {};
    const facts = {};
    rows.forEach(function (r) { people[r.who] = (people[r.who] || 0) + 1; facts[r.fact] = (facts[r.fact] || 0) + 1; });
    rows.sort(function (a, b) {
      if (a.who !== b.who) return a.who < b.who ? -1 : 1;
      return a.fact < b.fact ? -1 : (a.fact > b.fact ? 1 : 0);
    });
    const capped = rows.slice(0, cfg.maxRows);
    stat.rows = capped.length;
    return {
      rows: capped, total: rows.length, truncated: rows.length > capped.length,
      people: Object.keys(people), facts: Object.keys(facts),
      counts: { people: Object.keys(people).length, facts: Object.keys(facts).length, rows: rows.length },
      now: now, levelOwner: levelOwner()
    };
  }

  /** 按人出表：一个人的几件事（每人不超 maxPerPerson，超了如实说「还有 N 条」）。 */
  function sheet(opt) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: true, enabled: false, reason: 'disabled', people: [] }; }
    stat.sheets++;
    const c = collect(opt);
    const byWho = [];
    const seen = {};
    c.rows.forEach(function (r) {
      if (seen[r.who] === undefined) { seen[r.who] = byWho.length; byWho.push({ who: r.who, rows: [], more: 0 }); }
      const cell = byWho[seen[r.who]];
      if (cell.rows.length < cfg.maxPerPerson) cell.rows.push(r);
      else cell.more++;
    });
    return {
      ok: true, enabled: true, people: byWho, counts: c.counts,
      total: c.total, truncated: c.truncated, now: c.now, levelOwner: c.levelOwner
    };
  }

  function view(opt) {
    const cfg = settings();
    if (!cfg.enabled) {
      stat.refused++; stat.lastReason = 'disabled';
      return { ok: true, enabled: false, reason: 'disabled', total: 0, text: '认知地图休眠（开关关着）', rows: [] };
    }
    stat.views++;
    const c = collect(opt);
    if (!c.total) {
      const owners = [];
      if (!WA.sharedAwareness) owners.push('shared-awareness');
      if (!WA.hearsayLedger) owners.push('hearsay-ledger');
      return {
        ok: true, enabled: true, total: 0, rows: [], counts: c.counts,
        text: owners.length
          ? ('认知地图读口缺席：' + owners.join(' / ') + ' 不在场 —— 这是接线缺口，不是「谁都不知道」')
          : '谁也知道什么，现在还是一片空白',
        absentOwners: owners
      };
    }
    const parts = ['知道的人 ' + c.counts.people + ' 位', '事情 ' + c.counts.facts + ' 件'];
    if (c.truncated) parts.push('（只列前 ' + c.rows.length + ' 格，共 ' + c.total + ' 格）');
    return {
      ok: true, enabled: true, total: c.total, rows: c.rows, counts: c.counts,
      now: c.now, truncated: c.truncated, levelOwner: c.levelOwner,
      text: parts.join(' · ')
    };
  }

  /** 一句话说清一行：给页面/模型复用的合成句（不写世界）。 */
  function line(r) {
    const x = r || {};
    if (!x.who || !x.fact) return '';
    const ev = x.evidences && x.evidences.indexOf('meta') >= 0 ? '我以为了解' : '听来的';
    const age = (x.age === null || x.age === undefined) ? '轮次不明' : (x.age + ' 轮前');
    return x.who + ' ×「' + x.fact + '」：' + ev + '（' + (x.basis || 'unknown') + ' · ' + age + ' · 档 ' + (x.level || 'unclassified') + '）';
  }

  function setSettings(patch) {
    if (!WA.settingsBus) return { ok: false, hint: 'settingsBus 不可用' };
    const merged = Object.assign({}, settings(), patch && typeof patch === 'object' ? patch : {});
    try { WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, merged)); }
    catch (e) { return { ok: false, hint: 'write-threw：' + (e && e.message ? e.message : '未知') }; }
    const back = settings();
    if (back.enabled !== merged.enabled) return { ok: false, hint: 'write-verify：写后回读不一致' };
    return { ok: true, settings: back };
  }

  function reset() {
    stat.views = 0; stat.sheets = 0; stat.rows = 0; stat.skipped = 0; stat.refused = 0; stat.lastReason = '';
    return { ok: true };
  }

  WA.knowledgeMap = {
    version: VERSION,
    view: view,
    sheet: sheet,
    collect: collect,
    line: line,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/knowledge-map.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/knowledge-map 已加载（' + VERSION + '）');
  }
})();
