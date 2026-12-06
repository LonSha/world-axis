/**
 * WorldAxis core/usage-meter.js (v2.646.0) — 本机使用面读数
 *
 * ── 它回答哪两个问题 ────────────────────────────────────────────
 *   本仓的判据体系极强于「防退化」，弱于「指方向」：一个没人打开过的页、一台产出
 *   从未进过正文的引擎，与一台天天被用的引擎，**在回归里的读数完全一样**。
 *   本文件只补两个此前**没有任何聚合读数**的事实：
 *     ① 二十四页里，玩家**真正打开过**哪几页（设计者心里的「主界面」是不是主界面）；
 *     ② 引擎的产出**真的进过正文**吗（进过几轮 / 哪几个源从未进过）。
 *   ② 的边界要说清：`lastInjection.hosted` 与 `lastInjection.sources` 早就逐轮记着
 *   「这一轮送了什么」，所以缺的**不是**逐轮证据，而是**跨轮聚合** —— 逐轮记录只能回答
 *   「上一轮怎么样」，回答不了「这台引擎这三周有用过吗」。①则此前完全零读数：手札的
 *   `pref.tab` 只记「现在停在哪一页」，一旦换页就把上一页覆盖掉，历史一次都不留。
 *   两个都是**本机**事实，不出站、不上报、不进存档。
 *
 * ── 三条硬约束（专锁逐条验）────────────────────────────────────
 *   · 不出站：本文件不出现 fetch / XMLHttpRequest / sendBeacon / WebSocket 字样，
 *     也不 import 任何网络模块。读数只写到本机浏览器存储。
 *   · 不参与判定：只在两处**已经很热**的路径上记一笔（手札切页 / 注入落地），
 *     读写都不改变任何引擎的输出；记不住（存储满、总线缺席）也只降级为「本次会话
 *     内仍生效」，绝不让统计失败影响推演。这是**观测者不许污染被观测者**。
 *   · 有上限：页键 ≤ 64、源键 ≤ 128，超出后**新键不再进**（不是淘汰旧键 ——
 *     淘汰会让读数变成「最近这些」，而问题问的是「总量」）。
 *
 * ── 为什么走 settingsBus 而不是裸 localStorage ──────────────────
 *   与 ui/journal.js 同一条裁决（CI 有「旁路写」负向判据）：绕开总线就没有
 *   写后读回校验、失败分桶与结构指纹，用户「关掉手札」在诊断里会变成「没有发生过」。
 *   本文件是全仓唯一新增的读写点，故一并继承那条纪律。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.646.0';
  const KEY = 'worldaxis_usage_meter_v1';
  const MAX_PAGES = 64;
  const MAX_SOURCES = 128;
  const MAX_NAME = 24;

  function blank() {
    return { v: 1, since: null, pages: {}, rounds: 0, hitRounds: 0, canceled: 0, items: 0, sources: {} };
  }

  // 登记项：def 只用于「缺键时给缺省」，结构是扁平的（pages/sources 是字典，normalize
  //   对未声明键「原样」处理，故嵌套字典可以存活）；不声明 enums/bounds —— 这两个面
  //   的取值域是开放的（页 id 来自 ui/journal.js 的 TABS，源名来自各引擎的字面量）。
  const reg = {
    key: KEY,
    def: blank(),
    module: 'usageMeter'
  };
  // 幂等登记（filter+concat）：重复登记在 settingsBus.selfCheck() 里是 error 级阻断项。
  WA.__settingsRegs = (WA.__settingsRegs || []).filter(function (r) {
    return !r || r.key !== KEY;
  }).concat([reg]);

  let cache = null;

  /** 非负整数化：任何脏值（字符串/NaN/负数/Infinity）都归 0，绝不把 NaN 写进存档。 */
  function num(v) {
    const n = Number(v);
    return (isFinite(n) && n > 0) ? Math.floor(n) : 0;
  }

  /**
   * 名字清洗。**不能只用 ASCII 白名单** —— 注入源的取值是中文（「章节」「连续性约束」
   *   「变量驱动」…，见 engines/*.js 的 ctx.injections.push）。首版曾写 /^[a-z0-9_-]+$/
   *   把全部中文源压成 unnamed，表现为「有 27 轮进过正文，但没有任何一个源」。
   */
  function clampName(v) {
    const s = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!s) return '';
    return s.length > MAX_NAME ? s.slice(0, MAX_NAME) : s;
  }

  /** 字典整形：键清洗 + 值整数化 + 上限截断（上限按「键的出现次序」，确定性）。 */
  function shape(v, cap) {
    const out = {};
    if (!v || typeof v !== 'object') return out;
    const keys = Object.keys(v);
    for (let i = 0; i < keys.length && Object.keys(out).length < cap; i++) {
      const k = clampName(keys[i]);
      const n = num(v[keys[i]]);
      if (!k || n <= 0) continue;
      out[k] = n;
    }
    return out;
  }

  function load() {
    if (cache) return cache;
    let raw = null;
    try {
      if (WA.settingsBus && typeof WA.settingsBus.read === 'function') raw = WA.settingsBus.read(reg);
    } catch (e) { raw = null; }
    const out = blank();
    if (raw && typeof raw === 'object') {
      out.since = num(raw.since) || null;
      out.rounds = num(raw.rounds);
      out.hitRounds = num(raw.hitRounds);
      out.canceled = num(raw.canceled);
      out.items = num(raw.items);
      out.pages = shape(raw.pages, MAX_PAGES);
      out.sources = shape(raw.sources, MAX_SOURCES);
    }
    cache = out;
    return out;
  }

  function clone(d) {
    return {
      v: 1,
      since: d.since,
      pages: Object.assign({}, d.pages),
      rounds: d.rounds,
      hitRounds: d.hitRounds,
      canceled: d.canceled,
      items: d.items,
      sources: Object.assign({}, d.sources)
    };
  }

  /**
   * 当前时间：走时间源单一出口（core/clock.js），缺席时退回墙钟。
   * ⚠ 形态是硬约束：全仓判据（tests/run.js 的 K20）只认
   *   `WA.clock ? … : Date.now()` 这一种兜底形态，其余一律判「裸调」。
   *   改写成 try/typeof 反而会红 —— 那不是判据太严，而是「裸调绕过冻结，
   *   回放对不上时只能全库通读」。core/rand.js 里五处也是这一形态。
   */
  function wallNow() {
    return (WA.clock ? WA.clock.wallNow() : Date.now());
  }

  function save(next) {
    cache = next;
    try {
      if (WA.settingsBus && typeof WA.settingsBus.saveOrThrow === 'function') {
        const r = WA.settingsBus.saveOrThrow(reg, next);
        if (r && r.ok === false && WA.log) {
          WA.log('warn', 'usageMeter: 读数未落盘（' + (r.reason || '?') + '，本次会话内仍生效）', null);
        }
        return r || { ok: false };
      }
      if (WA.log) WA.log('warn', 'usageMeter: 读数未落盘——设置总线未装载（本次会话内仍生效）', null);
    } catch (e) {
      if (WA.log) WA.log('warn', 'usageMeter: 读数写盘异常', e);
    }
    return { ok: false };
  }

  /**
   * 记一次「某一页被打开」。由 ui/journal.js 的 go(id) 调用（切页的唯一入口）。
   * @returns {number|null} 该页累计次数；被上限挡下时返回 null（**不静默返回 0**——
   *   0 会被读成「这一页一次也没打开过」）。
   */
  function bumpPage(id) {
    const k = clampName(id);
    if (!k) return null;
    const d = load();
    if (d.pages[k] == null && Object.keys(d.pages).length >= MAX_PAGES) return null;
    const next = clone(d);
    next.pages[k] = num(next.pages[k]) + 1;
    next.since = d.since || wallNow();
    save(next);
    return next.pages[k];
  }

  /**
   * 记一轮生成：`items` 是**真正落地**的注入项（core/interceptor.js 在 applyInjections
   *   之后传入 ctx.injections）。空数组也是有效记账 —— rounds 是分母，没有分母的
   *   「成功率」是缺读数。
   * @param {Array<{source?:string, content?:string}>} items
   * @param {{canceled?:boolean}} [opts]
   * @returns {{rounds:number, landed:number}}
   */
  function bumpInject(items, opts) {
    const d = load();
    const next = clone(d);
    next.since = d.since || wallNow();
    if (opts && opts.canceled) {
      // 一致性屏障取消本轮注入：这一轮世界状态**没有**进正文。记在 canceled 上，
      //   而不是混进 hitRounds 的分子或分母 —— 「没产出」与「产出了被拦下」是两件事。
      next.canceled = num(d.canceled) + 1;
      save(next);
      return { rounds: next.rounds, landed: 0 };
    }
    next.rounds = num(d.rounds) + 1;
    const seen = {};
    let landed = 0;
    const list = Array.isArray(items) ? items : [];
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it) continue;
      const content = (typeof it.content === 'string') ? it.content.trim() : '';
      if (!content) continue;
      landed++;
      const s = clampName(it.source) || '未命名';
      seen[s] = true;
    }
    if (landed > 0) {
      next.hitRounds = num(d.hitRounds) + 1;
      next.items = num(d.items) + landed;
      const keys = Object.keys(seen);
      for (let i = 0; i < keys.length; i++) {
        const s = keys[i];
        if (next.sources[s] == null && Object.keys(next.sources).length >= MAX_SOURCES) continue;
        next.sources[s] = num(next.sources[s]) + 1;
      }
    }
    save(next);
    return { rounds: next.rounds, landed: landed };
  }

  /**
   * 只读视图。**每个字段都有消费点**（ui/settings.js 的「本机使用读数」段 +
   *   tests/usage-meter-v2646.js），不许出现「声明了没人读」的字段。
   * @returns {{since:number|null, pages:object, pageCount:number, topPage:object|null,
   *            rounds:number, hitRounds:number, canceled:number, items:number,
   *            sources:object, silentSources:string[]}}
   */
  function read() {
    const d = load();
    const pageIds = Object.keys(d.pages);
    let topPage = null;
    pageIds.forEach(function (id) {
      if (!topPage || d.pages[id] > topPage.n) topPage = { id: id, n: d.pages[id] };
    });
    return {
      since: d.since,
      // pages 是原始直方图（页 id → 次数）。**不另给 pageCount**：两个字段说的是同一件事，
      //   只会有一个人被消费、另一个变成「声明了没人读」的死字段（本仓 dead-export-gate
      //   正是抓这个）。调用方要个数就 Object.keys(pages).length。
      pages: Object.assign({}, d.pages),
      topPage: topPage,
      rounds: d.rounds,
      hitRounds: d.hitRounds,
      canceled: d.canceled,
      items: d.items,
      sources: Object.assign({}, d.sources),
      // landedSources = 「真进过正文的源」名单（= sources 的键）。另给一份键数组是因为
      //   调用方要排序/做集合运算，不该每次自己 Object.keys 一遍；它**不是**「沉默的源」——
      //   本模块不记「尝试过但没产出」的源（那需要改各引擎的调用面，属另一件事），
      //   所以「哪一台从不产出」只能拿这份名单去**减**注入通道台账（tests/v11-source-contract.js
      //   的 SOURCES），本模块不做二次解释、不冒充知道。
      landedSources: Object.keys(d.sources)
    };
  }

  WA.usageMeter = {
    VERSION: VERSION,
    bumpPage: bumpPage,
    bumpInject: bumpInject,
    read: read
  };
})();
