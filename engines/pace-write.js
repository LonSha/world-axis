/**
 * WorldAxis engines/pace-write.js (v2.651.0) — EXV38-15 调张弛写口
 *
 * ── 它治什么（缺口，开工前现场读数）────────────────────────────────
 *   本仓有两个「手感档」的东家，**都不是玩家能显式拨的**：
 *     · `story-tone`（v2.130.0）有 `set(person, tone)` / `get(person)`，档位是有限枚举
 *       `natural / warm / conflict / tragic`，写路径走 `store.transact` + `evict.array`
 *       —— **它是本仓唯一真正落盘的倾向写口**。但它的词是「倾向」，不是「节奏」：
 *       玩家心里的那句话是「这一段我想缓一缓 / 紧一紧」，不是「这本戏要走温暖向好」。
 *       而 `tragic` 一旦被当成「紧」的档位，手感旋钮就变成了结局旋钮。
 *     · `rhythm-loop`（v2.129.0）有相位（Inhale / Hold / Exhale / Pause），但它的边界第 3 条
 *       写着「`step` 不接受调用方指定目标相位」——单向推进，**刻意不给外部设相位**。
 *       所以「我想缓一缓」不能、也不该落成「强行把相位拨到 Pause」。
 *     · `arc-guide`（v2.532.0）只有 `plan` / `parseBeat` / `parseArc` / `keysOf`，零写口。
 *   结论（铁律 7）：既有 owner 都接不住「玩家显式拨张弛」，但 `story-tone` **接得住这次写**
 *   —— 它是同一件事的落点（倾向 = 长线手感），只是缺少「按手感词翻译」的这一层。故本台
 *   **只做翻译 + 自裁剪 + 台账**，一次写入全程透传 owner，不另立第二套枚举、不自己碰 store。
 *
 * ── 自裁剪（本台唯一的判断，逐条给理由）────────────────────────────
 *   只接受三档，且**刻意不提供 `tragic` 一档**：
 *     · `loosen`（缓一缓）→ `warm`：留出和解、共处与转机，压力松一档；
 *     · `steady`（稳着来）→ `natural`：不预设倾向，回到默认手感；
 *     · `tighten`（紧一紧）→ `conflict`：矛盾要真、代价要付，允许愈演愈烈。
 *   为什么 `tragic` 不进这张表：悲剧是**走向**不是**节奏**。把「紧一紧」映射到悲剧倾向，
 *   等于让一个「这一段写紧一点」的动作顺手改变了整本书的结局档 —— 那是本仓反复付过价的
 *   「手感旋钮伪装成结局旋钮」。真要悲剧倾向，走 `story-tone` 自己的 `set`（那是显式意图）。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   1 **不自己写 store**：零 `store.transact`、零 `draft.`。写入只有一条路：`WA.storyTone.set`。
 *   2 **不改 owner 的枚举**：档位表原样用 owner 的 `TONES`（`set` 自己会拒收枚举外的值），
 *      本台不 `Object.assign` 到 owner 上、不往它的行里塞自定义字段。
 *   3 **拒收原样透传**：owner 回 `disabled` / `bad-value` / `store-unavailable`，本台一字不改
 *      地报成 `owner-rejected` 并带 `detail`，不吞成「成功」。
 *   4 **台账是交互痕迹、不落盘**：`history(n)` 只是本进程最近 32 次拨动（谁、为什么、拨到哪），
 *      真源始终是 owner 的行表（`storyTone.list()`）—— 台账重开就空，不会假装「记得」。
 *   5 `current(who)` **不做反推断**：读到 `tragic` 就说「这不是调张弛设的」（`pace: null`），
 *      不把它读成「紧一紧」。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_pacewrite_settings_v1';
  const DEF = { enabled: true, maxLog: 32 };
  const __REG = { key: LS_KEY, def: DEF, module: 'paceWrite', bounds: { maxLog: [4, 128] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  let SHADOW = null;

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF, SHADOW || {});
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function saveSettings(next) {
    if (!WA.settingsBus) { SHADOW = Object.assign({}, settings(), next || {}); return { ok: true }; }
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, Object.assign({}, settings(), next || {})));
  }

  const stat = { sets: 0, refusals: 0, reads: 0, lastReason: '', faults: {} };
  function fault(k, e) { stat.faults[k] = (stat.faults[k] || 0) + 1; }

  /**
   * 三档手感 → owner 的倾向档。顺序即「从松到紧」。
   * `tragic` 刻意缺席（见文件头「自裁剪」）。
   */
  const PACES = [
    { key: 'loosen', cn: '缓一缓', tone: 'warm', why: '留出和解、共处与转机：压力松一档' },
    { key: 'steady', cn: '稳着来', tone: 'natural', why: '不预设倾向：回到默认手感' },
    { key: 'tighten', cn: '紧一紧', tone: 'conflict', why: '矛盾要真、代价要付：允许愈演愈烈' }
  ];
  const PACE_OF = {}; PACES.forEach(function (p) { PACE_OF[p.key] = p; });
  const PACE_OF_TONE = {}; PACES.forEach(function (p) { PACE_OF_TONE[p.tone] = p.key; });

  // 交互痕迹（进程态，不落盘；真源是 owner 的行表）
  const LOG = [];

  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }

  function ownerReady() { return !!(WA.storyTone && typeof WA.storyTone.set === 'function' && typeof WA.storyTone.get === 'function'); }

  /** 拨一格。`who` 省略 = 全体（owner 自己会把空键归一成 `*`）。 */
  function setPace(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refusals++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const pace = clean(s.pace, 16).toLowerCase();
    const row = PACE_OF[pace];
    if (!row) {
      stat.refusals++; stat.lastReason = 'bad-value';
      return { ok: false, reason: 'bad-value', known: PACES.map(function (p) { return p.key; }),
        hint: '手感只有三档：loosen（缓一缓）/ steady（稳着来）/ tighten（紧一紧）。'
          + 'tragic 不在手感里 —— 那是走向，要走 story-tone 自己的 set' };
    }
    if (!ownerReady()) {
      stat.refusals++; stat.lastReason = 'owner-absent';
      return { ok: false, reason: 'owner-absent',
        hint: 'story-tone 没装载：这一拨没有落点（本台不自己写 store 冒充成功）' };
    }
    const who = clean(s.who, 60);
    let r = null;
    try { r = WA.storyTone.set(who, row.tone); } catch (e) { fault('owner-throw', e); }
    if (!r || r.ok !== true) {
      stat.refusals++; stat.lastReason = 'owner-rejected';
      return { ok: false, reason: 'owner-rejected', pace: pace,
        detail: String((r && (r.reason || r.hint)) || 'owner-threw'),
        hint: 'story-tone 拒收：' + String((r && (r.reason || r.hint)) || 'owner-threw') + ' —— 原样透传，不吞' };
    }
    const at = Number.isFinite(Number(s.at)) ? Number(s.at) : null;
    LOG.unshift({ pace: pace, paceCn: row.cn, tone: row.tone, who: clean(s.who, 60) || '*',
      why: clean(s.why, 80), at: at });
    while (LOG.length > Math.max(1, Math.floor(cfg.maxLog))) LOG.pop();
    stat.sets++; stat.lastReason = pace;
    return { ok: true, pace: pace, paceCn: row.cn, tone: row.tone,
      toneLabel: String((r && r.label) || ''), who: String((r && r.person) || '*'),
      back: { at: at, why: clean(s.why, 80) },
      text: '已拨到「' + row.cn + '」：' + row.why + '（落点 story-tone = ' + row.tone + '）' };
  }

  /** 此刻的手感档：**只看 owner 的行表**，并把不能反读的档如实标明。 */
  function current(who) {
    stat.reads++;
    if (!ownerReady()) {
      return { ok: false, reason: 'owner-absent', hint: 'story-tone 没装载：读不到此刻的手感档' };
    }
    let g = null;
    try { g = WA.storyTone.get(who); } catch (e) { fault('owner-throw', e); }
    if (!g || typeof g.tone !== 'string') {
      return { ok: false, reason: 'owner-threw', hint: 'story-tone.get 没给出读数' };
    }
    const pace = PACE_OF_TONE[g.tone] || null;
    return { ok: true, tone: g.tone, toneLabel: String(g.label || ''),
      explicit: g.explicit === true, from: String(g.from || ''),
      pace: pace, paceCn: pace ? PACE_OF[pace].cn : null,
      note: pace ? '' : ('「' + g.tone + '」不是调张弛设的档（本台只写 warm / natural / conflict）'
        + ' —— 不反读成缓/紧，那是走向不是节奏') };
  }

  function history(n) {
    const lim = Number.isFinite(Number(n)) && Number(n) > 0 ? Math.floor(Number(n)) : LOG.length;
    return { ok: true, count: Math.min(lim, LOG.length), rows: LOG.slice(0, lim).map(function (r) { return Object.assign({}, r); }) };
  }

  function plan() {
    return { ok: true, rows: PACES.map(function (p) {
      return { key: p.key, cn: p.cn, tone: p.tone, why: p.why };
    }), excluded: [{ tone: 'tragic', why: '悲剧是走向不是节奏：手感旋钮不许顺手改结局' }] };
  }

  function view() {
    const cfg = settings();
    const cur = current();
    return { enabled: !!cfg.enabled, maxLog: cfg.maxLog, current: cur,
      plan: plan(), log: history(8),
      text: cur.ok ? ('此刻：' + (cur.paceCn || ('（' + cur.tone + '，不属手感三档）'))) : '此刻读不到（story-tone 缺席）' };
  }
  function statView() { return Object.assign({ log: LOG.length }, stat, { faults: Object.assign({}, stat.faults) }); }
  function reset() {
    LOG.length = 0;
    stat.sets = 0; stat.refusals = 0; stat.reads = 0; stat.lastReason = ''; stat.faults = {};
    return { ok: true };
  }

  WA.paceWrite = {
    VERSION: VERSION,
    PACES: PACES.map(function (p) { return p.key; }),
    setPace: setPace, current: current, history: history, plan: plan, view: view,
    getSettings: settings, setSettings: saveSettings,
    stat: statView, reset: reset
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/pace-write.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/pace-write 已加载（' + VERSION + '）');
})();