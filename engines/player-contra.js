/**
 * WorldAxis engines/player-contra.js (v2.630.0) — V36 玩家面 EXV36-16：玩家的两处对冲
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   两件事，同一种形状：**同一个人/同一件事，在玩家的簿子里留下了两份彼此不合的记录**。
 *     ① 对冲名单：既在记仇簿里、又在感念簿里的那个人（他坑过你，也救过你）。
 *     ② 两种说法：`playerTwoTell` 里同一个 subject 下的多条陈述。
 *   这两件事此前没有任何地方能一眼看到：玩家自己也只是「隐约觉得不对」。
 *   本引擎把它们**并列摆出来**，仅此而已。
 *
 * ── 为什么不裁决 ────────────────────────────────────────────────
 *   「他到底是好人还是坏人」「哪句才是真的」不是本引擎能回答的问题 —— 那是要靠证据和时间的。
 *   一旦这里开始给结论，玩家面就变成了第二个世界侧裁判：它没有那个权威，也没有那些材料。
 *   所以本文件的全部输出都是**并列**：谁的账几笔、什么说法几条，谁也没被抹掉。
 *
 * ── 为什么它必须不建账（与 player-index / player-fade 同纪律）────
 *   零 store 写、不注册顶层键、零跨引擎写；每次调用现算。
 *   它读的是 V35/V36 各簿的**顶层数组**（与 player-index 读法一致），不调用别的引擎的方法，
 *   因此不引入任何装载期环。
 *
 * ── 边界 ────────────────────────────────────────────────────────
 *   ① 零注入：不进 render/inject 的 SOURCES，不出 buildBlock。
 *   ② 只看 who / subject 与条数，不解读正文 —— 判据不需要读懂玩家写了什么。
 *   ③ store 缺席 / 读抛 ⇒ 如实 store-absent / store-threw。
 *
 * ── 归因码（面外，由专锁逐条咬住）──────────────────────────────
 *   disabled / store-absent / store-threw
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.645.0';
  const LS_KEY = 'worldaxis_playerContra_settings_v1';
  const DEF = { enabled: true, maxRows: 20 };
  const __REG = { key: LS_KEY, def: DEF, module: 'playerContra', bounds: { maxRows: [4, 60] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const KEY_MAX = 24;
  const __stat = { reads: 0, refused: 0, faults: 0, lastReason: '' };

  function fault(kind, e) {
    __stat.faults += 1;
    __stat.lastReason = kind;
    try { if (WA.log) WA.log('warn', 'playerContra:' + kind, e); } catch (e2) { /* 日志缺席不影响结论 */ }
  }
  function settings() {
    const raw = WA.settingsBus ? (WA.settingsBus.read(__REG) || {}) : {};
    return WA.settingsBus
      ? WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw))
      : Object.assign({}, DEF, raw);
  }
  function saveSettings(next) {
    const v = Object.assign({}, settings(), next || {});
    if (!WA.settingsBus) return v;
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, v));
  }
  function clip(v, cap) {
    return String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, cap);
  }
  function readState() {
    if (!WA.store || typeof WA.store.get !== 'function') return { ok: false, reason: 'store-absent' };
    try {
      const s = WA.store.get();
      if (!s || typeof s !== 'object') return { ok: false, reason: 'store-absent' };
      return { ok: true, s: s };
    } catch (e) { fault('read', e); return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }

  /**
   * 对冲名单：同一个 who 同时出现在记仇簿与感念簿里。
   *   注意：**两笔都还在**才算对冲（被删掉的不算 —— 删是玩家的处置，本引擎不追认）。
   */
  function hedged(limit) {
    const st = readState();
    if (st.ok === false) return { ok: false, reason: st.reason, rows: [], total: 0 };
    const grudge = Array.isArray(st.s.playerGrudge) ? st.s.playerGrudge : [];
    const praise = Array.isArray(st.s.playerPraise) ? st.s.playerPraise : [];
    const map = {};
    function bump(rows, field) {
      rows.forEach(function (x) {
        const w = clip(x && x.who, KEY_MAX);
        if (!w) return;
        if (!map[w]) map[w] = { who: w, grudge: 0, praise: 0, lastGrudge: 0, lastPraise: 0 };
        map[w][field] += 1;
        const at = Number(x && x.at) || 0;
        if (field === 'grudge' && at > map[w].lastGrudge) map[w].lastGrudge = at;
        if (field === 'praise' && at > map[w].lastPraise) map[w].lastPraise = at;
      });
    }
    bump(grudge, 'grudge');
    bump(praise, 'praise');
    const rows = Object.keys(map).map(function (k) { return map[k]; })
      .filter(function (r) { return r.grudge > 0 && r.praise > 0; })
      .sort(function (a, b) { return (b.grudge + b.praise) - (a.grudge + a.praise); });
    const cap = Math.max(1, Math.min(60, Number(limit) || 20));
    return { ok: true, rows: rows.slice(0, cap), total: rows.length };
  }

  /**
   * 两种说法：同一 subject 下有多条（>=2）陈述。
   *   本引擎**不判断**哪条对；只保证它们并列出现，谁也盖不掉谁。
   */
  function splits(limit) {
    const st = readState();
    if (st.ok === false) return { ok: false, reason: st.reason, rows: [], total: 0 };
    const rows = Array.isArray(st.s.playerTwoTell) ? st.s.playerTwoTell : [];
    const map = {};
    rows.forEach(function (x) {
      const sub = clip(x && x.subject, KEY_MAX);
      if (!sub) return;
      if (!map[sub]) map[sub] = { subject: sub, count: 0, who: [], rows: [] };
      map[sub].count += 1;
      const w = clip(x && x.who, KEY_MAX);
      if (w && map[sub].who.indexOf(w) < 0) map[sub].who.push(w);
      map[sub].rows.push(x);
    });
    const out = Object.keys(map).map(function (k) { return map[k]; })
      .filter(function (r) { return r.count >= 2; })
      .sort(function (a, b) { return b.count - a.count; });
    const cap = Math.max(1, Math.min(60, Number(limit) || 20));
    return { ok: true, rows: out.slice(0, cap), total: out.length };
  }

  /** 面板读数：两类对冲各给总数 + 一句话。 */
  function view() {
    const cfg = settings();
    if (!cfg.enabled) {
      __stat.refused += 1;
      __stat.lastReason = 'disabled';
      return { ok: false, reason: 'disabled', enabled: false, hedged: [], splits: [], text: '两处对冲读不出来（disabled）' };
    }
    const h = hedged(cfg.maxRows);
    const s = splits(cfg.maxRows);
    if (h.ok === false || s.ok === false) {
      const reason = h.reason || s.reason;
      __stat.refused += 1;
      __stat.lastReason = reason;
      return { ok: false, reason: reason, enabled: true, hedged: [], splits: [], text: '两处对冲读不出来（' + (reason || '?') + '）' };
    }
    __stat.reads += 1;
    const bits = [];
    bits.push(s.total === 0 ? '没有存着两种说法的事' : ('有 ' + s.total + ' 件事你听到了不只一种说法'));
    bits.push(h.total === 0 ? '没有既记仇又感念的人' : ('有 ' + h.total + ' 个人你既记着仇也记着好'));
    return {
      ok: true, enabled: true, hedged: h.rows, splits: s.rows,
      total: h.total + s.total,
      text: bits.join('；') + '（这里只并列，不判谁对）'
    };
  }

  WA.playerContra = {
    getSettings: settings, setSettings: saveSettings,
    hedged: hedged, splits: splits, view: view,
    stat: function () { return Object.assign({}, __stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/player-contra.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/player-contra 已加载（' + VERSION + '）');
})();
