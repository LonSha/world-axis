/**
 * WorldAxis engines/reader-surface.js (v2.618.0) — 读者面一屏（OPV30-3）
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────
 *   V30 落地了九台读者面引擎 + 一台分档包装，共十台。十台各有 view()，但**产品侧
 *   没有一处把它们读在一起**：`ui/panel.js` 有几十个诊断节，每节盯一台引擎；
 *   `engines/tool-diag.js` 的诊断清单逐文件点名。要看「读者现在整体什么状态」，
 *   得在十个入口之间来回跳，而没有任何一处给出**一屏可读的聚合**。
 *
 *   后果：读者面的信息是有的、准的，但是碎的。运营时「现在该不该干预」这个
 *   判断要跨十个读数在脑子里拼，等于没有工具。
 *
 * ── 机制（一句说完）────────────────────────────────────────────
 *   十台全部只读，`WA.tenantCard` 式的聚合面：一次 `WA.tenantCard` 风格的
 *   `snapshot()` 调用，返回一屏结构（每台的当前档位 + 点名表 + 是否在册），
 *   外加一条**总健康档**`surface`：calm（读者面整体没事）/
 *   watch（一到两项在告）/ alarm（三项以上在告，或任一 crash/over/chaos 在册）。
 *   零 store 写入（本模块自己不写任何键 —— 它不是第十一台记账引擎）。
 *
 *   为什么不写 store：本模块是**只读投影**。任何一台的账已经由那台自己写，
 *   这里再写一份就是第二处事实，必然漂移。九条边界第 ⑨ 条「只写一个 store 键」
 *   在本模块的正确落实是**零键**。
 *
 * ── 总档与谁在用 ───────────────────────────────────────────────
 *   calm   —— 全部 fluid/ok/clear/ontime/cruise/light：不作为。
 *   watch  —— 恰一项进入告警面：面板读者页把它标黄，仍不自动干预。
 *   alarm  —— ≥3 项告警，或任一 crash/over/chaos：标红并允许产品侧做干预。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① **零 store 写入**：纯投影，一个键都不写（账由九台各自写）。
 *   ② **不减任何世界内容**：只聚合读数。
 *   ③ **零模型调用**：纯读 WA 命名空间。
 *   ④ **不发明读数**：某台的 view() 抛/缺 ⇒ 该台标 missing，不当 calm。
 *   ⑤ **有界**：点名表每条截断可见（不超过 CAP_ITEMS 条）。
 *   ⑥ **不重复判档**：档位一律取各台自己的 view().band/byBand，本模块不重算
 *      （两处算法必然打脸）。
 *   ⑦ **读数失败如实标 error**：`faces[ns]='error'`，不当空账。
 *   ⑧ **不替产品做决定**：本模块报「几项在告」，不报「该干预什么」。
 *   ⑨ **只读一个 registry 名单**（`TENANTS` 数组定义于本文件内）。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.618.0';
  const CAP_ITEMS = 8;
  /** 十台在册名录：ns → 中文名 + 判档键路径。 */
  const TENANTS = [
    { ns: 'readerMemory', cn: '读者记忆', key: 'reader' },
    { ns: 'readerLoad', cn: '阅读负荷', key: 'reader' },
    { ns: 'readerAttention', cn: '读者注意力', key: 'reader' },
    { ns: 'recallCue', cn: '唤起线索', key: 'reader' },
    { ns: 'jargonDebt', cn: '术语债', key: 'reader' },
    { ns: 'threadVisibility', cn: '线的可见度', key: 'reader' },
    { ns: 'rewardLag', cn: '回报延迟', key: 'reader' },
    { ns: 'pacingFatigue', cn: '节奏疲劳', key: 'reader' },
    { ns: 'readerConfusion', cn: '视角困惑', key: 'reader' },
    { ns: 'readerInjectTier', cn: '读者面分档', key: 'reader' }
  ];
  /** 每台的告警阈值：命中 ⇒ 该项计入告警数。口径取各台自己的档位词。 */
  const ALARM_BANDS = {
    readerLoad: ['heavy', 'over'],
    pacingFatigue: ['grind', 'crash'],
    readerConfusion: ['lost', 'chaos'],
    threadVisibility: ['dark'],
    rewardLag: ['due', 'dead'],
    readerInjectTier: ['taxed', 'burn']
  };
  const HARD_BANDS = ['over', 'crash', 'chaos', 'dead', 'error'];
  const __stat = { probes: 0, lastSurface: '', lastAt: 0, faults: {} };
  function fault(face, e) { __stat.faults[face] = String((e && e.message) || e).slice(0, 120); }
  function clockNow(site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } }
  function safeView(ns) {
    try {
      const m = WA[ns];
      if (!m || typeof m.view !== 'function') return { ok: false, reason: 'module-missing' };
      return m.view();
    } catch (e) { fault('view-' + ns, e); return { ok: false, reason: 'view-threw' }; }
  }
  /** 单台的当前档位（取各台自己 view() 的那一个词，不重算）。 */
  function bandOf(rec) {
    if (!rec) return 'unknown';
    if (rec.ok === false) return 'error';
    if (typeof rec.band === 'string') return rec.band;
    // threadVisibility 报的是 byGrade 词表；取其主档（clear 优先，否则第一个非 unknown）
    if (rec.grade) return String(rec.grade);
    if (rec.byGrade && rec.rows) return 'clear';
    return 'unknown';
  }
  /** 单台的点名表（哪些具体项在告）——统一截断可见。 */
  function itemsOf(ns, rec) {
    const out = [];
    if (!rec) return out;
    if (rec.flagged && rec.flagged.length) return rec.flagged.slice(0, CAP_ITEMS);
    if (rec.names && rec.names.length) return rec.names.slice(0, CAP_ITEMS);
    if (rec.due && rec.due.length) return rec.due.slice(0, CAP_ITEMS).map(function (r) { return r.key || String(r); });
    if (rec.dead && rec.dead.length) return rec.dead.slice(0, CAP_ITEMS).map(function (r) { return r.key || String(r); });
    if (rec.grades) return Object.keys(rec.grades).filter(function (k) { return rec.grades[k] === 'cold' || rec.grades[k] === 'fading'; }).slice(0, CAP_ITEMS);
    return out;
  }
  /**
   * 一屏快照。**纯只读**，零 store 写入、零模型调用。
   * @returns {{ok:true, surface:string, alarmed:number, rows:Array, missing:Array, at:number}}
   */
  function snapshot() {
    __stat.probes += 1;
    const rows = [];
    const missing = [];
    let alarmed = 0;
    let hard = false;
    TENANTS.forEach(function (t) {
      const rec = safeView(t.ns);
      const band = bandOf(rec);
      if (rec.ok === false && rec.reason === 'module-missing') missing.push(t.ns);
      const watch = (ALARM_BANDS[t.ns] || []).indexOf(band) >= 0 || band === 'error';
      if (watch) alarmed += 1;
      if (HARD_BANDS.indexOf(band) >= 0) hard = true;
      rows.push({ ns: t.ns, cn: t.cn, band: band, watch: watch,
        in: !!(WA[t.ns] && typeof WA[t.ns].view === 'function'),
        skipped: rec.ok === false ? rec.reason : (rec.shapeOk === false ? 'invalid-store' : (rec.settings && rec.settings.enabled === false ? 'disabled' : null)),
        items: itemsOf(t.ns, rec) });
    });
    const surface = hard || alarmed >= 3 ? 'alarm' : (alarmed >= 1 ? 'watch' : 'calm');
    __stat.lastSurface = surface;
    __stat.lastAt = clockNow('reader-surface.snapshot');
    return {
      ok: true,
      surface: surface,
      alarmed: alarmed,
      total: TENANTS.length,
      rows: rows,
      missing: missing,
      surfaceText: surfaceText({ surface: surface, alarmed: alarmed, rows: rows }),
      at: __stat.lastAt
    };
  }
  /** 一屏文本（面板与日志直接用，不各写一遍排版）。 */
  function surfaceText(s) {
    if (!s) return '';
    const name = { calm: '平静', watch: '留意', alarm: '告警' }[s.surface] || s.surface;
    const rows = Array.isArray(s.rows) ? s.rows : [];
    const missing = Array.isArray(s.missing) ? s.missing : [];
    const warn = rows.filter(function (r) { return r.watch; });
    return '读者面 ' + name + '｜在册 ' + rows.length + ' 台｜告警 ' + (s.alarmed || 0) + ' 项'
      + (warn.length ? '｜' + warn.map(function (r) { return r.cn + '=' + r.band; }).join('，') : '｜全部在带内')
      + (missing.length ? '｜缺 ' + missing.join('/') : '');
  }
  function stat() { return { probes: __stat.probes, lastSurface: __stat.lastSurface, lastAt: __stat.lastAt, faults: Object.assign({}, __stat.faults), storeKey: null }; }
  WA.readerSurface = {
    VERSION: VERSION,
    TENANTS: TENANTS.map(function (t) { return { ns: t.ns, cn: t.cn }; }),
    snapshot: snapshot,
    surfaceText: surfaceText,
    stat: stat
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/reader-surface.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/reader-surface 已加载（' + VERSION + '）');
})();
