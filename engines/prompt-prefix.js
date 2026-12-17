/**
 * WorldAxis engines/prompt-prefix.js (v2.668.0) — V44-A8 前缀经济（稳定块在前，变动尾部在后）
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   本仓每轮往上下文里注入很多东西（`inject-*` 一族管得住预算，但**管不住顺序**）。
 *   模型的缓存是按**前缀**命中的：只要稳定块后面插进一句每轮都变的字，后面的全都不命中。
 *   现场没有任何读数回答「这一轮发出去的东西里，有多少是上一轮逐字相同的」。
 *
 * ── 机制（一句说完）────────────────────────────────
 *   `measure(blocks, prev)` 把这一轮要发的东西按块量一遍：
 *     每块给 `stable`（与上一轮逐字相同）/ `volatile`（变了）/ `new`（上一轮没有）；
 *     `prefixChars` 是**最长稳定前缀**的字符数（一旦遇到第一块变了的，后面全不算）；
 *     返回 `ratio = prefixChars / totalChars` —— 这个数才是「缓存能命中多少」的诚实读数。
 *   `advice(report)` 只说**可执行**的三句：哪些块该后移、哪些该拆、别把变动块放前面。
 *
 * ── 来源登记（只取机制，不取代码）────────────────────────────
 *   ① CicaTavern `web/app.js` + `server/context.mjs`（AGPL-3.0）的「固定前缀（卡/常驻世界书/预设）
 *      开局写定、之后只追加」与「改动常驻条目会让缓存失效，所以要显式告知」的口径；
 *   ② 其 `RESERVE` 那条反直觉细节（压缩本身要再发一次全历史，所以阈值要留余量）——本模块
 *      只把它记进 advice，不改任何预算。
 *   实现、字段名、`stable/volatile/new` 三态、ratio 口径都是本仓自写。
 *
 * ── 七条边界 ──────────────────────────────────────────────
 *   ① **纯函数**：不读时钟、不打网络、不碰存档；同样的 blocks + prev 永远同样的结果。
 *   ② **最长前缀，不是「稳定块之和」**：中间断一次，后面一律不计入——这是缓存的真相。
 *   ③ **「变了」与「新来的」分开**：`volatile` 是改过，`new` 是上一轮没有；两者的处置不同。
 *   ④ **没有上一轮就说没有**：`prev` 缺失 ⇒ 全部记 `new`，ratio 为 0（不假装 100%）。
 *   ⑤ **不替人排序**：`measure` 只量，不改顺序；调序是调用方的事（advice 只给建议）。
 *   ⑥ **字符数不换算 token**：本仓不引外部 tokenizer，只报字符（换算由宿主那一层做）。
 *   ⑦ **不落盘**：报告是返回值，不写任何全局。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.668.0';
  const stat = { measures: 0, blocks: 0, refused: 0 };

  function str(v) { return typeof v === 'string' ? v : (v == null ? '' : String(v)); }
  /** 逐字相同才算稳定（不做归一化 —— 归一化会让「看着一样其实不一样」蒙混过关）。 */
  function same(a, b) { return str(a) === str(b); }

  /**
   * blocks: [{id, text, note?}]   顺序即发送顺序（越靠前越值钱）
   * prev   : 上一轮同形状的 blocks（缺省 = 没有上一轮）
   */
  function measure(blocks, prev) {
    stat.measures++;
    const cur = Array.isArray(blocks) ? blocks : [];
    const old = Array.isArray(prev) ? prev : null;
    const byId = {};
    if (old) for (let i = 0; i < old.length; i++) { const id = str(old[i] && old[i].id); if (id) byId[id] = old[i]; }
    const rows = [];
    let totalChars = 0;
    for (let i = 0; i < cur.length; i++) {
      const b = cur[i] || {};
      const id = str(b.id) || ('#' + i);
      const text = str(b.text);
      const before = old ? byId[id] : undefined;
      let state;
      if (!old) state = 'new';
      else if (!before) state = 'new';
      else state = same(before.text, text) ? 'stable' : 'volatile';
      const chars = text.length;
      totalChars += chars;
      stat.blocks++;
      rows.push({ id: id, state: state, chars: chars, inPrefix: false });
    }
    // 最长稳定前缀：从头数，遇到第一块不是 stable 的，后面一律不计入 —— 这是缓存的真相。
    let acc = 0;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].state === 'stable') { rows[i].inPrefix = true; acc += rows[i].chars; }
      else break;
    }
    const prefixChars = acc;
    const volatile = rows.filter(function (r) { return r.state === 'volatile'; }).length;
    const fresh = rows.filter(function (r) { return r.state === 'new'; }).length;
    return {
      ok: true,
      blocks: rows.length,
      stable: rows.length - volatile - fresh,
      volatile: volatile,
      fresh: fresh,
      totalChars: totalChars,
      prefixChars: prefixChars,
      ratio: totalChars > 0 ? Math.round((prefixChars / totalChars) * 1000) / 1000 : 0,
      // 第一块就不稳定时，缓存整体归零 —— 这是最该被看见的一种情形。
      brokenAtFirst: rows.length > 0 && rows[0].state !== 'stable',
      rows: rows
    };
  }
  /** 三句可执行的话（没有一条是「注意性能」这种废话）。 */
  function advice(report) {
    const r = report || {};
    const out = [];
    if (!r.blocks) return out;
    if (r.brokenAtFirst) out.push('第一块就是变动的 —— 把稳定的（人物卡/常驻设定/预设）挪到最前面，这一轮缓存才有得命中。');
    if (r.volatile > 0) {
      const names = (r.rows || []).filter(function (x) { return x.state === 'volatile'; }).map(function (x) { return x.id; }).slice(0, 3);
      out.push('有 ' + r.volatile + ' 块每轮都在变（' + names.join('、') + '）：能拆成「稳定部分 + 变动部分」就拆，拆不了就整块后移。');
    }
    if (r.fresh > 0) out.push('有 ' + r.fresh + ' 块是这一轮才出现的：新出现的块放在稳定前缀之后，不要插在中间。');
    if (r.ratio > 0 && r.ratio < 0.5) out.push('稳定前缀只占 ' + Math.round(r.ratio * 100) + '%：命中的是这一小段，剩下每一轮都要重新计费。');
    return out;
  }

  function view(report) {
    const r = report || {};
    return {
      blocks: r.blocks || 0, stable: r.stable || 0, volatile: r.volatile || 0, fresh: r.fresh || 0,
      ratio: typeof r.ratio === 'number' ? r.ratio : 0, prefixChars: r.prefixChars || 0, totalChars: r.totalChars || 0
    };
  }

  WA.promptPrefix = {
    VERSION: VERSION,
    measure: measure, advice: advice, view: view,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/prompt-prefix.js', { kind: 'engine', ver: VERSION });
  }
})();