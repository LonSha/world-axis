/**
 * WorldAxis engines/cost-preview.js (v2.651.0) — EXV38-11 代价预估（V38-B4）
 *
 * ── 它治什么（缺口，逐条现场读数）──────────────────────────────────
 *   `action-cost-feedback` 在**行动执行之后**从角色身上扣体力（`applyEvaluationCosts`），
 *   `act-step` 在**行动进行之中**记「到哪一步了」（`record`）。两台都只在**事后 / 事中**
 *   说话 —— 没有任何一台在落子之前回答「这一下要花什么、花完还剩多少」。
 *   旁证：`grep -n 'getSettings' engines/action-cost-feedback.js` 零命中，
 *   `WA.actionCostFeedback` 只导出 `applyEvaluationCosts` **一个写口**：
 *   连「代价的默认值是多少」都读不出来，更不用说预估。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `costPreview.preview({actorId, actionKey, baseCost?, intensity?})` 把 owner 的
 *   `applyEvaluationCosts` **在沙箱里真跑一遍**，把它本来会落下的扣减翻译成
 *   `{ spends[], hurts[], whoObjects[] }`，然后**一个字节都不写进真世界**。
 *
 * ── 为什么是「真跑 owner」而不是「抄一遍公式」（铁律 7 的正面回答）────────
 *   扣减公式（`round(raw * intensity * multiplier)` / `fatigue += round(cost*0.5)` /
 *   `stamina <= threshold ⇒ exhausted`）住在 owner 里。把它抄一份进本模块的那天起，
 *   两边就会在某次调参后悄悄不同 —— 而那正是本仓反复治理的「两处判同一个数」。
 *   故本模块**不复制公式**，只复制「跑一次的那个姿势」。
 *
 * ── 一个必须写下来的现场事实（否则下一个人会踩）────────────────────
 *   `applyEvaluationCosts` 直接读 `WA.store.transact`，**不吃 `core/exec.js` 的沙箱**
 *   —— 沙箱只经 `exec.storeOf()` 提供隔离门面，替换不了 `WA.store` 这个全局。
 *   所以本模块的沙箱姿势是：在**调用期间**把 `WA.store.transact` 这一个方法指向
 *   `exec.sandStore()` 的门面，跑完在 `finally` 里无条件指回原方法，并用**真世界指纹**
 *   （跑前/跑后各取一次）证明这一次预演一个字节都没写进真世界（`untouched`）。
 *
 *   为什么不是整个换掉 `WA.store`：那样等于在所有模块眼前把真世界抽走一瞬，
 *   任何一次重入都会读到别人的世界；且静态门禁会如实把它判成「跨文件写 store」+ 环
 *   （module-cycle-gate 现场咬出来的）。打一个方法补丁已经是够小的口子。
 *   什么时候可以删：当 owner 改走 `exec.storeOf` 之后，本段可直接删掉，
 *   `untouched` 断言仍应保留。
 *
 * ── 边界（全是否定式）────────────────────────────────────────────
 *   ① **只说「花什么」，不说「值不值」**：体力 / 疲劳 / 力竭三档是 owner 算的；
 *      「这笔买卖划不划算」不是本模块的判据，也不该由账本替玩家判。
 *   ② **`whoObjects` 是空的，不是「没人反对」**：本仓没有「谁反对」的账
 *      （`grep -rn 'objection|consent|objectsTo' engines/` 零命中），故本模块返回
 *      `[]` 并同时给 `whoObjectsSource:'absent'` + 一句点名。将来谁立了这台账，
 *      把它接进来、把 `absent` 换成 owner 名即可 —— **不要在这里编一个人出来**。
 *   ③ **算不出来就说算不出来**：owner 缺席 / 缺 actorId / 缺 actionKey / 沙箱不可用
 *      ⇒ `ok:false` + 逐条 reason，**绝不返回一份「零消耗」的假账单**
 *      （假账单比没有更坏：玩家会照着它落子）。
 *   ④ **不预演正文**：这一下「读起来会怎样」不在本模块能力内，`unknown` 里如实列出。
 *   ⑤ **行动者没档案时不假设 100**：读不到 `actors[id].stamina` 就不报 `from`，
 *      只在 `unknown` 里点名 —— 假设一个数就是替世界撒谎。
 *   ⑥ 总开关默认开启；关掉时 `preview` 报 `disabled`，不给半份账单。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.651.0';
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const LS_KEY = 'worldaxis_cost_preview_settings_v1';
  const DEF = { enabled: true };
  const __REG = { key: LS_KEY, def: DEF, module: 'costPreview' };
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) { try { WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]); } catch (e) {} }
  const stat = { previews: 0, refused: 0, unchanged: 0, drifted: 0, lastReason: '', faults: {} };
  function clean(v, n) { return typeof v === 'string' ? v.slice(0, n || 80) : ''; }
  function noteFault(r) { stat.faults[r] = (stat.faults[r] || 0) + 1; }
  function refuse(reason, extra) {
    stat.refused++; stat.lastReason = reason; noteFault(reason);
    return Object.assign({ ok: false, reason: reason, dryRun: true }, extra || {});
  }
  /**
   * 真世界指纹。本模块只可能动三处：`actors[id]` 的三读数、`actionCostLogs` 的条数、
   *   以及整份状态的字节数（兜住「改了别的地方」）。任何一处变了 ⇒ 预演脏了，如实报。
   */
  function worldPrint(actorId) {
    try {
      const s = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {};
      const a = (actorId && s.actors) ? s.actors[actorId] : null;
      return JSON.stringify({
        bytes: JSON.stringify(s).length,
        actor: a ? [a.stamina, a.fatigue, (Array.isArray(a.conditions) ? a.conditions.length : -1)] : null,
        logs: Array.isArray(s.actionCostLogs) ? s.actionCostLogs.length : -1
      });
    } catch (e) { return 'print-failed'; }
  }
  let last = null;
  /**
   * 预估一次行动的代价。
   * @param {object} spec { actorId|who, actionKey|action, baseCost?, intensity?, at? }
   */
  function preview(spec) {
    const cfg = settings();
    if (!cfg.enabled) return refuse('disabled', { hint: '代价预估已关闭（本模块总开关），不给半份账单' });
    const s = (spec && typeof spec === 'object') ? spec : {};
    const actorId = clean(s.actorId || s.who, 40);
    const actionKey = clean(s.actionKey || s.action, 60);
    if (!actorId) return refuse('missing-actor', { hint: '要问「花什么」先说是谁在做' });
    if (!actionKey) return refuse('missing-action-key', { hint: '要问「花什么」先说是哪一下' });
    const owner = WA.actionCostFeedback;
    if (!owner || typeof owner.applyEvaluationCosts !== 'function') {
      return refuse('owner-absent', {
        owner: 'engines/action-cost-feedback.js',
        hint: '代价预估没有真源：先装 owner，再问本模块（本模块不自己发明消耗规则）'
      });
    }
    const ex = WA.exec;
    if (!ex || typeof ex.cloneState !== 'function' || typeof ex.sandStore !== 'function'
        || typeof ex.withContext !== 'function') {
      return refuse('exec-absent', {
        owner: 'core/exec.js',
        hint: '没有沙箱就不许预演：预演碰真世界 = 假预演'
      });
    }
    const before = worldPrint(actorId);
    const base = ex.cloneState(WA);
    if (!base) return refuse('clone-failed', { hint: '世界状态深拷贝失败（循环引用？），不猜一份来跑' });
    const sand = ex.sandStore(base);
    const at = Number.isFinite(s.at) ? s.at : clockNow('costPreview');
    const ctx = {
      store: sand,
      world: WA.world,
      clock: { now: function () { return at; }, wall: function () { return at; }, label: 'costPreview' },
      stat: { runs: 0, steps: 0, lastReason: '', faults: {} },
      sink: base,
      writes: 0
    };
    // ← 现场事实：owner 直接读 `WA.store.transact`（见头注），exec 沙箱换不到它。
    //   只给这一个方法打补丁：不改 `WA.store` 本身（那会把真世界从所有模块眼前抽走一瞬，
    //   静态门禁会如实判成跨文件写 + 环）。
    const realStore = WA.store;
    const realTransact = (realStore && typeof realStore.transact === 'function') ? realStore.transact : null;
    const patched = !!realTransact;
    let r = null;
    try {
      if (patched) {
        realStore.transact = function (fn, why) { return sand.transact(fn, why); };
      }
      r = ex.withContext(ctx, function () {
        return owner.applyEvaluationCosts({
          actorId: actorId, actionKey: actionKey,
          baseCost: s.baseCost, intensity: s.intensity, at: at
        });
      });
    } catch (e) {
      r = { ok: false, reason: 'owner-threw' };
      noteFault('owner-threw');
    } finally {
      if (patched) realStore.transact = realTransact;
    }
    const after = worldPrint(actorId);
    const untouched = (before === after);
    if (untouched) stat.unchanged++;
    else { stat.drifted++; noteFault('world-drifted'); }
    if (!r || r.ok !== true) {
      return {
        ok: false, reason: (r && r.reason) || 'owner-no-answer', dryRun: true,
        untouched: untouched, actorId: actorId, actionKey: actionKey,
        hint: 'owner 没给出代价结论（不是「不用花」）：' + ((r && r.reason) || 'unknown')
      };
    }
    // `from` 侧必须从**真世界**取：从沙箱里取等于拿结果当起点。
    const realActor = (function () {
      try {
        const st = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {};
        return (st.actors && st.actors[actorId]) || null;
      } catch (e) { return null; }
    })();
    const fromStamina = (realActor && typeof realActor.stamina === 'number') ? realActor.stamina : null;
    const fromFatigue = (realActor && typeof realActor.fatigue === 'number') ? realActor.fatigue : null;
    const wasExhausted = !!(realActor && Array.isArray(realActor.conditions)
      && realActor.conditions.indexOf('exhausted') >= 0);

    const spends = [];
    const hurts = [];
    if (fromStamina !== null && typeof r.remainingStamina === 'number') {
      spends.push({
        what: '体力', key: 'stamina', from: fromStamina, to: r.remainingStamina,
        delta: r.remainingStamina - fromStamina, unit: '点', by: 'actionCostFeedback'
      });
      hurts.push({ who: actorId, what: '体力', from: fromStamina, to: r.remainingStamina,
        note: '这一下扣 ' + (r.cost || 0) + ' 点体力' });
    }
    if (fromFatigue !== null && typeof r.fatigue === 'number') {
      spends.push({
        what: '疲劳', key: 'fatigue', from: fromFatigue, to: r.fatigue,
        delta: r.fatigue - fromFatigue, unit: '点', by: 'actionCostFeedback'
      });
    }
    const willExhaust = !!(r.exhausted && !wasExhausted);
    if (willExhaust) {
      hurts.push({ who: actorId, what: '力竭', from: '否', to: '是',
        note: '扣完体力见底，会追加「力竭」状态（之后的行动会被挡住）' });
    }
    const unknown = ['正文：这一下读起来会怎样，不由代价账回答'];
    if (spends.length === 0) {
      unknown.push('行动者的体力/疲劳账读不到（可能还没有档案），本模块不替你假设 100');
    }
    const whoObjects = [];
    const whoObjectsNote = '本仓没有「谁反对」的账（objection / consent / objectsTo 零命中）：这一栏是空的，不是「没人反对」';
    const cost = Number.isFinite(r.cost) ? r.cost : null;
    const mult = Number.isFinite(r.multiplier) ? r.multiplier : 1;
    const text = spends.length
      ? ('这一下花 ' + cost + ' 点体力（难度加权 ×' + mult + '）：体力 ' + fromStamina + ' → '
        + r.remainingStamina + (willExhaust ? '，会力竭' : ''))
      : ('这一下花 ' + cost + ' 点体力（难度加权 ×' + mult + '）；行动者的体力账读不到，剩多少无法回答');
    stat.previews++;
    last = {
      actorId: actorId, actionKey: actionKey, cost: cost, multiplier: mult,
      spends: spends, hurts: hurts, willExhaust: willExhaust,
      untouched: untouched, at: at, text: text
    };
    return Object.assign({ ok: true, dryRun: true }, last, {
      whoObjects: whoObjects,
      whoObjectsSource: 'absent',
      whoObjectsNote: whoObjectsNote,
      unknown: unknown
    });
  }
  function view() {
    return {
      ok: true,
      last: last ? Object.assign({}, last, {
        spends: last.spends.slice(), hurts: last.hurts.slice()
      }) : null,
      text: last ? last.text : '还没有预估过任何一次行动的代价'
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
    stat.previews = 0; stat.refused = 0; stat.unchanged = 0; stat.drifted = 0;
    stat.lastReason = ''; stat.faults = {}; last = null;
    return { ok: true };
  }
  WA.costPreview = {
    version: VERSION,
    preview: preview,
    view: view,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/cost-preview.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/cost-preview 已加载（' + VERSION + '）');
})();
