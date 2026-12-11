/**
 * WorldAxis engines/thread-digest.js (v2.654.0) — EXV40-07 线摘要
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `world-brief` / `digest` 是**世界级**摘要（这世界最近怎么了）。
 *   **单条线没有「一句话现状」** —— 要跟玩家说「后巷的药箱这条线现在到哪了」，
 *   只能把 owner 的原始记录整段贴出来（阶段码 + 一堆字段），或者临时让模型编一句。
 *
 * ── 本模块只做一件事：把 owner 已有字段拼成一句话 ──
 *   `标题（阶段词）· 最近：<最近一条线索>`。
 *   **一个字都不生成**：所有片段都来自 `threadIndex` 已归一的字段，或 owner 自己的读口
 *   （悬案的「最近一条」只从 `threads.listView()` 的 `lastLead` 取）。
 *
 * ── 九条否定式边界（本模块存在的全部理由）──────────────────────────
 *   ① **不生成新内容**：不调模型、不做措辞润色、不补因果。摘要是**抄**，不是**写**。
 *   ② **缺字段报 `insufficient`**：不给「（未知）」这种看起来完整的假句；
 *      `missing[]` 逐项点名（`title` / `stage`），`complete:false`。
 *   ③ **「最近一条」只认 owner 自己的读口**：目前只有悬案有（`listView().lastLead`）。
 *      其余三源报 `recentKnown:false` + `recentWhy`，**不拿标题冒充线索**。
 *   ④ **不合并**：一条线一句话，两条线两句话；不把同一件事在四账里的四条拼成一条。
 *   ⑤ **零写**：不 transact、不改线、不动 stat 的写计数器。
 *   ⑥ **有界**：cap 默认 60，超出报 `truncated/hidden`。
 *   ⑦ **缺席逐条点名**：`threadIndex` 不在就写清（那是「线轴没接上」，不是「没有线」）。
 *   ⑧ **零时钟外写**：`at` 只读 clock，取不到落 0。
 *   ⑨ **不含概率、不含分支**：一句话里不许出现「大概率」「有 3 条分支」这类说法 ——
 *      本作不估概率（见计划书「不做什么」），摘要更不许顺手夹带。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 240;
  /** `thread-index` 在没有标题时写的占位词（单一真源在那边，这里只做识别，不另造一份）。 */
  const NO_TITLE = '（未命名）';
  const stat = { builds: 0, lines: 0, incomplete: 0, lastReason: '', faults: {} };

  function num(v) { if (v === null || v === undefined || v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null; }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 90); }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try { const t = Number(WA.clock && WA.clock.now('threadDigest')); return Number.isFinite(t) && t > 0 ? t : 0; }
    catch (e) { return 0; }
  }

  /**
   * 「最近一条线索」的读口表：**只列真有的 owner**，其余一律 `recentKnown:false`。
   * 为什么不用统一字段：四源的「最近」概念不同 —— 悬案有线索时间线，
   * 伏笔只有状态，怪谈只有阶段，支线只有诞生轮次。硬统一等于造第二个真源。
   */
  function recentMap() {
    const m = {};
    if (WA.threads && typeof WA.threads.listView === 'function') {
      try {
        const r = WA.threads.listView({ cap: 64 });
        if (r && r.ok === true) {
          (r.rows || []).forEach(function (t) {
            if (t && t.id && clean(t.lastLead, 60)) m['threads:' + t.id] = clean(t.lastLead, 60);
          });
        }
      } catch (e) { fault('threads-read-failed'); }
    }
    return m;
  }

  const RECENT_WHY = {
    foreshadow: '伏笔账只有状态，没有「最近一条」的时间线',
    eccentric: '怪谈账只有阶段，没有「最近一条」的时间线',
    sprout: '支线账只有诞生轮次，没有「最近一条」的时间线'
  };

  function build(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || 60)));

    if (!WA.threadIndex || typeof WA.threadIndex.build !== 'function') {
      fault('index-absent');
      return { ok: false, reason: 'index-absent', rows: [], counts: {}, insufficient: [],
        absent: [{ source: 'threadIndex', why: 'WA.threadIndex.build 缺席 —— 这不是「没有线」，是线轴没接上' }],
        cap: cap, truncated: false, hidden: 0 };
    }

    let ix = null;
    try { ix = WA.threadIndex.build({ cap: 200 }); } catch (e) { ix = null; fault('index-throw'); }
    if (!ix || ix.ok !== true) {
      return { ok: false, reason: (ix && ix.reason) || 'index-unavailable', rows: [], counts: {}, insufficient: [],
        absent: [], cap: cap, truncated: false, hidden: 0 };
    }

    const lines = Array.isArray(ix.lines) ? ix.lines : [];
    const recent = recentMap();

    const all = lines.map(function (l) {
      const lineKey = String(l.lineKey || '');
      const owner = String(l.owner || '');
      const titleRaw = String(l.title == null ? '' : l.title);
      const stageWord = String(l.stageWord == null ? '' : l.stageWord);
      const missing = [];
      if (!titleRaw || titleRaw === NO_TITLE) missing.push('title');
      if (!stageWord) missing.push('stage');
      const title = (!titleRaw || titleRaw === NO_TITLE) ? '' : titleRaw;
      const rc = recent[lineKey];
      const recentKnown = rc != null;
      let sentence = '';
      if (title && stageWord) {
        sentence = title + '（' + stageWord + '）';
        if (recentKnown) sentence += ' · 最近：' + rc;
      }
      return {
        lineKey: lineKey,
        owner: owner,
        title: title,
        stage: String(l.stage == null ? '' : l.stage),
        stageWord: stageWord,
        recent: recentKnown ? rc : null,
        recentKnown: recentKnown,
        recentWhy: recentKnown ? '' : (RECENT_WHY[owner] || '这个 owner 没有「最近一条」的读口'),
        sentence: sentence,
        complete: missing.length === 0,
        missing: missing
      };
    });

    const bad = all.filter(function (x) { return !x.complete; });
    const shown = all.slice(0, cap);

    stat.builds++;
    stat.lines += shown.length;
    stat.incomplete += bad.length;
    stat.lastReason = (bad.length || (ix.absent || []).length) ? 'partial' : 'ok';

    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      rows: shown,
      counts: {
        lines: all.length,
        shown: shown.length,
        complete: all.length - bad.length,
        insufficient: bad.length,
        withRecent: all.filter(function (x) { return x.recentKnown; }).length
      },
      insufficient: bad.map(function (x) { return { lineKey: x.lineKey, missing: x.missing, why: '缺字段就不拼半句：' + x.missing.join(' + ') }; }),
      absent: Array.isArray(ix.absent) ? ix.absent.slice() : [],
      cap: cap,
      truncated: all.length > shown.length,
      hidden: Math.max(0, all.length - shown.length),
      hint: '摘要是抄的，不是写的：句子里的每一段都来自 owner 的字段'
    };
  }

  WA.threadDigest = {
    VERSION: VERSION,
    build: build,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-digest.js', { kind: 'engine', ver: VERSION });
  }
})();