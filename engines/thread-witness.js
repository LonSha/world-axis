/**
 * WorldAxis engines/thread-witness.js (v2.654.0) — EXV40-08 线亲历度
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `world-reader` 的 known/direct 是**暗流专用**的两档；`threads` 的线索有
 *   `reliability`（hearsay / trace / document / testimony / physical 五档可靠度）；
 *   `eccentricThreads` / `threadSprout` 没有任何「你怎么知道这件事」的字段。
 *   于是「这条线我是亲见的、听说的，还是自己推出来的」——**没有一个口能回答**。
 *
 * ── 本模块只做一件事 ───────────────────────────────────────────────
 *   把每条线的「你怎么知道」映射成三档：`seen`（亲见）/ `heard`（听说）/
 *   `inferred`（推断），映射不出来的报 `unknown` —— **不把 unknown 折叠成任何一档**。
 *
 * ── 九条否定式边界（本模块存在的全部理由）──────────────────────────
 *   ① **零写**：只读 `thread-index` 的行与各 owner 的既有字段，不写任何账。
 *   ② **不新造分档**：三档是 `world-reader` 与线索可靠度这两套既有口径的并集
 *      （direct→seen；known/public 与 hearsay/testimony/document→heard；trace→inferred）。
 *   ③ **`hidden` 一律 unknown**：玩家根本不该知道这条线的存在 —— 报成 `inferred`
 *      等于替玩家「推」出了一条他看不见的线。
 *   ④ **没有来源就 unknown**：悬案尚无线索来源时判不出来，如实标 `no-lead-source`。
 *   ⑤ **不猜「你应该记得」**：不读记忆层、不做遗忘衰减（那是 `memory-wear` 的事）。
 *   ⑥ **缺席逐条点名**：`thread-index` 不在就写清是哪一条。
 *   ⑦ **有界**：cap 默认 200，超出报 `truncated/hidden`。
 *   ⑧ **零模型、零时钟写**：`at` 只读 clock，取不到落 0。
 *   ⑨ **词表只一份**：三档中文名从本模块 `LEVEL_CN` 出，UI 不另写第二份。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 200;
  const LEVELS = ['seen', 'heard', 'inferred', 'unknown'];
  const LEVEL_CN = { seen: '亲见', heard: '听说', inferred: '推断', unknown: '判不出' };
  /** 线索来源（threads 的 reliability 五档）→ 亲历度。**跨表就这一处**。 */
  const SRC_MAP = {
    physical: 'seen',      // 物证在手
    testimony: 'heard',    // 人证：听人说的
    document: 'heard',     // 文书：读到的，不是亲历
    hearsay: 'heard',      // 传闻
    trace: 'inferred'      // 痕迹：靠推断
  };
  const stat = { builds: 0, lines: 0, absent: 0, lastReason: '', faults: {} };

  function num(v) { if (v === null || v === undefined || v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null; }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try { const t = Number(WA.clock && WA.clock.now('threadWitness')); return Number.isFinite(t) && t > 0 ? t : 0; }
    catch (e) { return 0; }
  }

  /** 暗流：按 visibility 五档映射（与 thread-index 的 awareOf 同源，但多出 direct→seen）。
   *  ⚠ `trace` 只有在**调用方明确给出**「有迹可循」时才判成 inferred：thread-index 的行
   *  只带 publicPlace，不带 public_trace —— 拿不到证据就报 unknown，不冒充推断。
   */
  function ofCurrent(visibility, hasTrace) {
    const v = String(visibility || '');
    if (v === 'direct') return { level: 'seen', why: '你亲历过（direct）' };
    if (v === 'known' || v === 'public') return { level: 'heard', why: '你已知情（' + v + '）' };
    if (v === 'trace') {
      return hasTrace
        ? { level: 'inferred', why: '只有痕迹可循（trace + public_trace）' }
        : { level: 'unknown', why: '标了 trace，但这条线的读面上没有「有迹可循」的证据字段' };
    }
    if (v === 'hidden') return { level: 'unknown', why: '这条线你看不见（hidden）—— 判不出不等于你推得出' };
    return { level: 'unknown', why: 'visibility 不在五档之内（' + (v || '空') + '）' };
  }

  function build(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || CAP)));
    const absent = [];
    let lines = Array.isArray(o.lines) ? o.lines : null;
    if (!lines) {
      if (!WA.threadIndex || typeof WA.threadIndex.build !== 'function') {
        absent.push({ source: 'thread-index', why: 'WA.threadIndex.build 缺席' });
        lines = [];
      } else {
        let b = null;
        try { b = WA.threadIndex.build({ cap: cap }); } catch (e) { b = null; fault('index-build'); }
        if (b && b.ok === true) lines = b.lines || [];
        else { absent.push({ source: 'thread-index', why: (b && b.reason) || 'build 未返回 ok' }); lines = []; }
      }
    }

    // 悬案的「最近一条线索来源」只在 listView 里；单独取一次，按 case id 建索引。
    const leadSrc = {};
    if (WA.threads && typeof WA.threads.listView === 'function') {
      let lv = null;
      try { lv = WA.threads.listView({ cap: 64 }); } catch (e) { lv = null; fault('threads-listview'); }
      if (lv && lv.ok === true) {
        (lv.rows || []).forEach(function (t) {
          if (t && t.id) leadSrc[String(t.id)] = String(t.lastLeadSource || '');
        });
      } else {
        absent.push({ source: 'threads.listView', why: (lv && lv.reason) || 'listView 未返回 ok' });
      }
    } else {
      absent.push({ source: 'threads.listView', why: 'WA.threads.listView 缺席（悬案来源判不出）' });
    }

    const rows = [];
    const counts = { seen: 0, heard: 0, inferred: 0, unknown: 0 };
    const byOwner = {};
    lines.forEach(function (l) {
      if (!l || !l.lineKey) return;
      let r = null;
      const owner = String(l.owner || '');
      if (owner === 'current') {
        r = ofCurrent(l.visibility, l.publicTrace === true || !!(l.evidence && l.evidence.publicTrace));
      } else if (owner === 'foreshadow') {
        r = { level: 'inferred', why: '伏笔是暗示，读者自己串起来' };
      } else if (owner === 'eccentric') {
        r = { level: 'heard', why: '市井怪谈是街面上传开的（听说）' };
      } else if (owner === 'sprout') {
        r = { level: 'heard', why: '支线是有人把事递到你面前（听说）' };
      } else if (owner === 'threads') {
        const src = leadSrc[String(l.ref || '')] || '';
        if (src && SRC_MAP[src]) r = { level: SRC_MAP[src], why: '最近一条线索来源：' + src };
        else r = { level: 'unknown', why: 'no-lead-source：这桩案子还没有线索来源，判不出你是亲见还是听说' };
      } else {
        r = { level: 'unknown', why: '未知 owner（' + (owner || '空') + '）' };
      }
      counts[r.level] = (counts[r.level] || 0) + 1;
      byOwner[owner] = byOwner[owner] || { seen: 0, heard: 0, inferred: 0, unknown: 0 };
      byOwner[owner][r.level]++;
      rows.push({ lineKey: String(l.lineKey), owner: owner, title: String(l.title || ''), level: r.level, why: r.why });
    });

    const shown = rows.slice(0, cap);
    stat.builds++;
    stat.lines += shown.length;
    stat.absent = absent.length;
    stat.lastReason = absent.length ? 'partial' : 'ok';
    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      lines: shown,
      counts: counts,
      byOwner: byOwner,
      levels: LEVELS.slice(),
      total: rows.length,
      absent: absent,
      cap: cap,
      truncated: rows.length > shown.length,
      hidden: Math.max(0, rows.length - shown.length)
    };
  }

  WA.threadWitness = {
    VERSION: VERSION,
    LEVELS: LEVELS.slice(),
    LEVEL_CN: Object.assign({}, LEVEL_CN),
    SRC_MAP: Object.assign({}, SRC_MAP),
    build: build,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-witness.js', { kind: 'engine', ver: VERSION });
  }
})();