/**
 * WorldAxis engines/era-read.js (v2.651.0) — EXV38-16 纪元迁移读数
 *
 * ── 它治什么（缺口，开工前现场读数）─────────────────────────────────
 *   本仓有三处各算「时代」，**没有一处回答「现在第几纪元、变了什么、下次何时」**：
 *     · `era-shift`（v2.648.0）有 `read()`，给 epoch 键 + 位移履历 + 标签表
 *       —— 但它的词是「换了哪个纪元」，不含「下一次换档还有几天」；
 *     · `era-cycle`（v2.581.0）有 `read(name)`，给 stage / stageLabel / countdown / event
 *       —— 但它是**按周期名**取的，且四档是 fallow/buildup/eruption/settle（注意力节奏），
 *         不是历史纪元；不点名就 `reason:'missing'`，**没有「当前那一条」的默认行**；
 *     · `phase-transition`（v2.231.0）有 `history(regionId)`，给某地区逐次相变
 *       —— 但它是**按地区**取的，跨地区不汇总，也不带「距上次多久」；
 *     · `geophysical-reshaping`（v2.408.0）只有 `isPathPassable(pathId)`，
 *       **没有「哪些路这一纪元断了」的列表读口**，只能一条一条问。
 *   结论（铁律 7）：四处都不是「一条时间线上的一句话」，但每一处都**真的握着一段**。
 *   故本台只做**合读 + 口径统一**：不新建任何状态、不写世界、不替任何东家算它没算的东西。
 *
 * ── 本台的四条否定式边界 ──────────────────────────────────────────
 *   ① **不点名就不猜**：`era-cycle.read` 要周期名，`phase-transition.history` 要地区 id。
 *      调用方不给，本台就把那一段落成 `absent[]` 并写明「缺什么」，**绝不取第一行凑数**
 *      （取第一行会让「你问的是这个地区」看起来像「我答的是这个地区」）。
 *   ② **换算不冒充真源**：`nextIn` 就是 `era-cycle` 的 `countdown`（天），
 *      `nextAt` 恒为 `null` —— 周期表的倒计时**不是绝对时刻**，本台不给它编一个时间戳。
 *   ③ **断路过期也说**：`isPathPassable` 返回 `passable:true` 的路**不进** `changed[]`
 *      （它就是没变），但没被问到的路**不冒充「都通」**：`absent[]` 会写清「只核了你点名的 N 条」。
 *   ④ **零世界写、零落盘**：全文件无 `store.transact`、无 `draft.` 写入、无 localStorage。
 *
 * ── 导出面 ────────────────────────────────────────────────────────
 *   `read(opt)` → `{ ok, era, stage, changed[], nextIn, nextAt, sources[], absent[], text }`
 *   `view()` / `getSettings` / `setSettings` / `stat()` / `reset()`
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_eraread_settings_v1';
  const DEF = { enabled: true, maxChanged: 12, maxPaths: 8 };
  const __REG = { key: LS_KEY, def: DEF, module: 'eraRead',
    bounds: { maxChanged: [2, 40], maxPaths: [1, 24] } };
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
  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }
  function trim(arr, cap) { return (Array.isArray(arr) ? arr : []).slice(0, Math.max(1, cap)); }

  /** ① 纪元：`era-shift.read()` 是唯一给出「现在哪个纪元」的读口。 */
  function fromEraShift(out) {
    const ES = WA.eraShift;
    if (!ES || typeof ES.read !== 'function') {
      out.absent.push('era-shift：未装载（「现在第几纪元」无从读起）');
      return;
    }
    let e = null;
    try { e = ES.read(); } catch (err) { fault('era-shift-read', err); }
    if (!e || e.ok !== true || !e.current) {
      out.absent.push('era-shift.read：没给出 current（' + String((e && (e.reason || e.hint)) || 'unknown') + '）');
      return;
    }
    out.sources.push('eraShift.read');
    const cur = e.current;
    const key = (typeof cur === 'string') ? cur : String(cur.key || cur.epoch || cur.id || '');
    const label = (e.labels && e.labels[key]) || cur.label || key;
    out.era = {
      key: key,
      label: String(label || key),
      since: (num(cur.since) === null ? null : num(cur.since)),
      shifts: (num(e.count) === null ? null : num(e.count))
    };
  }

  /** ② 周期档：`era-cycle.read(name)` 需要周期名 —— 不点名就如实缺席。 */
  function fromEraCycle(name, out) {
    const EC = WA.eraCycle;
    if (!EC || typeof EC.read !== 'function') {
      out.absent.push('era-cycle：未装载（换档节奏与「还剩几天」无从读起）');
      return;
    }
    if (!name) {
      out.absent.push('era-cycle：没给周期名（read(name) 不是无参口，本台不拿第一行凑数）');
      return;
    }
    let r = null;
    try { r = EC.read(name); } catch (err) { fault('era-cycle-read', err); }
    if (!r || r.ok !== true) {
      out.absent.push('era-cycle.read：' + String((r && r.reason) || 'unknown')
        + '（周期「' + name + '」没建过或读不到）');
      return;
    }
    out.sources.push('eraCycle.read');
    out.stage = {
      name: String(r.name || name),
      key: String(r.stage || ''),
      label: String(r.stageLabel || r.stage || ''),
      event: String(r.event || ''),
      nextIn: (num(r.countdown) === null ? null : num(r.countdown))
    };
    if (out.stage.nextIn !== null) out.nextIn = out.stage.nextIn;
  }

  /** ③ 变了什么：某地区的逐次相变（最近在前）。 */
  function fromPhaseTransition(regionId, cap, out) {
    const PT = WA.phaseTransition;
    if (!PT || typeof PT.history !== 'function') {
      out.absent.push('phase-transition：未装载（「这地方换过几个阶段」无从读起）');
      return;
    }
    if (!regionId) {
      out.absent.push('phase-transition：没给地区 id（history(regionId) 不是无参口）');
      return;
    }
    let h = null;
    try { h = PT.history(regionId); } catch (err) { fault('phase-history', err); }
    if (!h || h.ok !== true || !Array.isArray(h.transitions)) {
      out.absent.push('phase-transition.history：拒读（' + String((h && (h.reason || h.hint)) || 'unknown') + '）');
      return;
    }
    out.sources.push('phase-transition.history');
    const rows = h.transitions.slice().sort(function (a, b) { return (num(b && b.at) || 0) - (num(a && a.at) || 0); });
    rows.slice(0, cap).forEach(function (t) {
      if (!t) return;
      out.changed.push({
        what: '地方阶段', region: String(h.regionId || regionId),
        from: String(t.from || ''), to: String(t.to || ''),
        at: (num(t.at) === null ? null : num(t.at)), source: 'phase-transition'
      });
    });
  }

  /** ④ 断掉的路：`isPathPassable` 一条一条问，只核调用方点名的那些。 */
  function fromPaths(paths, cap, out) {
    const GR = WA.geophysicalReshaping;
    if (!GR || typeof GR.isPathPassable !== 'function') {
      out.absent.push('geophysical-reshaping：未装载（断路过期无从读起）');
      return;
    }
    const list = trim(paths, cap);
    if (!list.length) {
      out.absent.push('geophysical-reshaping：没给通路 id（isPathPassable 是逐条问的口，'
        + '本台不造一张「全部通路」表 —— 那需要 owner 直接提供列表读口）');
      return;
    }
    let asked = 0;
    list.forEach(function (pid) {
      const id = clean(pid, 40);
      if (!id) return;
      let r = null;
      try { r = GR.isPathPassable(id); } catch (err) { fault('geo-passable', err); }
      if (!r || r.ok !== true) { fault('geo-refused'); return; }
      asked++;
      if (r.passable === false) {
        out.changed.push({
          what: '通路', id: id, to: '断', from: '通',
          at: (num(r.rupture && r.rupture.at) === null ? null : num(r.rupture && r.rupture.at)),
          source: 'geophysical-reshaping'
        });
      }
    });
    if (asked) {
      out.sources.push('geophysical-reshaping.isPathPassable');
      out.absent.push('geophysical-reshaping：只核了你点名的 ' + asked + ' 条通路'
        + '（本台不冒充「其余都通」—— 全表要 owner 的列表读口，当前没有）');
    }
  }

  function read(opt) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refusals++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = (opt && typeof opt === 'object') ? opt : {};
    const out = { era: null, stage: null, changed: [], nextIn: null, nextAt: null,
      sources: [], absent: [] };
    fromEraShift(out);
    fromEraCycle(clean(o.cycle, 40), out);
    fromPhaseTransition(clean(o.region, 60), cfg.maxChanged, out);
    fromPaths(o.paths, cfg.maxPaths, out);
    out.changed = trim(out.changed, cfg.maxChanged);

    // 一句人话：缺纪元就说缺纪元，不拿「无」冒充「第 0 纪元」。
    const eraTxt = out.era ? ('第「' + out.era.label + '」纪元') : '纪元读不到';
    const stageTxt = out.stage ? (out.stage.label + (out.stage.nextIn === null ? '' : '（还有 ' + out.stage.nextIn + ' 天）')) : '换档读不到';
    stat.reads++;
    stat.lastReason = 'ok';
    return {
      ok: true, era: out.era, stage: out.stage, changed: out.changed,
      nextIn: out.nextIn, nextAt: out.nextAt,
      sources: out.sources, absent: out.absent,
      text: eraTxt + ' · ' + stageTxt + ' · 变了 ' + out.changed.length + ' 处'
    };
  }

  function view() {
    const cfg = settings();
    return { enabled: !!cfg.enabled, maxChanged: cfg.maxChanged, maxPaths: cfg.maxPaths,
      stat: Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }) };
  }
  function statView() { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  function reset() {
    stat.reads = 0; stat.refusals = 0; stat.lastReason = ''; stat.faults = {};
    return { ok: true };
  }

  WA.eraRead = {
    VERSION: VERSION,
    read: read, view: view,
    getSettings: settings, setSettings: saveSettings,
    stat: statView, reset: reset
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/era-read.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/era-read 已加载（' + VERSION + '）');
})();