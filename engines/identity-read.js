/**
 * WorldAxis engines/identity-read.js (v2.651.0) — EXV38-01 形象合读（V38-B1）
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K1「读不到」：`appearance`（体貌/五官分层）、`appearance-lexicon`（词表）、
 *   `attire-state`（衣着状态）、`masks`（假面·口径 vs 露馅）、`persona-anchor`（人设锚）
 *   五台各自成文，**没有一台替玩家回答一句话：「我此刻在别人眼里是什么样」**。
 *   玩家看到的是几个孤立数字，看不到自己这张脸/这身衣/这层面具的合成像。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `identityRead.view(who?)` 是**只读合读口**：给 who 就把五台的现场态合成一张
 *   「此刻的样子」卡（look / attire / mask / personaNote / since + sources[]）；
 *   不给 who 就把「有多少人立了像」的总账数出来。**零世界写**：只调五台的只读口
 *   与 `WA.store.get()` 读快照，不 transact、不落任何键。
 *
 * ── 边界（写进头注，比断言更重要）────────────────────────────────
 *   ① **零世界写**：本模块不 own 任何 store 键，不 transact。它只把别人算好的读出来。
 *   ② **不编读数**：某台缺席（未装载）就如实写「未装载」，不补默认像；某人没有
 *      某一段就留空并标 `missing[]`，不拿词表凑一段「像样」的描述。
 *   ③ **只做扩展不新建模拟**（铁律 7）：五台既有 owner 都还在各算各的，本模块只
 *      加一层派生读，不重建任何模拟。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  const LS_KEY = 'worldaxis_identity_read_settings_v1';
  const DEF = { enabled: true };
  const __REG = { key: LS_KEY, def: DEF, module: 'identityRead' };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { views: 0, composites: 0, refused: 0, lastReason: '' };

  function snap() { return (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {}; }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 40); }

  /** 数出各台的「立像人数」，供不传 who 时的总账。全部读快照，零写。 */
  function rosterCounts() {
    const s = snap();
    const appRows = arr(s.appearance && s.appearance.rows);
    const maskRows = arr(s.masks && s.masks.rows);
    const anchors = (s.personaAnchor && s.personaAnchor.anchors && typeof s.personaAnchor.anchors === 'object')
      ? Object.keys(s.personaAnchor.anchors) : [];
    // attire 的落键名随版本可能不同，两个候选都认，读得到就数，读不到如实 0。
    const attRows = arr(s.attire && s.attire.rows).length ? arr(s.attire && s.attire.rows)
      : arr(s.attireState && s.attireState.rows);
    return {
      appearance: appRows.length,
      attire: attRows.length,
      masks: maskRows.length,
      personaAnchor: anchors.length,
      lexicon: !!(WA.appearanceLexicon && WA.appearanceLexicon.LEXICON)
    };
  }

  /** 把五台的只读口合读成一个人此刻的样子。缺席/缺段如实标，不编。 */
  function compose(who) {
    const w = clean(who, 40);
    const sources = [];
    const missing = [];
    const out = { who: w, look: null, attire: null, mask: null, personaNote: null, since: null };

    if (WA.appearance && typeof WA.appearance.read === 'function') {
      try { const r = WA.appearance.read(w); if (r && r.ok) { out.look = r; sources.push('appearance'); } else missing.push('appearance'); }
      catch (e) { missing.push('appearance'); }
    } else missing.push('appearance');

    if (WA.attireState && typeof WA.attireState.read === 'function') {
      try { const r = WA.attireState.read(w); if (r && r.ok) { out.attire = r; sources.push('attireState'); } else missing.push('attireState'); }
      catch (e) { missing.push('attireState'); }
    } else missing.push('attireState');

    if (WA.masks && typeof WA.masks.read === 'function') {
      try { const r = WA.masks.read(w); if (r && r.ok) { out.mask = { face: r.face, tell: r.tell }; sources.push('masks'); } else missing.push('masks'); }
      catch (e) { missing.push('masks'); }
    } else missing.push('masks');

    if (WA.personaAnchor && typeof WA.personaAnchor.getAnchor === 'function') {
      try { const r = WA.personaAnchor.getAnchor(w); if (r && r.ok !== false) { out.personaNote = r.anchor || r.note || r; sources.push('personaAnchor'); } else missing.push('personaAnchor'); }
      catch (e) { missing.push('personaAnchor'); }
    } else missing.push('personaAnchor');

    // since：取各段里最早提到的 at（有就给，没有就 null，不编时间）。
    const ats = [];
    if (out.look && out.look.at) ats.push(out.look.at);
    if (out.attire && out.attire.at) ats.push(out.attire.at);
    out.since = ats.length ? ats.slice().sort()[0] : null;
    out.missing = missing;
    out.sources = sources;
    return out;
  }

  function view(who) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: true, enabled: false, reason: 'disabled', total: 0, text: '休眠', rows: [] }; }
    stat.views++;
    const w = clean(who, 40);
    if (w) {
      const card = compose(w);
      stat.composites++;
      const bits = [];
      if (card.look && card.look.formLabel) bits.push(card.look.formLabel);
      else if (card.look && card.look.tier) bits.push(String(card.look.tier));
      if (card.mask && card.mask.face) bits.push('口径「' + card.mask.face + '」');
      if (card.attire && card.attire.outfitStyle) bits.push(card.attire.outfitStyle);
      const text = bits.length ? bits.join(' · ') : '此人暂无可合读的形象段';
      return {
        ok: true, enabled: true, who: w, total: card.sources.length,
        text: text, card: card, rows: card.sources.map(function (k) { return { who: w, source: k }; })
      };
    }
    const c = rosterCounts();
    const total = Math.max(c.appearance, c.attire, c.masks, c.personaAnchor);
    const parts = [];
    parts.push('立像 ' + c.appearance + ' 人');
    if (c.attire) parts.push('换装 ' + c.attire + ' 人');
    if (c.masks) parts.push('假面 ' + c.masks + ' 张');
    if (c.personaAnchor) parts.push('人设锚 ' + c.personaAnchor + ' 条');
    const text = total ? parts.join(' · ') : '还没有人立像（appearance 尚无登记）';
    return { ok: true, enabled: true, total: total, text: text, counts: c, rows: [] };
  }

  function setSettings(patch) {
    if (!WA.settingsBus) return { ok: false, hint: 'settingsBus 不可用' };
    const merged = Object.assign({}, settings(), patch && typeof patch === 'object' ? patch : {});
    try { WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, merged)); }
    catch (e) { return { ok: false, hint: 'write-threw：' + (e && e.message ? e.message : '未知') }; }
    const back = settings();
    if (back.enabled !== merged.enabled) return { ok: false, hint: 'write-verify：写后回读不一致' };
    return { ok: true, settings: back };
  }

  function reset() { stat.views = 0; stat.composites = 0; stat.refused = 0; stat.lastReason = ''; return { ok: true }; }

  WA.identityRead = {
    view: view,
    compose: compose,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/identity-read.js', { kind: 'engine', ver: '2.651.0' });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/identity-read 已加载（2.651.0）');
  }
})();
