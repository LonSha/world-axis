(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const PROMISE = /(?:我会|我会去|等我|三日之内|今日之内|明日|务必|一定|说话算话|答应你)/g;
  const KEEP = /(?:说到做到|果然|已经|兑现|做到了|办妥|如约)/g;
  const api = WA.rxKit.makeEngine({
    name: 'rx-promise-ledger',
    ns: 'rxPromiseLedger',
    version: VERSION,
    def: { enabled: false, debtCap: 2, minChars: 150 },
    bounds: { debtCap: [1, 20], minChars: [30, 6000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      if (!chars) return { ok: false, reason: 'no-text' };
      const t = String(text);
      PROMISE.lastIndex = 0; KEEP.lastIndex = 0;
      const prom = (t.match(PROMISE) || []).length;
      const keep = (t.match(KEEP) || []).length;
      const debt = Math.max(0, prom - keep);
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && debt >= Number(cfg.debtCap)) band = 'watch';
      return { band: band, reading: { chars: chars, promises: prom, kept: keep, debt: debt }, why: '承诺 ' + prom + ' 处，兑现 ' + keep + ' 处，欠 ' + debt + ' 处' };
    }
  });
  WA.rxPromiseLedger = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-promise-ledger.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-promise-ledger 已加载（' + VERSION + '）');
})();
