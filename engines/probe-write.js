/**
 * WorldAxis engines/probe-write.js (v2.651.0) — EXV38-06 打探/辟谣写口（V38-B2）
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K2「做不了」：`hearsay-ledger` 能记版本、能按听者读、能拼图、能对质，
 *   **但玩家不能主动打听，也不能公开否认**。现场读数：`ui/` 对
 *   `hearsayLedger.version` 的引用数为 0 —— 玩家在故事里永远是被动接收传闻的那个人。
 *   于是「去问问老王那件事」与「当众说这是瞎传」这两件最日常的事，界面上不存在。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `probeWrite.probe({ asker, target, eventRef })`：先向 owner 问「target 听说过吗」
 *   （`heard()`）；他没听说过就**如实拒**（`target-unheard`，绝不替他编一段内容）；
 *   听说了就把**他那一版原样**转成 asker 的版本（`version()`，`from: target`）。
 *   `probeWrite.deny({ who, eventRef, text, audience })`：把 who 的公开否认落成
 *   他自己的新版本，并逐人广播给 audience（每人一条，`from: who`）。
 *   **零 transact、零 draft 写法**：写全部转让 owner 的 `version()` —— 它已经管了
 *   「同一人同一事只留最新版、旧的 supersede 留痕」。复制一份写逻辑就是第二本账。
 *
 * ── 边界（写进头注，比断言更重要）────────────────────────────────
 *   ① **不编内容**：target 没听说过这件事 → `target-unheard`；打探不到就是打探不到，
 *      不许用「大概是这样」补一段让玩家以为问到了。
 *   ② **幂等**：asker 手上已经是同一版（逐字相同）就回 `identical` 且**不落盘** ——
 *      反复打探不该把账本撑爆，也不该把「听了几遍」记成「听了几个人」。
 *   ③ **广播不是已读**：`rebroadcast:'pending'` 如实说明「别人暂时还当你没听说/没否认」，
 *      不假装全城已经知道。
 *   ④ **拒收码原样转发**：owner 回 `too-many-versions` / `disabled` 等，本模块不吞不换，
 *      上层页面照原码回话（玩家看到的是原因，不是「失败了」）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_probe_write_settings_v1';
  const DEF = { enabled: true, maxAudience: 8 };
  const __REG = { key: LS_KEY, def: DEF, module: 'probeWrite',
    bounds: { maxAudience: [1, 24] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { probes: 0, denied: 0, told: 0, identical: 0, refused: 0, lastReason: '' };

  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }
  function bare(name) { return clean(name, 40).replace(/^p_/, ''); }

  function owner() {
    return (WA.hearsayLedger && typeof WA.hearsayLedger.version === 'function'
      && typeof WA.hearsayLedger.heard === 'function') ? WA.hearsayLedger : null;
  }

  /** 打探：向 target 问 eventRef 这件事。他听说过才转述，没听说过就拒。 */
  function probe(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const asker = bare(s.asker || s.who);
    const target = bare(s.target || s.to);
    const eventRef = clean(s.eventRef || s.event, 60);
    if (!asker || !target || !eventRef) {
      stat.refused++; stat.lastReason = 'missing-fields';
      return { ok: false, reason: 'missing-fields', need: ['asker', 'target', 'eventRef'] };
    }
    const o = owner();
    if (!o) {
      stat.refused++; stat.lastReason = 'owner-absent';
      return { ok: false, reason: 'owner-absent', file: 'engines/hearsay-ledger.js' };
    }
    let heard = null;
    try { heard = o.heard({ eventRef: eventRef, listener: target }); }
    catch (e) { stat.refused++; stat.lastReason = 'owner-threw'; return { ok: false, reason: 'owner-threw', hint: (e && e.message) || 'unknown' }; }
    if (!heard || heard.ok === false) {
      stat.refused++; stat.lastReason = (heard && heard.reason) || 'owner-threw';
      return { ok: false, reason: (heard && heard.reason) || 'owner-threw', target: target };
    }
    if (heard.known !== true) {
      stat.refused++; stat.lastReason = 'target-unheard';
      return { ok: false, reason: 'target-unheard', target: target, eventRef: eventRef,
        hint: '他也没听说过这件事 —— 打探不到就是打探不到，不替他编一段' };
    }
    const content = clean(heard.content, 140);
    // 幂等：手上已经是同一版就别再落一条（反复打探不该撑爆账本）。
    let mine = null;
    try { mine = o.heard({ eventRef: eventRef, listener: asker }); } catch (e) { mine = null; }
    if (mine && mine.ok !== false && mine.known === true && clean(mine.content, 140) === content) {
      stat.identical++; stat.lastReason = 'identical';
      return { ok: true, reason: 'identical', asker: asker, target: target, eventRef: eventRef,
        content: content, wrote: false, rebroadcast: 'none',
        hint: '你听到的是同一版 —— 没再记一遍' };
    }
    let w = null;
    try { w = o.version({ eventRef: eventRef, listener: asker, content: content, from: target, where: clean(s.where, 40) || '打听' }); }
    catch (e) { stat.refused++; stat.lastReason = 'owner-threw'; return { ok: false, reason: 'owner-threw', hint: (e && e.message) || 'unknown' }; }
    if (!w || w.ok === false) {
      stat.refused++; stat.lastReason = (w && w.reason) || 'owner-threw';
      return { ok: false, reason: (w && w.reason) || 'owner-threw', target: target };
    }
    stat.probes++;
    return { ok: true, reason: 'probed', asker: asker, target: target, eventRef: eventRef,
      content: content, id: w.id || null, wrote: true, rebroadcast: 'pending',
      hint: '你向「' + target + '」打听到了这件事 —— 别人暂时还当你没听说' };
  }

  /** 辟谣：本人公开否认 + 逐人广播（每人一条，来源记成本人）。 */
  function deny(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const who = bare(s.who || s.asker);
    const eventRef = clean(s.eventRef || s.event, 60);
    const text = clean(s.text || s.content, 100);
    if (!who || !eventRef || !text) {
      stat.refused++; stat.lastReason = 'missing-fields';
      return { ok: false, reason: 'missing-fields', need: ['who', 'eventRef', 'text'] };
    }
    const o = owner();
    if (!o) {
      stat.refused++; stat.lastReason = 'owner-absent';
      return { ok: false, reason: 'owner-absent', file: 'engines/hearsay-ledger.js' };
    }
    const declare = '否认：' + text;
    let w = null;
    try { w = o.version({ eventRef: eventRef, listener: who, content: declare, from: '本人声明', where: clean(s.where, 40) || '公开' }); }
    catch (e) { stat.refused++; stat.lastReason = 'owner-threw'; return { ok: false, reason: 'owner-threw', hint: (e && e.message) || 'unknown' }; }
    if (!w || w.ok === false) {
      stat.refused++; stat.lastReason = (w && w.reason) || 'owner-threw';
      return { ok: false, reason: (w && w.reason) || 'owner-threw' };
    }

    const list = Array.isArray(s.audience) ? s.audience : [];
    const told = [];
    const refused = [];
    list.slice(0, cfg.maxAudience).forEach(function (name) {
      const one = bare(name);
      if (!one || one === who) return;
      let r = null;
      try { r = o.version({ eventRef: eventRef, listener: one, content: who + '公开否认：' + text, from: who, where: clean(s.where, 40) || '公开' }); }
      catch (e) { r = { ok: false, reason: 'owner-threw' }; }
      if (r && r.ok !== false) { told.push(one); stat.told++; }
      else refused.push({ who: one, reason: (r && r.reason) || 'owner-threw' });
    });

    stat.denied++;
    return {
      ok: true, reason: 'denied', who: who, eventRef: eventRef, declared: declare, id: w.id || null,
      told: told, refused: refused, audienceAll: list.length, capped: list.length > cfg.maxAudience,
      rebroadcast: told.length ? 'pending' : 'no-audience',
      hint: told.length
        ? ('已落盘；对 ' + told.length + ' 人广播了这次否认 —— 传开还需要时间')
        : '已记下你本人否认；没有广播对象（要么没填人，要么名单被截断了）'
    };
  }

  function view() {
    const cfg = settings();
    if (!cfg.enabled) return { ok: true, enabled: false, reason: 'disabled', text: '打探/辟谣休眠（开关关着）' };
    if (!owner()) {
      return { ok: true, enabled: true, wired: false,
        text: '写口没接上：hearsay-ledger 不在场（engines/hearsay-ledger.js）—— 这是接线缺口，不是「没人可问」' };
    }
    return { ok: true, enabled: true, wired: true, maxAudience: cfg.maxAudience,
      text: '可打探（向某人问某事）· 可辟谣（本人否认 + 逐人广播）' };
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

  function reset() { stat.probes = 0; stat.denied = 0; stat.told = 0; stat.identical = 0; stat.refused = 0; stat.lastReason = ''; return { ok: true }; }

  WA.probeWrite = {
    version: VERSION,
    probe: probe,
    deny: deny,
    view: view,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/probe-write.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/probe-write 已加载（' + VERSION + '）');
  }
})();