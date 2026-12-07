/**
 * WorldAxis engines/setup-commit.js (v2.651.0) — EXV38-12 计划落地（V38-B4）
 *
 * ── 它治什么（缺口，附现场证据）────────────────────────────────────
 *   `setup-plan` **能算**：`leavePlan(items, live, overridden, same)` 给出
 *   `{ restore, save }`；`rehearsal` **能演**：`preview/apply` 给出「会变什么」。
 *   但玩家预演完**没有「就按这个来」的写口** —— 那份方案只活在调用方的局部变量里，
 *   关掉面板就没了，也再没人能回答「我上次提交的是哪一版、后来落了没有」。
 *   证据：`WA.setupPlan` 的四个导出（`migrateProfile` / `migrateWorlds` /
 *   `leavePlan` / `planSize`）**零 store 访问**，一个字节都不落盘。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `setupCommit.commit(plan, opts)` 把一份方案显式登记进 `store.setupCommits.rows`，
 *   按**内容指纹**幂等：同一份方案提交两次只有一行（`deduped:true`），
 *   第二次不会再叠加一份「看起来提交过两次」的记录。
 *
 * ── 边界（全是否定式）────────────────────────────────────────────
 *   ① **只登记「就按这个来」，不替玩家改设置**：真正把 `restore` / `save` 落到
 *      `settingsBus` 是调用方的事。本模块**不碰 settingsBus**（`settingsWrites` 恒 0，
 *      写在 `stat()` 里让人不必读代码就能核）。谁把它当成「提交即生效」就是误读。
 *   ② **幂等靠内容，不靠 id**：指纹 = `restore`+`save` 的稳定串。换一次调用就长一行，
 *      那「我提交过几次」这个读数立刻作废 —— 故去重是底线，不是优化。
 *   ③ **空方案不登记**：`restore` / `save` 都空 ⇒ `empty-plan`，**不写一行空账**
 *      （写进去会让历史里出现「提交过但什么都没做」的噪声，而噪声会被人当证据）。
 *   ④ **历史只裁不删**：超过 `keep` 环形裁掉最老的，但**不提供 delete**
 *      —— 提交过的方案是可追溯记录，删历史这件事不由本模块做。
 *   ⑤ **不声称已生效**：每行带 `applied:false` / `appliedBy:null`；
 *      谁真去落了，由它来 `markApplied(id, by)` 留名，本模块不替它写「已生效」。
 *   ⑥ **指纹没得算就不算**：`WA.store.fnv1a` 缺席 ⇒ `no-hash`，不拿一份自造的
 *      hash 顶替（两套 hash 会算出「同一份方案两个指纹」，幂等即失效）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.651.0';
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const LS_KEY = 'worldaxis_setup_commit_settings_v1';
  const DEF = { enabled: true, keep: 24 };
  const __REG = { key: LS_KEY, def: DEF, module: 'setupCommit', bounds: { keep: [4, 200] } };
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) { try { WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]); } catch (e) {} }
  const stat = { commits: 0, deduped: 0, refused: 0, applied: 0, lastReason: '', faults: {} };
  function clean(v, n) { return typeof v === 'string' ? v.slice(0, n || 80) : ''; }
  function noteFault(r) { stat.faults[r] = (stat.faults[r] || 0) + 1; }
  function refuse(reason, extra) {
    stat.refused++; stat.lastReason = reason; noteFault(reason);
    return Object.assign({ ok: false, reason: reason }, extra || {});
  }
  function storeOf() {
    return (WA.store && typeof WA.store.transact === 'function') ? WA.store : null;
  }
  function rowsIn(s) {
    const c = s && s.setupCommits;
    return (c && typeof c === 'object' && Array.isArray(c.rows)) ? c.rows : [];
  }
  /**
   * 稳定串：**逐层**键排序后序列化。
   *   只排最外层是不够的 —— `{restore:{b,a}}` 与 `{restore:{a,b}}` 是同一份方案
   *   （同一组键值），却会算出两个指纹；那样「同一份方案提交两次」就会变成两行。
   *   这条是专锁 D3 现场咬出来的：首版只排了顶层，负控制还没跑就先红了。
   */
  function stable(o) {
    if (o === null || o === undefined) return 'null';
    if (typeof o !== 'object') { try { return JSON.stringify(o); } catch (e) { return '""'; } }
    if (Array.isArray(o)) {
      const parts = [];
      for (let i = 0; i < o.length; i++) parts.push(stable(o[i]));
      return '[' + parts.join(',') + ']';
    }
    const keys = Object.keys(o).sort();
    const out = [];
    for (let i = 0; i < keys.length; i++) out.push(JSON.stringify(keys[i]) + ':' + stable(o[keys[i]]));
    return '{' + out.join(',') + '}';
  }
  function sizeOf(plan) {
    const p = plan || {};
    return { restore: Object.keys(p.restore || {}).length, save: Object.keys(p.save || {}).length };
  }
  let last = null;
  /**
   * 显式提交一份方案（幂等）。
   * @param {object} plan `{ restore:{k:v}, save:{k:v} }`（就是 `setupPlan.leavePlan` 的返回）
   * @param {object} opts { note?, at?, by? }
   */
  function commit(plan, opts) {
    const cfg = settings();
    if (!cfg.enabled) return refuse('disabled', { hint: '计划落地已关闭（本模块总开关）' });
    const st = storeOf();
    if (!st) return refuse('store-absent', { hint: '没有 store 就没有可追溯的提交记录' });
    if (typeof st.fnv1a !== 'function') {
      return refuse('no-hash', {
        owner: 'core/store.js',
        hint: '缺 fnv1a：本模块拒绝用第二套 hash 算指纹（会算出「同一份方案两个指纹」，幂等即失效）'
      });
    }
    const p = (plan && typeof plan === 'object') ? plan : {};
    const size = sizeOf(p);
    if (!size.restore && !size.save) {
      return refuse('empty-plan', {
        size: size,
        hint: '这份方案 restore / save 都是空的：不登记（写一行空账会变成后来的「证据」）'
      });
    }
    const restore = Object.assign({}, p.restore || {});
    const save = Object.assign({}, p.save || {});
    const fp = 'sc_' + String(st.fnv1a(stable({ restore: restore, save: save })));
    const o = (opts && typeof opts === 'object') ? opts : {};
    const at = Number.isFinite(o.at) ? o.at : clockNow('setupCommit');
    let out = null;
    st.transact(function (draft) {
      if (!draft || typeof draft !== 'object') return false;
      draft.setupCommits = (draft.setupCommits && typeof draft.setupCommits === 'object' && !Array.isArray(draft.setupCommits))
        ? draft.setupCommits : { rows: [] };
      draft.setupCommits.rows = Array.isArray(draft.setupCommits.rows) ? draft.setupCommits.rows : [];
      const rows = draft.setupCommits.rows;
      for (let i = 0; i < rows.length; i++) {
        if (rows[i] && rows[i].fp === fp) {
          // 幂等：同一份方案只留一行，但把「又提交了一次」这件事记在那一行上。
          rows[i].tries = (Number(rows[i].tries) || 1) + 1;
          rows[i].lastAt = at;
          out = { ok: true, deduped: true, id: rows[i].id, fp: fp, size: size };
          return true;
        }
      }
      const id = 'sc_' + Math.floor(at) + '_' + rows.length;
      rows.push({
        id: id, fp: fp, at: at, lastAt: at, tries: 1,
        restore: restore, save: save, size: size,
        note: clean(o.note, 120), by: clean(o.by, 40) || 'player',
        applied: false, appliedBy: null
      });
      if (typeof WA.evict === 'object' && WA.evict && typeof WA.evict.array === 'function') {
        try { WA.evict.array(rows, 'setupCommits.rows', cfg.keep); } catch (e) {}
      } else {
        while (rows.length > cfg.keep) rows.shift();
      }
      out = { ok: true, deduped: false, id: id, fp: fp, size: size };
      return true;
    }, 'setupCommit:commit');
    if (!out || out.ok !== true) return refuse('store-unavailable');
    // 裁剪可能把刚写进去的那行挤掉（keep 极小时）：如实回读一次，不许假装它在。
    const back = rowsIn(WA.store.get() || {});
    let found = null;
    for (let i = 0; i < back.length; i++) if (back[i] && back[i].fp === fp) found = back[i];
    if (!found) return refuse('evicted-immediately', { hint: '刚登记的方案被保留上限挤掉了：把 keep 调大' });
    if (out.deduped) stat.deduped++; else stat.commits++;
    last = {
      id: found.id, fp: fp, size: size, deduped: !!out.deduped,
      tries: Number(found.tries) || 1, at: found.at, lastAt: found.lastAt,
      text: (out.deduped
        ? ('这份方案之前就提交过（第 ' + ((Number(found.tries) || 1)) + ' 次），没有再叠加一行')
        : ('已登记「就按这个来」：换回 ' + size.restore + ' 项、写进本卡 ' + size.save + ' 项'))
    };
    return Object.assign({ ok: true }, last);
  }
  /** 谁真去落了，由它来留名。本模块不替他写「已生效」。 */
  function markApplied(id, by) {
    const st = storeOf();
    if (!st) return refuse('store-absent');
    const key = clean(id, 60);
    if (!key) return refuse('missing-id');
    const who = clean(by, 40) || 'unknown';
    let out = null;
    st.transact(function (draft) {
      const rows = rowsIn(draft);
      for (let i = 0; i < rows.length; i++) {
        if (rows[i] && rows[i].id === key) {
          if (rows[i].applied === true) { out = { ok: true, already: true, id: key, appliedBy: rows[i].appliedBy }; return true; }
          rows[i].applied = true;
          rows[i].appliedBy = who;
          rows[i].appliedAt = clockNow('setupCommit:markApplied');
          out = { ok: true, already: false, id: key, appliedBy: who };
          return true;
        }
      }
      out = { ok: false, reason: 'not-found', id: key };
      return true;
    }, 'setupCommit:markApplied');
    if (!out || out.ok !== true) return refuse((out && out.reason) || 'store-unavailable', { id: key });
    stat.applied++;
    return out;
  }
  /** 历史：已提交的方案与它们的落地状态（OPV38-12 的数据源）。 */
  function history(limit) {
    const s = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {};
    const rows = rowsIn(s);
    const lim = (Number.isFinite(limit) && limit > 0) ? Math.floor(limit) : 8;
    const out = rows.slice(-lim).reverse().map(function (r) {
      return {
        id: r.id, at: r.at, lastAt: r.lastAt, tries: Number(r.tries) || 1,
        restore: sizeOf({ restore: r.restore }).restore,
        save: sizeOf({ save: r.save }).save,
        note: r.note || '', by: r.by || '', applied: r.applied === true, appliedBy: r.appliedBy || null
      };
    });
    const pend = rows.filter(function (r) { return r && r.applied !== true; }).length;
    return {
      ok: true,
      total: rows.length, pending: pend, rows: out,
      text: rows.length
        ? ('登记过 ' + rows.length + ' 份方案，其中 ' + pend + ' 份还没人去落')
        : '还没登记过任何方案（预演完点「就按这个来」才会有）'
    };
  }
  function view() {
    return {
      ok: true,
      last: last ? Object.assign({}, last) : null,
      text: last ? last.text : '还没有登记过方案'
    };
  }
  function setSettings(patch) {
    if (!WA.settingsBus) return { ok: false, hint: 'settingsBus 不可用' };
    const merged = Object.assign({}, settings(), patch && typeof patch === 'object' ? patch : {});
    try { WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, merged)); }
    catch (e) { return { ok: false, hint: 'write-threw：' + (e && e.message ? e.message : '未知') }; }
    const back = settings();
    if (!!back.enabled !== !!merged.enabled) return { ok: false, hint: 'write-verify：写后回读不一致' };
    return { ok: true, settings: back };
  }
  function reset() {
    stat.commits = 0; stat.deduped = 0; stat.refused = 0; stat.applied = 0;
    stat.lastReason = ''; stat.faults = {}; last = null;
    return { ok: true };
  }
  WA.setupCommit = {
    version: VERSION,
    commit: commit,
    markApplied: markApplied,
    history: history,
    view: view,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () {
      return Object.assign({}, stat, { settingsWrites: 0, faults: Object.assign({}, stat.faults) });
    }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/setup-commit.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/setup-commit 已加载（' + VERSION + '）');
})();