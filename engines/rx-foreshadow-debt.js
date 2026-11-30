(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const OPEN = /(?:后来才知道|那时他还不知道|那时她不知道|多年以后|他不知道的是|殊不知|却不知|哪知|岂料)/g;
  const PAY = /(?:果然|原来|这才|竟然|应验|当真)/g;
  const api = WA.rxKit.makeEngine({
    name: 'rx-foreshadow-debt',
    ns: 'rxForeshadowDebt',
    version: VERSION,
    def: { enabled: false, debtCap: 2, minChars: 150 },
    bounds: { debtCap: [1, 20], minChars: [30, 6000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      if (!chars) return { ok: false, reason: 'no-text' };
      const t = String(text);
      OPEN.lastIndex = 0; PAY.lastIndex = 0;
      const opens = (t.match(OPEN) || []).length;
      const pays = (t.match(PAY) || []).length;
      const debt = Math.max(0, opens - pays);
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && debt >= Number(cfg.debtCap)) band = 'watch';
      return { band: band, reading: { chars: chars, opens: opens, pays: pays, debt: debt }, why: '伏笔 ' + opens + ' 处，回收 ' + pays + ' 处，欠 ' + debt + ' 处' };
    }
  });
  WA.rxForeshadowDebt = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-foreshadow-debt.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-foreshadow-debt 已加载（' + VERSION + '）');
})();
