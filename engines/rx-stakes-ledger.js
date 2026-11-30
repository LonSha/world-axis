/**
 * WorldAxis engines/rx-stakes-ledger.js (v2.620.0) — V32-18 利害账本
 *
 * ── 它治什么 ──
 *   叙述流畅、句长适中、意象不重复——但读者一句也不想往下看：因为**没有任何东西会失去**。
 *   利害（赌注）是叙事的引擎：不写「否则就」「代价」「活不成」，读者就没有理由关心下一句。
 *   但反过来，满篇「性命攸关」「一旦失败」也是喊口号。本台双向。
 *
 * ── 边界 ──
 *   ① 默认关闭；② 不写存档；③ 不调模型；④ 只认 ok/watch/alarm；
 *   ⑤ 正文短于 minChars 不下判（样本不足 ≠ 没利害）。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const STAKES = /(?:否则|不然|代价|赔偿|赔上|输了|赢了|性命|活不成|保不住|撑不住|来不及|毁掉|一死|谁也活|赌上)/g;
  const api = WA.rxKit.makeEngine({
    name: 'rx-stakes-ledger',
    ns: 'rxStakesLedger',
    version: VERSION,
    def: { enabled: false, perKCap: 10, minChars: 200 },
    bounds: { perKCap: [1, 60], minChars: [50, 6000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      const sents = shape.sentences || [];
      if (!chars || !sents.length) return { ok: false, reason: 'no-text' };
      STAKES.lastIndex = 0;
      const hits = (String(text).match(STAKES) || []).length;
      const perK = Math.round((hits / (chars / 1000)) * 100) / 100;
      let band = 'ok';
      if (chars >= Number(cfg.minChars)) {
        if (hits === 0) band = 'watch';
        else if (perK > Number(cfg.perKCap)) band = 'watch';
      }
      return { band: band, reading: { chars: chars, hits: hits, perKChars: perK }, why: '利害表达 ' + hits + ' 处（每千字 ' + perK + '）' };
    }
  });
  WA.rxStakesLedger = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-stakes-ledger.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-stakes-ledger 已加载（' + VERSION + '）');
})();
