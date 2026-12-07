/**
 * WorldAxis engines/parallel-diff.js (v2.651.0) — EXV38-17 平行对照（并排 diff）
 *
 * ── 它治什么（缺口，开工前现场读数）─────────────────────────────────
 *   本仓有四台「平行侧」的东家，**没有一台做并排**：
 *     · `elsewhere`（v2.230.0）有 `card(name)` / `view()` —— 单张档案，问一个人；
 *       没有「两张摆一起差在哪」的口，玩家要自己读两段文字做心算；
 *     · `path-echo`（v2.231.0）有 `bystanders(decisionId)` —— 给「同一次决定，谁以为会怎样、
 *       实际付了什么」，**是同一件事的多视角，不是两边世界的对照**；
 *     · `counterfactual-echo`（v2.321.0）只有 `evokeEcho` 一个写口，**零读口**；
 *     · `branch-transplant`（v2.319.0）只有 `transplantFact` 一个写口，**零读口**。
 *   结论（铁律 7）：并排这件事本来就没人做，但两侧的**材料**分别躺在真实容器里。
 *   故本台只做**并排取数 + 差分**，不新建状态、不写世界、不替任何东家编它没有的读数。
 *
 * ── 本台的四条否定式边界 ──────────────────────────────────────────
 *   ① **两边都得点名**：`elsewhere.card` 是按名字取的。缺哪一边，就把哪一边落成
 *      `absent[]` 并写明「缺谁」，**不拿第一张卡凑数**（凑数会让「你问的是甲」看起来像「我答的是乙」）。
 *   ② **同形才比**：只比两侧都有值的面（place / doing / status / wants）。
 *      一侧没有这个面，就记 `null` 并且**不进 delta**（把「没读到」算成「不同」是伪造差异）。
 *   ③ **只有写口的老实说**：`counterfactual-echo` / `branch-transplant` 没有读口，
 *      本台不替它们造全表；但 `store.actors[].implantedMemories` 是**它们自己写的容器**，
 *      读它并逐条标 `source:'branch-transplant'`（读数不冒充成「我记的」）。
 *   ④ **零世界写、零落盘**：全文件无 `store.transact`、无 `draft.` 写入、无 localStorage。
 *
 * ── 导出面 ────────────────────────────────────────────────────────
 *   `read(opt)` → `{ ok, here, there, facets[], delta[], echoes[], sources[], absent[], text }`
 *   `view()` / `getSettings` / `setSettings` / `stat()` / `reset()`
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_paralleldiff_settings_v1';
  const DEF = { enabled: true, maxRows: 12 };
  const __REG = { key: LS_KEY, def: DEF, module: 'parallelDiff', bounds: { maxRows: [2, 40] } };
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

  const stat = { reads: 0, refusals: 0, lastReason: '', faults: {} };
  function fault(k, e) { stat.faults[k] = (stat.faults[k] || 0) + 1; }
  function clean(v, max) {
    if (WA.inputGuard && typeof WA.inputGuard.text === 'function') return WA.inputGuard.text(v, max || 60);
    return String(v == null ? '' : v).slice(0, max || 60);
  }
  function trim(arr, cap) { return (Array.isArray(arr) ? arr : []).slice(0, Math.max(1, cap)); }

  // 并排的面：四个字段级面 + 一个「移植记忆」面（后者的真源是 owner 写的容器）。
  const FACETS = [
    { key: 'place', cn: '所在' },
    { key: 'doing', cn: '在做' },
    { key: 'status', cn: '状态' },
    { key: 'wants', cn: '惦记' }
  ];

  /** 一侧的读数：`elsewhere.card(name)` 是唯一的单卡读口。 */
  function sideOf(name, label, out) {
    const EL = WA.elsewhere;
    const side = { label: label, name: clean(name, 40), card: null, facets: {}, implanted: null };
    if (!side.name) {
      out.absent.push(label + '：没给名字（elsewhere.card 按名字取，本台不拿第一张卡凑数）');
      return side;
    }
    if (!EL || typeof EL.card !== 'function') {
      out.absent.push('elsewhere：未装载（' + label + '的档案读不到）');
      return side;
    }
    let r = null;
    try { r = EL.card(side.name); } catch (err) { fault('elsewhere-card', err); }
    if (!r || r.ok !== true || !r.card) {
      out.absent.push(label + '「' + side.name + '」：elsewhere.card ' + String((r && (r.reason || r.hint)) || 'unknown'));
      return side;
    }
    out.sources.push('elsewhere.card');
    side.card = r.card;
    FACETS.forEach(function (f) {
      const v = r.card[f.key];
      side.facets[f.key] = (v === undefined || v === null || String(v) === '') ? null : String(v);
    });
    // 移植记忆：读 owner 自己写的容器（读的是它的账，不是本台记的账）。
    const st = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : null;
    const a = st && st.actors ? (st.actors[side.name] || st.actors['p_' + side.name]) : null;
    if (a && Array.isArray(a.implantedMemories)) {
      side.implanted = a.implantedMemories.length;
      out.sources.push('store.actors.implantedMemories');
    } else {
      side.implanted = null;
    }
    return side;
  }

  /** 未走之路：同一次决定的「以为会怎样 vs 实际付了什么」，按人摊开。 */
  function echoesOf(decisionId, cap, out) {
    const PE = WA.pathEcho;
    if (!PE || typeof PE.bystanders !== 'function') {
      out.absent.push('path-echo：未装载（未走之路的回声读不到）');
      return [];
    }
    if (!decisionId) {
      out.absent.push('path-echo：没给决定 id（bystanders(decisionId) 不是无参口）');
      return [];
    }
    let b = null;
    try { b = PE.bystanders(decisionId); } catch (err) { fault('path-echo', err); }
    if (!b || b.ok !== true || !Array.isArray(b.rows)) {
      out.absent.push('path-echo.bystanders：拒读（' + String((b && (b.reason || b.hint)) || 'unknown') + '）');
      return [];
    }
    out.sources.push('path-echo.bystanders');
    if (Array.isArray(b.blind) && b.blind.length) {
      out.absent.push('path-echo：' + b.blind.length + ' 人没收到这条消息（不产生虚假遗憾，本台不替他们编）');
    }
    return trim(b.rows.map(function (r) {
      return {
        who: String((r && r.who) || ''), reading: String((r && r.reading) || ''),
        expected: (r && Array.isArray(r.expected)) ? r.expected.slice(0, 4) : [],
        actual: (r && Array.isArray(r.actualCost)) ? r.actualCost.slice(0, 4) : [],
        source: 'path-echo'
      };
    }), cap);
  }

  function read(opt) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refusals++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = (opt && typeof opt === 'object') ? opt : {};
    const out = { sources: [], absent: [] };
    const here = sideOf(o.here, '这边', out);
    const there = sideOf(o.there, '那边', out);

    // 只比两侧都读到值的面：一侧缺，记 null 且**不进 delta**（不把「没读到」算成「不同」）。
    const facets = FACETS.map(function (f) {
      const a = here.facets[f.key], b = there.facets[f.key];
      const both = (a !== null && a !== undefined && b !== null && b !== undefined);
      return { key: f.key, cn: f.cn, here: (a === undefined ? null : a), there: (b === undefined ? null : b),
        comparable: both, same: both ? (a === b) : null };
    });
    if (here.implanted !== null && there.implanted !== null) {
      facets.push({ key: 'implanted', cn: '移植记忆', here: here.implanted, there: there.implanted,
        comparable: true, same: here.implanted === there.implanted });
    } else {
      out.absent.push('移植记忆：一侧没有 implantedMemories 容器 —— 不按 0 条算（0 条是真读数，缺容器不是）');
    }

    const delta = facets.filter(function (f) { return f.comparable && f.same === false; })
      .map(function (f) { return { facet: f.key, cn: f.cn, here: f.here, there: f.there }; });

    const echoes = echoesOf(clean(o.decisionId, 80), cfg.maxRows, out);

    // 只有写口的那台：不造全表，但要在缺口上点名。
    out.absent.push('counterfactual-echo：只有 evokeEcho 写口，没有读口 —— 回响全表不在任何列表里，本台不编');

    here.card = here.card ? { name: here.card.name, place: here.facets.place, doing: here.facets.doing } : null;
    there.card = there.card ? { name: there.card.name, place: there.facets.place, doing: there.facets.doing } : null;

    stat.reads++;
    stat.lastReason = 'ok';
    const txt = (here.card && there.card)
      ? ('这边「' + here.name + '」 vs 那边「' + there.name + '」：' + (delta.length ? ('差 ' + delta.length + ' 面') : '四面对得上'))
      : ('并排不成：' + (here.card ? '那边' : '这边') + '读不到');
    return {
      ok: true, here: here, there: there,
      facets: facets, delta: delta, echoes: echoes,
      sources: out.sources, absent: out.absent, text: txt
    };
  }

  function view() {
    const cfg = settings();
    return { enabled: !!cfg.enabled, maxRows: cfg.maxRows,
      stat: Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }) };
  }
  function statView() { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  function reset() {
    stat.reads = 0; stat.refusals = 0; stat.lastReason = ''; stat.faults = {};
    return { ok: true };
  }

  WA.parallelDiff = {
    VERSION: VERSION,
    FACETS: FACETS.map(function (f) { return f.key; }),
    read: read, view: view,
    getSettings: settings, setSettings: saveSettings,
    stat: statView, reset: reset
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/parallel-diff.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/parallel-diff 已加载（' + VERSION + '）');
})();