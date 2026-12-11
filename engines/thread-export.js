/**
 * WorldAxis engines/thread-export.js (v2.654.0) — EXV40-18 线导出
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `world-snapshot` 导的是**整个世界**；`checkpoints` 导的是**存档**。
 *   线轴没有独立快照 —— 于是「上个月那版线账长什么样」这件事，
 *   只能靠导一整份世界再从中挑，而世界快照里有大量与线无关的私货
 *   （正文、记忆、配置），对照时无法一眼看出「线变了还是别的东西变了」。
 *
 * ── 本模块只做一件事：把线轴拍成一张**可与外界对照的快照** ──
 *   `build()` 读 `threadIndex.build()`，按**白名单字段**抄成行，另给三样东西：
 *   ① `counts`（总数/实列/活跃/按 owner/按阶段词/按感知档）；
 *   ② `digest`（行内容的 FNV-1a 指纹）—— **同一份账两次导出指纹相同，账一动指纹就变**；
 *   ③ `at` + `complete/truncated/absent` —— 这份快照是完整的、还是缺了一角，逐条说清。
 *   导出**即**快照：本模块没有「保存」「覆盖」「版本号递增」，也没有写盘。
 *
 * ── 九条否定式边界（本模块存在的全部理由）──────────────────────────
 *   ① **零写**：一次 transact 都不开，四本账与索引一个字段都不碰（专锁 A 段逐字比对）。
 *   ② **白名单抄字段**：只抄 9 个已登记字段 + `evidence` 的**一层标量**；
 *      行上多出来的任何东西（函数、嵌套对象、运行期脏字段）一律不带出去（C 段）。
 *   ③ **不猜**：没有索引就拒收 `index-absent`，**不自己重读四源**拼一份「差不多的账」——
 *      那等于长出第二份字段词表（专锁 B1）。
 *   ④ **抛错照原样报**：索引抛错报 `index-throw` 并带原文，**不落成空态**（B3/B4）。
 *   ⑤ **不完整就说完整不了**：索引 `truncated` 或缺源，导出 `complete:false`，
 *      `absent[]` 逐条点名（D 段）。
 *   ⑥ **指纹只对行内容**：`at` 不进指纹，所以「同一份账、隔一分钟再导」指纹相同（E2）。
 *   ⑦ **指纹不是校验和承诺**：32 位，用来「看变没变」，不用来「证明没被改过」（注释与页面文案都这么说）。
 *   ⑧ **零时钟外写**：`at` 只读 clock，取不到落 0 且 `atKnown:false`。
 *   ⑨ **不估概率**：不产任何「这条线几成会兑现」，导出的只是别人已经算出来的字段。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const FORMAT = 'wa-thread-export';
  const FORMAT_VERSION = 1;
  const CAP = 240;
  // 白名单：顺序固定 —— 指纹与 JSON 的逐字稳定都靠它（不是第二份词表，取的正是 thread-index 的行字段名）。
  const FIELDS = ['lineKey', 'owner', 'ref', 'title', 'stage', 'stageWord', 'active', 'visibility', 'aware'];
  const stat = { builds: 0, refused: 0, lastReason: '', lastDigest: '', faults: {} };
  function num(v) { if (v === null || v === undefined || v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null; }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 120); }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try { const t = Number(WA.clock && WA.clock.now('threadExport')); return Number.isFinite(t) && t > 0 ? t : 0; }
    catch (e) { return 0; }
  }
  /**
   * 只留「能跟外界对照」的量：数字/字符串/布尔。
   *   为什么连一层对象也只抄标量：`evidence` 是各 owner 自己拼的袋子，
   *   把整个袋子端出去等于把别家的内部结构也导成了对外格式。
   */
  function flat(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const o = {};
    Object.keys(v).sort().forEach(function (k) {
      const x = v[k];
      if (x === null || x === undefined) return;
      if (typeof x === 'number') { if (Number.isFinite(x)) o[k] = x; return; }
      if (typeof x === 'boolean') { o[k] = x; return; }
      if (typeof x === 'string') o[k] = x.slice(0, 120);
    });
    return Object.keys(o).length ? o : null;
  }
  function pick(row) {
    const r = (row && typeof row === 'object') ? row : {};
    const out = {};
    FIELDS.forEach(function (k) {
      if (k === 'active') { out[k] = !!r[k]; return; }
      out[k] = clean(r[k], k === 'lineKey' ? 160 : 90);
    });
    if (!out.visibility) out.visibility = 'unknown';
    if (!out.aware) out.aware = 'unknown';
    const ev = flat(r.evidence);
    if (ev) out.evidence = ev;
    return out;
  }
  /**
   * 行内容指纹（FNV-1a 32）。
   *   **不含 `at`**：同一份账隔一分钟再导，指纹必须相同，否则「变了没有」这个问题永远答不了。
   */
  function digestOf(lines) {
    let s = '';
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      for (let j = 0; j < FIELDS.length; j++) s += String(l[FIELDS[j]]) + '\u0001';
      s += JSON.stringify(l.evidence || null) + '\u0002';
    }
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }
  function refuse(code, why) {
    stat.refused++; stat.lastReason = code; fault(code);
    return { ok: false, reason: code, why: why, lines: [], counts: {} };
  }
  /**
   * 拍一张线轴快照（只读）。
   *   `cap` 只截「抄几行」，总数照索引如实报 —— 截断不许把总数也截了。
   */
  function build(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || CAP)));
    if (!WA.threadIndex || typeof WA.threadIndex.build !== 'function') {
      return refuse('index-absent', '线轴索引未装载（engines/thread-index.js）—— 这不是「线轴是空的」，是这一份导不出来');
    }
    let r = null;
    try { r = WA.threadIndex.build({ cap: cap }); }
    catch (e) { return refuse('index-throw', '线轴索引抛错：' + clean(e && (e.message || e), 160)); }
    if (!r || r.ok !== true) {
      const code = clean(r && r.reason, 40) || 'index-unavailable';
      return refuse(code, '线轴索引没给出账（' + code + '）');
    }
    const rows = Array.isArray(r.lines) ? r.lines : [];
    const lines = rows.map(pick);
    const byOwner = {}, byStage = {}, byAware = {};
    let active = 0;
    lines.forEach(function (l) {
      byOwner[l.owner] = (byOwner[l.owner] || 0) + 1;
      byStage[l.stageWord] = (byStage[l.stageWord] || 0) + 1;
      byAware[l.aware] = (byAware[l.aware] || 0) + 1;
      if (l.active) active++;
    });
    const absent = (Array.isArray(r.absent) ? r.absent : []).map(function (x) {
      return { source: clean(x && x.source, 40), why: clean(x && x.why, 120) };
    });
    const totalNum = num(r.counts && r.counts.total);
    const total = totalNum == null ? lines.length : totalNum;
    const truncated = r.truncated === true || total > lines.length;
    const at = nowAt();
    const payload = {
      ok: true,
      format: FORMAT,
      formatVersion: FORMAT_VERSION,
      version: VERSION,
      at: at,
      atKnown: at > 0,
      lines: lines,
      counts: {
        total: total,
        listed: lines.length,
        active: active,
        byOwner: byOwner,
        byStage: byStage,
        byAware: byAware
      },
      complete: !truncated && absent.length === 0,
      truncated: truncated,
      hidden: Math.max(0, total - lines.length),
      absent: absent,
      cap: cap,
      digest: digestOf(lines)
    };
    stat.builds++;
    stat.lastDigest = payload.digest;
    stat.lastReason = payload.complete ? 'ok' : 'partial';
    return payload;
  }
  /** 给下载出口用的字符串形态：键序由 build 决定，逐字稳定。 */
  function toJSON(opt) { return JSON.stringify(build(opt)); }
  WA.threadExport = {
    VERSION: VERSION,
    FORMAT: FORMAT,
    FORMAT_VERSION: FORMAT_VERSION,
    FIELDS: FIELDS.slice(),
    build: build,
    toJSON: toJSON,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-export.js', { kind: 'engine', ver: VERSION });
  }
})();
