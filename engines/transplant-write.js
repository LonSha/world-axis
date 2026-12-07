/**
 * WorldAxis engines/transplant-write.js (v2.651.0) — EXV38-18 分支对照搬运写口
 *
 * ── 它治什么（缺口，开工前现场读数）─────────────────────────────────
 *   本仓已经能「看出两条平行线差在哪」（`branchDiff.semanticDiff` / `triDiff`），
 *   也能「把另一条线的一件事塞进某个人的脑子」（`branchTransplant.transplantFact`）。
 *   缺的是中间那一步：**先给你看这一搬会发生什么，你点头了才落笔，落错了能撤回**。
 *   现状三个具体窟窿：
 *     · `branchTransplant`（v2.319.0）只有一个 `transplantFact`，**没有预演口**
 *       —— 你只能先写进去才知道 clarity 是多少、dissonance 涨到几；
 *     · 它**没有删口**：写进去的 `implantedMemories` 条目和 +5 的 `cognitiveDissonance`
 *       在 owner 面上**无法撤回**（本台回退只能精确改容器，见下「回退」段）；
 *     · `branchDiff.transplant` 是只读计划（readOnly:true），它给「要不要搬」，
 *       但**没有一个口把「搬」变成带握手的一次事务**。
 *   结论（铁律 7）：**写仍走 owner 的 `transplantFact`**（不新建第二套植入逻辑，
 *   否则 clarity 衰减、上限裁剪、dissonance 换算会出现两份真相）；本台只补三件
 *   owner 没有的东西：预演、握手、回执与回退。
 *
 * ── 一次搬运的四段 ────────────────────────────────────────────────
 *   ① `draft(spec)` —— **纯函数式预演，零世界写**。复算 owner 的 clarity 公式
 *      （`max(10, min(100, floor(100/depth)))`，与 branch-transplant.js:67 同式），
 *      列出会被拒的三项缺口（actor / branch / fact），标注这次要付的代价
 *      （dissonance +5、记忆池动一格）。**不调 owner、不碰 store**。
 *   ② `commit(spec)` —— 真搬。两条前置：`requireConfirm` 开着就必须带 `confirm:true`
 *      （不带就回 `{ ok:false, needsConfirm:true, plan }`，**这不是拒收码，是握手**）；
 *      `dryRun:true` 时只出对照、恒不写。真写只调 `transplantFact` 一次。
 *   ③ `history()` —— 本台自己的回执账（最近在前，受 `maxHistory` 限）。**只记我搬的**。
 *   ④ `undo(receiptId)` —— 按回执精确撤回：从 `store.actors[actorId].implantedMemories`
 *      里摘掉**那条 id 对得上的**条目，并把 `cognitiveDissonance` 减回 5（floor 0）。
 *      三道守卫：记账里没有这条（不是本台搬的，**绝不碰别人的植入**）、
 *      记忆已被 owner 上限挤出、超过 `undoWindowMin`。
 *
 * ── 三条否定式边界 ────────────────────────────────────────────────
 *   ① **不预演别人的判断**：clarity 用 owner 的公式复算，但真值一律以 `commit` 后
 *      owner 回的 `memory` 为准 —— 预演与实写不一致时，回执记的是**实写值**，
 *      并在 `drift` 里写明两者差多少（不静默以预演冒充结果）。
 *   ② **不冒充可撤销**：owner 没有删口，回退是**本台直接改容器**，故回执必带
 *      `undoBy:'container'` 与容器路径；若 store 缺席或结构变了，
 *      回退必须**如实失败**（`owner-absent`），不许返回 ok 却什么也没撤。
 *   ③ **拒收码不另起一套**：只用仓里已有见证的四个码（disabled / bad-value /
 *      owner-absent / owner-rejected），细分理由进 `detail`。
 *      握手不是拒收，用 `needsConfirm` 字段而不是编一个码。
 *
 * ── 导出面 ────────────────────────────────────────────────────────
 *   `draft(spec)` / `commit(spec)` / `undo(receiptId)` / `history()`
 *   `view()` / `getSettings` / `setSettings` / `stat()` / `reset()`
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_transplantwrite_settings_v1';
  const DEF = { enabled: true, requireConfirm: true, dryRunByDefault: false,
    maxHistory: 20, undoStep: 5, undoWindowMin: 60 };
  const __REG = { key: LS_KEY, def: DEF, module: 'transplantWrite',
    bounds: { maxHistory: [5, 80], undoStep: [0, 20], undoWindowMin: [1, 1440] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  let SHADOW = null;

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF, SHADOW || {});
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function saveSettings(next) {
    if (!WA.settingsBus) { SHADOW = Object.assign({}, settings(), next || {}); return { ok: true }; }
    return WA.settingsBus.saveOrThrow(__REG,
      WA.settingsBus.normalize(__REG, Object.assign({}, settings(), next || {})));
  }

  const stat = { drafted: 0, committed: 0, undid: 0, refusals: 0, lastReason: '', faults: {} };
  function fault(k, e) { stat.faults[k] = (stat.faults[k] || 0) + 1; }
  function clean(v, max) {
    if (WA.inputGuard && typeof WA.inputGuard.text === 'function') return WA.inputGuard.text(v, max || 80);
    return String(v == null ? '' : v).slice(0, max || 80);
  }
  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }
  function now(site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } }
  const LEDGER = [];      // 本台回执账（只记本台搬的），最近在前

  /** owner 的 clarity 公式（branch-transplant.js:66-67 同式，复算不新造）。 */
  function clarityOf(depth) {
    const d = (num(depth) === null || !(num(depth) > 0)) ? 1 : Math.max(1, Number(depth));
    return Math.max(10, Math.min(100, Math.floor(100 / d)));
  }

  /** ① 预演：零写、不调 owner、不碰 store。 */
  function draft(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refusals++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const actorId = clean(s.actorId || s.who, 60).trim();
    const sourceBranch = clean(s.sourceBranch || s.fromBranch, 60).trim();
    const factText = clean(s.factText || s.fact, 200).trim();
    const gaps = [];
    if (!actorId) gaps.push('actor');
    if (!sourceBranch) gaps.push('branch');
    if (!factText) gaps.push('fact');
    const depth = num(s.divergenceDepth);
    stat.drafted++;
    stat.lastReason = gaps.length ? 'gaps' : 'ok';
    return {
      ok: gaps.length === 0,
      mode: 'contrast',
      wrote: false,
      gaps: gaps,
      plan: {
        actorId: actorId, sourceBranch: sourceBranch, factText: factText,
        divergenceDepth: (depth === null ? 1 : Math.max(1, depth)),
        clarity: clarityOf(depth),
        cost: { dissonance: cfg.undoStep, memorySlot: 'implantedMemories +1（owner 上限 20 条，满则挤掉最早一条）' },
        reversibility: cfg.undoStep > 0
          ? '可回退：回执里的 id 能精确摘回，dissonance 减 ' + cfg.undoStep + '（窗口 ' + cfg.undoWindowMin + ' 分钟）'
          : '可回退：能摘回记忆，但 dissonance 不减（undoStep=0）'
      },
      text: gaps.length
        ? ('对照跑不起来：缺 ' + gaps.join(' / ') + ' —— 本台不替你补')
        : ('若现在搬：' + actorId + ' ← 「' + factText + '」（清晰度 ' + clarityOf(depth)
           + '，dissonance +' + cfg.undoStep + '）')
    };
  }

  function owner() {
    const BT = WA.branchTransplant;
    if (!BT || typeof BT.transplantFact !== 'function') return null;
    return BT;
  }

  /** ② 真搬：握手 → owner 一次 → 记账。 */
  function commit(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refusals++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const plan = draft(s);
    if (!plan.ok) {
      // 预演就缺件：不调 owner（owner 也会拒，但拒在更深的层，理由更含糊）
      stat.refusals++; stat.lastReason = 'gaps';
      return { ok: false, reason: 'bad-value', detail: '对照缺件：' + plan.gaps.join(' / '), plan: plan.plan };
    }
    const dry = (s.dryRun === true) || (cfg.dryRunByDefault && s.dryRun !== false);
    if (dry) { stat.lastReason = 'contrast'; return { ok: true, wrote: false, mode: 'contrast', plan: plan.plan, text: plan.text }; }
    if (cfg.requireConfirm && s.confirm !== true) {
      // 握手：不是拒收，是把「要点一次头」摆到调用方面前
      stat.lastReason = 'needs-confirm';
      return { ok: false, needsConfirm: true, wrote: false, plan: plan.plan,
        text: '还没点头：' + plan.text + '。带 confirm:true 再来一次才落笔' };
    }
    const BT = owner();
    if (!BT) {
      stat.refusals++; stat.lastReason = 'owner-absent';
      return { ok: false, reason: 'owner-absent', hint: 'branch-transplant 没装载：植入面无写口，本台不自己造一套' };
    }
    let r = null;
    const at = now('transplantWrite');
    try {
      r = BT.transplantFact({
        actorId: plan.plan.actorId, sourceBranch: plan.plan.sourceBranch,
        factText: plan.plan.factText, divergenceDepth: plan.plan.divergenceDepth, at: at
      });
    } catch (err) { fault('transplantFact', err); }
    if (!r || r.ok !== true) {
      stat.refusals++; stat.lastReason = 'owner-rejected';
      return { ok: false, reason: 'owner-rejected',
        ownerReason: String((r && r.reason) || 'threw'),
        hint: 'owner 自己拒了 —— 本台不改它的判据，只把你的原话带回去' };
    }
    const mem = r.memory || {};
    const realClarity = num(mem.clarity);
    const drift = (realClarity === null) ? null : (realClarity - plan.plan.clarity);
    const receipt = {
      id: 'tw_' + at + '_' + clean(mem.id || 'x', 40).replace(/[^\w-]/g, '').slice(-6),
      actorId: plan.plan.actorId,
      sourceBranch: plan.plan.sourceBranch,
      factText: plan.plan.factText,
      memoryId: clean(mem.id, 60),
      clarity: realClarity,
      drift: drift,
      dissonanceAfter: num(r.cognitiveDissonance),
      at: at,
      undoBy: 'container',
      undoPath: 'store.actors[' + plan.plan.actorId + '].implantedMemories',
      undone: false
    };
    LEDGER.unshift(receipt);
    if (LEDGER.length > cfg.maxHistory) LEDGER.length = cfg.maxHistory;
    stat.committed++; stat.lastReason = 'ok';
    return {
      ok: true, wrote: true, mode: 'transplant', receipt: receipt, plan: plan.plan, drift: drift,
      text: '已搬：' + receipt.actorId + ' 记住「' + receipt.factText + '」（清晰度 '
        + (receipt.clarity === null ? '?' : receipt.clarity) + '，dissonance → '
        + (receipt.dissonanceAfter === null ? '?' : receipt.dissonanceAfter) + '）'
    };
  }

  function findReceipt(id) {
    const key = clean(id, 60).trim();
    if (!key) return { hit: null, why: '没给回执 id' };
    for (let i = 0; i < LEDGER.length; i++) {
      const r = LEDGER[i];
      if (r.id === key || r.memoryId === key) return { hit: r, why: '' };
    }
    return { hit: null, why: '记账里没有这条（只撤本台搬的，不碰别人的植入）' };
  }

  /** ④ 回退：按回执精确摘回。owner 无删口，故走容器（见头注释 ②）。 */
  function undo(receiptId) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refusals++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const f = findReceipt(receiptId);
    if (!f.hit) {
      stat.refusals++; stat.lastReason = 'bad-value';
      return { ok: false, reason: 'bad-value', detail: '回执无效：' + f.why };
    }
    const rc = f.hit;
    if (rc.undone) {
      stat.refusals++; stat.lastReason = 'bad-value';
      return { ok: false, reason: 'bad-value', detail: '这条回执已经撤过（' + rc.id + '），不重复扣 dissonance' };
    }
    const t = now('transplantWrite');
    const ageMin = Math.floor((t - (num(rc.at) || t)) / 60000);
    if (ageMin > cfg.undoWindowMin) {
      stat.refusals++; stat.lastReason = 'bad-value';
      return { ok: false, reason: 'bad-value',
        detail: '超回退窗口：这条已搬 ' + ageMin + ' 分钟（上限 ' + cfg.undoWindowMin
          + '）—— 记忆可能已被剧情消费，本台不悄悄抽走' };
    }
    const store = WA.store;
    if (!store || typeof store.transact !== 'function') {
      stat.refusals++; stat.lastReason = 'owner-absent';
      return { ok: false, reason: 'owner-absent', hint: 'store.transact 不可用：回退要精确改容器，没有写面就撤不了' };
    }
    let removed = 0, dissonanceBefore = null, dissonanceAfter = null, missing = '';
    try {
      store.transact(function (d) {
        if (!d) return true;
        const a = d.actors && d.actors[rc.actorId];
        const pool = a && Array.isArray(a.implantedMemories) ? a.implantedMemories : null;
        if (!pool) { missing = '角色或记忆池不在（' + rc.undoPath + '）'; return true; }
        for (let i = pool.length - 1; i >= 0; i--) {
          if (pool[i] && clean(pool[i].id, 60) === rc.memoryId) { pool.splice(i, 1); removed++; break; }
        }
        if (!removed) { missing = '那条记忆已不在池里（owner 上限 20 条时会挤掉最早的）'; return true; }
        dissonanceBefore = num(a.cognitiveDissonance);
        const step = Math.max(0, num(cfg.undoStep) || 0);
        dissonanceAfter = Math.max(0, (dissonanceBefore === null ? 0 : dissonanceBefore) - step);
        a.cognitiveDissonance = dissonanceAfter;
        return true;
      }, 'transplantWrite:undo');
    } catch (err) { fault('undo-transact', err); }
    if (!removed) {
      stat.refusals++; stat.lastReason = 'bad-value';
      return { ok: false, reason: 'bad-value', detail: '撤不掉：' + (missing || '容器里没找到那条记忆'), receipt: rc.id };
    }
    rc.undone = true;
    rc.undoneAt = t;
    stat.undid++; stat.lastReason = 'ok';
    return {
      ok: true, wrote: true, undone: true, receipt: rc.id, actorId: rc.actorId,
      removedMemory: rc.memoryId, dissonanceBefore: dissonanceBefore, dissonanceAfter: dissonanceAfter,
      undoBy: rc.undoBy,
      text: '已撤：' + rc.actorId + ' 不再记得「' + rc.factText + '」（dissonance '
        + (dissonanceBefore === null ? '?' : dissonanceBefore) + ' → '
        + (dissonanceAfter === null ? '?' : dissonanceAfter) + '）'
    };
  }

  function history() {
    const cfg = settings();
    return {
      ok: true, count: LEDGER.length, cap: cfg.maxHistory,
      rows: LEDGER.slice(0, cfg.maxHistory).map(function (r) {
        return { id: r.id, actorId: r.actorId, factText: r.factText, clarity: r.clarity,
          at: r.at, undone: !!r.undone, undoBy: r.undoBy };
      })
    };
  }

  function view() {
    const cfg = settings();
    return { enabled: !!cfg.enabled, requireConfirm: !!cfg.requireConfirm,
      dryRunByDefault: !!cfg.dryRunByDefault, maxHistory: cfg.maxHistory,
      undoStep: cfg.undoStep, undoWindowMin: cfg.undoWindowMin,
      historySize: LEDGER.length,
      stat: Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }) };
  }
  function statView() { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  function reset() {
    stat.drafted = 0; stat.committed = 0; stat.undid = 0;
    stat.refusals = 0; stat.lastReason = ''; stat.faults = {};
    LEDGER.length = 0;
    return { ok: true };
  }

  WA.transplantWrite = {
    VERSION: VERSION,
    draft: draft, commit: commit, undo: undo, history: history, view: view,
    getSettings: settings, setSettings: saveSettings,
    stat: statView, reset: reset
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/transplant-write.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/transplant-write 已加载（' + VERSION + '）');
})();
