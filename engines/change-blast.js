/**
 * WorldAxis engines/change-blast.js (v2.668.0) — V44-A5 波及面预览（改之前先算会动到谁）
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   本仓有 `branch-diff`（改完比两棵树）与 `aftermath-impact`（事后算余波），
 *   但**没有任何一处回答「我现在要改这条设定，会波及谁」**。于是作者改一条「某人的身份」
 *   只能改完再看：哪一章的叙述对不上了、哪个只该在某线可见的计划漏到了主线、
 *   哪条记录的时间区间越界了 —— 全是改完才发现。
 *
 * ── 机制（一句说完）────────────────────────────────
 *   `preview({change, index})` 纯读一遍索引，回四张清单：
 *     touched    — 引用了这条目标、因而可能失真的记录
 *     outOfBounds— 改后区间会越界（落在 [lineFrom, lineTo] 之外的）记录
 *     visibility — 可见性会翻转的计划（计划 → 线 → 改前/改后）
 *     chapters   — touched 里被正文讲述过的章（这些章要人复读）
 *   **只回答问题，不落修订**：返回值里没有一个写口，`changed:false` 恒为真。
 *
 * ── 来源登记（只取机制，不取代码）────────────────────────────
 *   neuro-book `packages/nb-canon/src/world/blast.ts`（AGPL-3.0）的「波及面只回答不落修订」
 *   口径（outOfBounds / plans / progress / chapters 四张清单）。本仓的索引形状、
 *   字段名与判定顺序都是自己定的；**没有搬它的类型或函数**。
 *
 * ── 七条边界 ──────────────────────────────────────────────
 *   ① **零写**：不碰存档、不碰 ActionDesk、不改入参对象（只读 + 新建数组）。
 *   ② **没有索引就说没有**：`index` 缺失 ⇒ `{ok:false, code:'no-index'}`，不假装空集。
 *   ③ **不猜引用**：只认 `refs` 里**显式**写着目标的记录；不做模糊匹配。
 *   ④ **区间越界按改后线算**：`to` 缺省 = 原线 ⇒ 越界面为空（不是「全部越界」）。
 *   ⑤ **可见性只报翻转**：改前改后一样的不进清单（清单是「变化」，不是「现状」）。
 *   ⑥ **章清单去重**：同一章被三条记录牵动也只出现一次。
 *   ⑦ **有条数上限**：每张清单最多 CAP 条，超出记 `truncated`（不静默）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.669.0';
  const CAP = 120;
  const stat = { calls: 0, touched: 0, outOfBounds: 0, flipped: 0, refused: 0, lastCode: '' };

  function str(v) { return typeof v === 'string' ? v : (v == null ? '' : String(v)); }
  function refuse(code) { stat.refused++; stat.lastCode = code; return { ok: false, code: code, changed: false }; }
  function cut(arr) { return arr.length > CAP ? arr.slice(0, CAP) : arr; }

  /** 记录是否引用目标：refs 里任一等于 target 或以其为前缀（显式层级）。 */
  function refsTarget(rec, target) {
    const refs = (rec && Array.isArray(rec.refs)) ? rec.refs : [];
    for (let i = 0; i < refs.length; i++) {
      const r = str(refs[i]);
      if (r === target || r.indexOf(target + '/') === 0) return true;
    }
    return false;
  }

  /**
   * change: {kind:'retune'|'relocate'|'retire', target:'/path', line:'主'|…, toLine?:'…', lineFrom?:n, lineTo?:n}
   * index : {records:[{id,line,fromOrder,toOrder,refs,chapters?}], plans:[{id,visibleOn:[line…]}], chapters:[…]}
   */
  function preview(input) {
    stat.calls++;
    const o = (input && typeof input === 'object') ? input : {};
    const change = o.change;
    const index = o.index;
    if (!change || !str(change.target)) return refuse('no-target');
    if (!index || typeof index !== 'object') return refuse('no-index');
    const target = str(change.target);
    const records = Array.isArray(index.records) ? index.records : [];
    const plans = Array.isArray(index.plans) ? index.plans : [];
    const from = Number.isFinite(Number(change.lineFrom)) ? Number(change.lineFrom) : null;
    const to = Number.isFinite(Number(change.lineTo)) ? Number(change.lineTo) : null;

    const touched = [];
    const outOfBounds = [];
    const chapters = [];
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      if (!refsTarget(rec, target)) continue;
      touched.push({ id: str(rec.id), line: str(rec.line) });
      // 越界：改后区间 [from,to] 与记录区间不相交 ⇒ 这条记录掉在线外。
      if (from !== null && to !== null) {
        const f = Number.isFinite(Number(rec.fromOrder)) ? Number(rec.fromOrder) : from;
        const t = Number.isFinite(Number(rec.toOrder)) ? Number(rec.toOrder) : to;
        if (t < from || f > to) outOfBounds.push({ id: str(rec.id), line: str(rec.line), fromOrder: f, toOrder: t });
      }
      const chs = Array.isArray(rec.chapters) ? rec.chapters : [];
      for (let k = 0; k < chs.length; k++) {
        const c = str(chs[k]);
        if (c && chapters.indexOf(c) < 0) chapters.push(c);
      }
    }

    // 可见性翻转：计划在「原线」可见、改后在「目标线」不可见（或反过来）。
    const fromLine = str(change.line || '');
    const toLine = str(change.toLine || change.line || '');
    const visibility = [];
    if (fromLine && toLine && fromLine !== toLine) {
      for (let i = 0; i < plans.length; i++) {
        const p = plans[i];
        const on = (p && Array.isArray(p.visibleOn)) ? p.visibleOn.map(str) : [];
        const before = on.indexOf(fromLine) >= 0;
        const after = on.indexOf(toLine) >= 0;
        if (before !== after) {
          stat.flipped++;
          visibility.push({ plan: str(p.id), from: fromLine, to: toLine, before: before, after: after });
        }
      }
    }

    stat.touched += touched.length;
    stat.outOfBounds += outOfBounds.length;
    return {
      ok: true, changed: false,
      target: target, kind: str(change.kind) || 'retune',
      touched: cut(touched), outOfBounds: cut(outOfBounds), visibility: cut(visibility), chapters: cut(chapters),
      counts: {
        touched: touched.length, outOfBounds: outOfBounds.length,
        visibility: visibility.length, chapters: chapters.length
      },
      truncated: (touched.length > CAP || outOfBounds.length > CAP || visibility.length > CAP || chapters.length > CAP)
    };
  }

  /** 只读：给读面看「上一次预览波及多少」。 */
  function view() {
    return { calls: stat.calls, touched: stat.touched, outOfBounds: stat.outOfBounds, flipped: stat.flipped };
  }

  WA.changeBlast = {
    VERSION: VERSION, CAP: CAP,
    preview: preview, view: view,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/change-blast.js', { kind: 'engine', ver: VERSION });
  }
})();