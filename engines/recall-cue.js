/**
 * WorldAxis engines/recall-cue.js (v2.618.0) — 唤起线索（EXV30-4）
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────
 *   `reader-memory` 能报「这条事实已经 fading 了」，但报完就没有下一步：
 *   模型照样引用，读者照样接不上。现场：`recallCue` / `priming` / `reAnchor`
 *   在 engines|core|ui|tests **0 命中**。`engines/foreshadow.js` 管播种与成熟，
 *   **没有一处**在引用旧事实前要求「给读者一个抓手」。
 *
 *   后果：正文里出现「就像当年在黑水泽那样」而读者 47 轮前看过且早忘了 ——
 *   这句本应是**神来之笔**，实际变成**看不懂的一堵墙**。这是全部长局叙事
 * * 最普遍的读者流失点，而系统毫无动作。
 *
 * ── 机制（一句说完）────────────────────────────────────────────
 *   引用一条旧事实前，问 `readerMemory.stateOf(key)`；若档位是 fading/cold，
 *   本模块要求**在同一个句子里**带一个唤起线索（谁/哪件事/哪个物件），
 *   否则这条引用进 `uncovered` 并点名。只出不改，模型写不写由模型。
 *
 *   为什么是「同一个句子」而不是「同一段」：跨段唤起等于没唤起——读者的注意力
 * * 不会为了一个代词往回翻三段。同句是唯一可判定的粒度（可静态判）。
 *
 *   为什么只出**要求**不改写正文：改写正文就是替模型写作。本仓 `director-redline`
 *   定的规矩——给方向，不给成品。替写会让正文长出拼接缝，且与注入侧的
 *   「红线必须成对」同一条纪律冲突。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `require()` 恒空 ⇒ 注入不变。
 *   ② **不发明线索**：线索只从事实自身的 `who`/`what`/锚点物件出，抓不到就报
 *      `no-cue-src` 并点名，不编一个像样的谎。
 *   ③ **零模型调用**：要求是本地规则，不花一次 token。
 *   ④ **不改写任何正文**：只出 require 清单（与 director-redline「只给方向」同规）。
 *   ⑤ **按档位分层**：fresh/warm 不要线索，fading 要一个，cold 要两个（一个
 * * 指人、一个指事）。不按档分层就退化成「每条都要」，那会被模型整体忽略。
 *   ⑥ **有界 + 截断可见**：输出清单 `maxItems` 上限，超出进 `dropped` 并报数。
 *   ⑦ **读数失败如实标 error**：readerMemory 抛 ⇒ `faces.readerMemory='error'`，
 *      该面条目不出现（缺读 != 读者记得）。
 *   ⑧ **不替 readerMemory 写档**：只读它，永远不 note。
 *   ⑨ **整段只写一个 store 键**（`recallCue`，仅存最近一次产出供诊断）。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/reader-memory.js` —— 报档位（事实层）。本模块把档位变成
 *     写作要求（动作层）。它不知道什么叫「唤起」。
 *   · `engines/director-redline.js` —— 红线说「不许怎么演」。本模块说
 *     「要这么接上Readers」。一禁一求，互补。
 *   · `engines/foreshadow-tree.js` —— 管世界里的伏笔结构。本模块管读者
 *     接不接得上，与结构无关。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.618.0';
  const LS_KEY = 'worldaxis_recall_cue_settings_v1';
  const STORE_KEY = 'recallCue';
  const DEF = { enabled: false, cap: 16, maxItems: 5 };
  const __REG = { key: LS_KEY, def: DEF, module: 'recallCue' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  /** 各档要几个线索。fresh/warm ⇒ 0（直接引用即可）。 */
  const CUES_BY_GRADE = { fresh: 0, warm: 0, fading: 1, cold: 2, lost: 0, unknown: 1 };
  const __stat = { composed: 0, refused: 0, uncovered: 0, dropped: 0, lastCount: 0, lastAt: 0, faults: {} };
  let __shadow = {};

  function fault(face, e) { __stat.faults[face] = String((e && e.message) || e).slice(0, 120); }
  function clockNow(site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } }
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { fault('settings', e); return Object.assign({}, DEF); }
  }
  function clip(v, max) { const s = (v === undefined || v === null) ? '' : String(v).trim(); return s.slice(0, max || 48); }
  function readStore() {
    try {
      const s = (WA.store && WA.store.get && WA.store.get()) || {};
      const v = s[STORE_KEY];
      if (v === undefined || v === null) return __shadow;
      if (Array.isArray(v) && v.length === 0) return {}; // Legacy factory default, no data to migrate.
      if (typeof v === 'object' && !Array.isArray(v)) return v;
      return { bad: true };
    } catch (e) { fault('read', e); return __shadow; }
  }
  function writeStore(o) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') { __shadow = o; return { ok: false, reason: 'store-absent' }; }
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = o; return true; }, 'reader:recallCue');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = o; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }
  /**
   * 给「这一轮计划引用的旧事实」出唤起要求。
   * @param {Array} refs [{ key, who?, what?, anchor? }]
   *   key    —— readerMemory 的 key（必填）。缺 key ⇒ 该条进 rejected。
   *   anchor —— 这条事实的锚点物件（若有）；有了它 cold 档的两条线索就凑得齐。
   * @returns {{ok, reason?, rows:[{key,grade,need,who,what,cue}], uncovered, dropped, faces}}
   */
  function require_(refs) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', rows: [], uncovered: 0, dropped: 0, faces: {} };
    const faces = {};
    const hasRM = !!(WA.readerMemory && typeof WA.readerMemory.stateOf === 'function');
    faces.readerMemory = hasRM ? 'ok' : 'absent';
    const rows = [];
    const rejected = [];
    let uncovered = 0;
    (Array.isArray(refs) ? refs : []).forEach(function (r0) {
      const key = clip(r0 && r0.key, 64);
      if (!key) { rejected.push({ reason: 'no-key' }); return; }
      let st = { grade: 'unknown' };
      if (hasRM) {
        try { st = WA.readerMemory.stateOf(key) || st; }
        catch (e) { fault('readerMemory', e); faces.readerMemory = 'error'; st = { grade: 'unknown' }; }
      }
      const grade = String(st.grade || 'unknown');
      const need = (CUES_BY_GRADE[grade] !== undefined) ? CUES_BY_GRADE[grade] : 1;
      const who = clip(r0.who, 16);
      const what = clip(r0.what, 32);
      const anchor = clip(r0.anchor, 24);
      // ② 不发明线索：三个位（who/what/anchor）一个都没有 ⇒ 报 no-cue-src。
      if (need > 0 && !who && !what && !anchor) {
        uncovered += 1;
        rows.push({ key: key, grade: grade, need: need, cue: '', why: 'no-cue-src' });
        return;
      }
      rows.push({
        key: key, grade: grade, need: need,
        who: who, what: what, anchor: anchor,
        cue: need === 0 ? '' : ('在本句内带回：' + [who, what, anchor].filter(function (x) { return !!x; }).join(' · '))
      });
    });
    const cap = Math.max(1, Number(cfg.maxItems) || DEF.maxItems);
    const final = rows.slice(0, cap);
    const dropped = Math.max(0, rows.length - final.length);
    if (dropped) __stat.dropped += dropped;
    const needRows = final.filter(function (r) { return r.need > 0; });
    if (needRows.length) {
      const w = writeStore({ at: clockNow('recall-cue.require'), count: needRows.length, keys: needRows.map(function (r) { return r.key; }).slice(0, 8) });
      if (!w.ok) { __stat.refused += 1; }
    }
    __stat.composed += 1;
    __stat.uncovered += uncovered;
    __stat.lastCount = needRows.length;
    __stat.lastAt = clockNow('recall-cue.require.done');
    return { ok: true, rows: final, uncovered: uncovered, dropped: dropped, rejected: rejected, faces: faces };
  }
  /**
   * 注入文本。**每条必须**写成「引用 X 时，在本句带回 Y」——半句话会当成可选项。
   * 没有 need>0 的条目 ⇒ 返回空串（不占一个 token）。
   */
  function buildBlock(refs) {
    const cfg = settings();
    if (!cfg.enabled) return '';
    let c;
    try { c = require_(refs); } catch (e) { fault('compose', e); if (WA.log) WA.log('warn', '唤起线索合成失败', e); return ''; }
    if (!c || !c.ok) return '';
    const need = c.rows.filter(function (r) { return r.need > 0; });
    if (!need.length) return '';
    const out = ['【唤起线索】下面这些旧事读者隔得久了；引用时必须在**同一句**里带回提示，不要把名词单独扔出来。'];
    need.forEach(function (r, i) {
      out.push((i + 1) + '. ' + (r.what || r.key) + '（' + r.grade + '，需 ' + r.need + ' 个提示）');
      if (r.cue) out.push('   带回：' + [r.who, r.what, r.anchor].filter(function (x) { return !!x; }).join(' · '));
      else out.push('   带回：调用方未给 who/what/anchor —— 本句宁可不引用它。（reason: ' + (r.why || 'no-cue-src') + '）');
    });
    if (c.uncovered > 0) out.push('（有 ' + c.uncovered + ' 条旧事连提示素材都没有，已如实标出；不编造）');
    return out.join('\n');
  }
  function view() {
    const cfg = settings();
    const rd = readStore();
    const bad = (rd && rd.bad === true);
    return {
      settings: cfg,
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 recallCue 不是对象（旧档污染或手改），读数已置空' : '',
      last: bad ? null : (rd && rd.count ? rd : null),
      cuesByGrade: Object.assign({}, CUES_BY_GRADE),
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      storeKey: STORE_KEY
    };
  }
  function clear() { const w = writeStore({}); __shadow = {}; return w.ok ? { ok: true } : { ok: false, reason: w.reason }; }

  WA.recallCue = {
    VERSION: VERSION,
    STORE_KEY: STORE_KEY,
    CUES_BY_GRADE: Object.assign({}, CUES_BY_GRADE),
    require: require_,
    buildBlock: buildBlock,
    view: view,
    clear: clear,
    getSettings: function () { return settings(); },
    setSettings: function (patch) {
      if (!WA.settingsBus) return { ok: false, reason: 'settings-bus-absent' };
      try {
        const next = WA.settingsBus.normalize(__REG, Object.assign({}, DEF, settings(), patch || {}));
        WA.settingsBus.saveOrThrow(__REG, next);
        return { ok: true, settings: settings() };
      } catch (e) { return { ok: false, reason: 'save-failed', error: String((e && e.message) || e) }; }
    },
    stat: function () { return Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/recall-cue.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/recall-cue 已加载（' + VERSION + '）');
})();
