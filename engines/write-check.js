/**
 * WorldAxis engines/write-check.js (v2.668.0) — V44-A7 单一写闸（属主 / 限值 / 依赖）
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   本仓有 700+ 台引擎在写状态，**写入口按引擎各写各的校验**：有的查范围、有的不查；
 *   有的允许脚本改、有的不允许。同一类值在 A 引擎被夹到 0–100，在 B 引擎可以直接写 999。
 *   出问题时没有一处能回答「这次写入是谁、以什么身份、越了哪条限」。
 *
 * ── 命名坑（开工记录，别再踩）──────────────────────────────────
 *   本机原本想叫 `writeGate`，**撞了两个已经在用的名字**：`index.js` 的
 *   `WA.writeGate()`（写侧闸门转出）与 `core/store.js` 的 `store.writeGate()`
 *   （load-integrity 那条闸）。同名会让本引擎**覆盖那两处的对外口**，而现场
 *   不会报错，只会「闸门不再挡写」。所以本引擎叫 `writeCheck`：
 *   `writeGate` 判的是**存档加载完整性**，`writeCheck` 判的是**单次写入是否合规矩**——
 *   两件事，两个名字。
 *
 * ── 机制（一句说完）────────────────────────────────
 *   `check({owner, path, value, limits, rules})` 是一道**统一的写前检查**：
 *     ① 属主：`OWNERS` 里认得的身份；`REFUSED` 里的身份（脚本 / 挂件 / 插件）**一律不许写**
 *        规则自有路径 —— 这是本仓自己的边界，不是它们的锅；
 *     ② 限值：`limits[path]` 给的 `{type, min, max, integer}`；
 *     ③ 依赖：`rules` 里声明的「这个路径变了要顺带查谁」。
 *   `guard(ops, ctx)` 过一批提案，回 `{accepted, rejected}` —— **被拒的带拒绝码与原因**，
 *   不静默丢。
 *
 * ── 来源登记（只取机制，不取代码）────────────────────────────
 *   dsh-tavern `lib/domain/mvu-write-gate.js`（AGPL-3.0）的「所有写入过同一道闸 +
 *   属主白名单 + 卡里的 limits（类型/范围/整数）+ 规则依赖」口径。
 *   本仓的拒绝码、limits 形状、与 guard 的批处理形状是自己定的。
 *
 * ── 八条边界 ──────────────────────────────────────────────
 *   ① **零写**：只判，不写；不碰存档、不碰 ActionDesk。
 *   ② **不猜属主**：不传 owner ⇒ `no-owner`（不是「默认允许」）。
 *   ③ **规则自有路径只许规则写**：`REFUSED` 里的身份写规则路径 ⇒ `owner-refused`。
 *   ④ **没声明限值就不夹**：`limits` 里没有这条路径 ⇒ 放行但记 `unchecked`（不是「通过校验」）。
 *   ⑤ **整数约束单独说**：`integer:true` 而值带小数 ⇒ `not-integer`（不替它四舍五入）。
 *   ⑥ **越界不悄悄夹**：写闸只**拒**；夹值由 `damper-clamp` 那种明说的模块干。
 *   ⑦ **依赖要写清方向**：`rules[path]` 里列的是「顺带要查的路径」，查不出的记 `depend-unresolved`。
 *   ⑧ **幂等**：同一份 ops 判两次，结果一致（无内部状态）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.669.0';
  const stat = { checks: 0, accepted: 0, rejected: 0, unchecked: 0, lastCode: '' };

  /** 认得的写入口身份。 */
  const OWNERS = Object.freeze([
    'settlement', 'rules', 'panel', 'widget', 'script', 'plugin', 'opening', 'migration', 'engine'
  ]);
  /** 这些身份**不许**写规则自有路径（规则是规则，别人不许代写）。 */
  const REFUSED = Object.freeze({ script: true, widget: true, plugin: true });

  const WHY = Object.freeze({
    'no-owner': '没有写入口身份 —— 不知道是谁在写，就不放行',
    'unknown-owner': '写入口身份不在白名单里',
    'no-path': '没写清要改哪条路径',
    'owner-refused': '这个身份不许写规则自有路径（规则只能由 rules 写）',
    'bad-type': '这条路径的限值声明了类型，但给的值不是那个类型',
    'not-integer': '这条路径要求整数，给的值带小数',
    'below-min': '低于限值下限',
    'above-max': '高于限值上限',
    'depend-unresolved': '依赖的路径没有读到当前值，这条只能记「未决」'
  });

  function str(v) { return typeof v === 'string' ? v : (v == null ? '' : String(v)); }
  function refuse(code, extra) {
    stat.rejected++; stat.lastCode = code;
    return Object.assign({ ok: false, code: code, why: WHY[code] || code }, extra || {});
  }

  /**
   * 单条写入检查。
   *   input: {owner, path, value, limits, rules, ruleOwned:boolean, read:fn}
   *   limits: { '/stat_data/好感': {type:'number'|'string'|'boolean', min:0, max:100, integer:true} }
   *   rules : { '/stat_data/好感': ['/stat_data/信任'] }   ← 变了要顺带查谁
   */
  function check(input) {
    stat.checks++;
    const o = (input && typeof input === 'object') ? input : {};
    const owner = str(o.owner);
    if (!owner) return refuse('no-owner');
    if (OWNERS.indexOf(owner) < 0) return refuse('unknown-owner', { owner: owner });
    const path = str(o.path);
    if (!path) return refuse('no-path');
    // 规则自有路径：只有 rules 能写。
    if (o.ruleOwned === true && REFUSED[owner]) return refuse('owner-refused', { owner: owner, path: path });

    const lim = (o.limits && typeof o.limits === 'object' && o.limits[path]) ? o.limits[path] : null;
    if (!lim) {
      stat.unchecked++; stat.accepted++;
      return { ok: true, path: path, owner: owner, checked: false, note: '这条路径没有声明限值 —— 放行，但记「未校验」' };
    }
    const v = o.value;
    const numeric = (lim.type === 'number') || (lim.min !== undefined) || (lim.max !== undefined);
    if (numeric) {
      if (typeof v !== 'number' || !Number.isFinite(v)) return refuse('bad-type', { path: path, want: 'number', value: String(v) });
      if (lim.integer === true && Math.floor(v) !== v) return refuse('not-integer', { path: path, value: String(v) });
      if (lim.min !== undefined && v < lim.min) return refuse('below-min', { path: path, value: String(v), min: lim.min });
      if (lim.max !== undefined && v > lim.max) return refuse('above-max', { path: path, value: String(v), max: lim.max });
    } else if (lim.type === 'string' && typeof v !== 'string') {
      return refuse('bad-type', { path: path, want: 'string', value: String(v) });
    } else if (lim.type === 'boolean' && typeof v !== 'boolean') {
      return refuse('bad-type', { path: path, want: 'boolean', value: String(v) });
    }
    // 依赖：只报「有没有读到当前值」，不替它算。
    const deps = (o.rules && Array.isArray(o.rules[path])) ? o.rules[path] : [];
    const unresolved = [];
    if (deps.length) {
      const read = typeof o.read === 'function' ? o.read : null;
      for (let i = 0; i < deps.length; i++) {
        let val;
        try { val = read ? read(deps[i]) : undefined; } catch (e) { val = undefined; }
        if (val === undefined || val === null || !Number.isFinite(Number(val))) unresolved.push(deps[i]);
      }
    }
    if (unresolved.length) {
      stat.rejected++; stat.lastCode = 'depend-unresolved';
      return { ok: false, code: 'depend-unresolved', why: WHY['depend-unresolved'], path: path, unresolved: unresolved };
    }
    stat.accepted++;
    return { ok: true, path: path, owner: owner, checked: true, deps: deps.length };
  }

  /**
   * 过一批提案：`ops` = [{op, path, value}]。
   *   返回 {ok, accepted:[…], rejected:[…]} —— 被拒的**留在 rejected 里**，不静默消失。
   */
  function guard(ops, ctx) {
    const arr = Array.isArray(ops) ? ops : [];
    const c = (ctx && typeof ctx === 'object') ? ctx : {};
    const accepted = [];
    const rejected = [];
    for (let i = 0; i < arr.length; i++) {
      const op = arr[i];
      if (!op || typeof op !== 'object') { rejected.push({ index: i, code: 'no-path', why: WHY['no-path'] }); continue; }
      const r = check({
        owner: c.owner, path: op.path, value: op.value,
        limits: c.limits, rules: c.rules, ruleOwned: c.ruleOwned, read: c.read
      });
      if (r.ok) accepted.push({ index: i, op: op.op || 'set', path: op.path, value: op.value, checked: r.checked === true });
      else rejected.push(Object.assign({ index: i, path: op.path }, r));
    }
    return { ok: rejected.length === 0, accepted: accepted, rejected: rejected, total: arr.length };
  }

  function view() {
    return { checks: stat.checks, accepted: stat.accepted, rejected: stat.rejected, unchecked: stat.unchecked };
  }

  WA.writeCheck = {
    VERSION: VERSION, OWNERS: OWNERS, REFUSED: REFUSED, WHY: WHY,
    check: check, guard: guard, view: view,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/write-check.js', { kind: 'engine', ver: VERSION });
  }
})();