/**
 * WorldAxis ui/ui-host.js (v2.670.0) — UI 组件契约 + 局部刷新宿主（A 方案：不引框架的组件化）
 *
 * ── 它治什么（现场量出来的缺口）──────────────────────────────────
 *   ui/panel.js 的 44 个 render* 一直是「整块重排」：renderBody() 每次都
 *   `target.textContent = ''` 再逐个 appendChild —— 哪怕这一帧的产物与上一帧**逐字节相同**。
 *   同态重绘（同一个动作被重复点、设置回调里调 renderBody()）会：
 *     · 重解析一遍 HTML、重建整棵 DOM；
 *     · 丢掉未变节点的身份（滚动位置、输入焦点、已经绑好的 onclick 全没了）。
 *   实测 renderBody() 的调用点几十处，多数发生在用户点一下控件之后 —— 重建的代价本可以不出。
 *
 * ── 契约四条（全是否定式）────────────────────────────────────────
 *   ① define(spec)：组件 = { id, render(arg) -> string, commit(el, html) }。
 *      **为什么 commit 必须由调用方给、宿主不设默认值**：本仓的出口必须走 stageOut
 *      ——观测视角过滤（perspective.applyView）发生在**进 DOM 之前**。宿主自己
 *      `el.innerHTML = html` 会把玩家视角该摘的 data-omniscient 节点直接放进 DOM。
 *      没有 commit ⇒ 具名拒挂（missing-commit），宿主不猜。
 *   ② mount(id, el, arg)：首帧。渲染 → commit → 在 el 上挂托管标记。
 *   ③ refresh(id, el, arg)：读数与上一帧**逐字节相同** ⇒ 不动 DOM（action:'skip'，
 *      节点身份全保留）；不同 ⇒ commit 重排（action:'recomposed'）。
 *      没挂过 ⇒ 等价于 mount（不会把「第一次」当成「跳过」）。
 *   ④ dispose(id, el)：摘掉托管标记并调 spec.dispose（若有）。
 *
 * ── 为什么这一版只做「整帧相同就跳过」、不做子节点 diff ─────────────
 *   本仓渲染产物是**一坨字符串**（render* -> string），没有稳定的 key 与子组件边界。
 *   在字符串层做子节点 diff 只能靠「指纹像不像」的猜法：猜错就把未变节点换掉了，
 *   而「看起来还对」正是这类改法最坏的失败形态（滚动/焦点丢得静默，读数还显示成功）。
 *   局部刷新留到页面真按组件边界拆出来那天：那时 spec 自带 update(el, arg)，
 *   **由组件自己说**怎么刷，宿主只管调。这一版只把地基（契约 + 托管 + 读数）钉住。
 *
 * ── 反静默（三条）────────────────────────────────────────────────
 *   · 未注册的 id ⇒ { ok:false, reason:'not-registered' }（不渲染空壳）
 *   · el 不在 / 无 render / 无 commit ⇒ 具名拒挂（refused 计数）
 *   · render 抛异常 / 返回非字符串 ⇒ threw（**不**吞成「正常但空」）
 *   · stat() 给七个数：defined / mounts / skipped / recomposed / refused / threw / disposed
 *
 * ── 零写、零控件、零 id ──────────────────────────────────────────
 *   本文件只调度，不造 DOM、不碰 store / settings、不裸调 Date.now / Math.random。
 *   它不持有任何节点引用（托管标记挂在 el 自己身上）—— 无全局弱表、无泄漏面。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.670.0';

  /** 组件登记表：id -> { id, version, render, commit, dispose } */
  const REG = Object.create(null);
  /** 读数：七个计数器（与仓内其它引擎 stat() 同形）。 */
  const N = { mounts: 0, skipped: 0, recomposed: 0, refused: 0, threw: 0, disposed: 0, redefined: 0 };

  const HOST_KEY = '__waHost';

  function stat() {
    return {
      version: VERSION,
      defined: Object.keys(REG).length,
      mounts: N.mounts, skipped: N.skipped, recomposed: N.recomposed,
      refused: N.refused, threw: N.threw, disposed: N.disposed, redefined: N.redefined,
    };
  }

  function list() {
    return Object.keys(REG).map(function (k) { return { id: k, version: REG[k].version }; });
  }

  /**
   * 登记一个组件。
   * **重复登记 = 覆盖**（不报错）：ui-gate 等门禁的 fresh() 会在同一个 vm 上下文里
   * 反复重装 ui/*.js（`window.WorldAxis = window.WorldAxis || {}` 复用同一个 WA），
   * 于是同一份 define 会被执行 N 遍。若按「重复即拒」处理，第二遍起组件就消失了
   * —— 那不是防御，是把门禁自己弄红。覆盖是幂等的（同 id 同 render），计 redefined 便于读数。
   */
  function define(spec) {
    if (!spec || typeof spec !== 'object') { N.refused++; return { ok: false, reason: 'bad-spec' }; }
    const id = String(spec.id || '').trim();
    if (!id) { N.refused++; return { ok: false, reason: 'missing-id' }; }
    if (typeof spec.render !== 'function') { N.refused++; return { ok: false, reason: 'missing-render' }; }
    if (typeof spec.commit !== 'function') { N.refused++; return { ok: false, reason: 'missing-commit' }; }
    if (REG[id]) N.redefined++;
    REG[id] = {
      id: id,
      version: String(spec.version || ''),
      render: spec.render,
      commit: spec.commit,
      dispose: typeof spec.dispose === 'function' ? spec.dispose : null,
    };
    return { ok: true, id: id };
  }

  /** 读一帧：render 抛错 / 返回非字符串都如实出表（不吞成空串）。 */
  function _read(spec, arg) {
    let html;
    try { html = spec.render(arg); }
    catch (e) { N.threw++; return { ok: false, reason: 'render-threw', detail: String((e && e.message) || e) }; }
    if (typeof html !== 'string') {
      N.threw++;
      return { ok: false, reason: 'render-not-string', detail: typeof html };
    }
    return { ok: true, html: html };
  }

  function _commit(spec, el, html) {
    try { spec.commit(el, html); }
    catch (e) { N.threw++; return { ok: false, detail: String((e && e.message) || e) }; }
    return { ok: true };
  }

  function mount(id, el, arg) {
    const spec = REG[id];
    if (!spec) { N.refused++; return { ok: false, reason: 'not-registered', id: id }; }
    if (!el || typeof el !== 'object') { N.refused++; return { ok: false, reason: 'bad-host', id: id }; }
    const r = _read(spec, arg);
    if (!r.ok) return r;
    const c = _commit(spec, el, r.html);
    if (!c.ok) return { ok: false, reason: 'commit-threw', detail: c.detail, id: id };
    el[HOST_KEY] = { id: id, html: r.html };
    N.mounts++;
    return { ok: true, id: id, action: 'mount', bytes: r.html.length };
  }

  /**
   * 刷新：**逐字节相同 ⇒ 不动 DOM**。
   * 注意「没挂过」与「内容相同」是两件事：没挂过就走 mount（否则 el 里是空壳而读数说 skip，
   * 这正是本仓最忌的「静默成功」）。
   */
  function refresh(id, el, arg) {
    const spec = REG[id];
    if (!spec) { N.refused++; return { ok: false, reason: 'not-registered', id: id }; }
    if (!el || typeof el !== 'object') { N.refused++; return { ok: false, reason: 'bad-host', id: id }; }
    const cur = el[HOST_KEY];
    if (!cur || cur.id !== id) return mount(id, el, arg);
    const r = _read(spec, arg);
    if (!r.ok) return r;
    if (r.html === cur.html) {
      N.skipped++;
      return { ok: true, id: id, action: 'skip', bytes: r.html.length };
    }
    const c = _commit(spec, el, r.html);
    if (!c.ok) return { ok: false, reason: 'commit-threw', detail: c.detail, id: id };
    cur.html = r.html;
    N.recomposed++;
    return { ok: true, id: id, action: 'recomposed', bytes: r.html.length };
  }

  function dispose(id, el) {
    if (!el || typeof el !== 'object') { N.refused++; return { ok: false, reason: 'bad-host', id: id }; }
    const cur = el[HOST_KEY];
    if (cur && cur.id === id) { try { delete el[HOST_KEY]; } catch (e) { el[HOST_KEY] = null; } }
    const spec = REG[id];
    const d = { ok: true, id: id, called: false };
    if (spec && spec.dispose) {
      try { spec.dispose(el); d.called = true; }
      catch (e) { N.threw++; return { ok: false, reason: 'dispose-threw', detail: String((e && e.message) || e), id: id }; }
    }
    N.disposed++;
    return d;
  }

  WA.uiHost = {
    VERSION: VERSION,
    define: define,
    mount: mount,
    refresh: refresh,
    dispose: dispose,
    list: list,
    stat: stat,
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/ui-host.js', { kind: 'ui', ver: VERSION });
  }
})();
