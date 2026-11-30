(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const NAME = /[「『“]([^」』”]{2,10})[」』”]/g;
  const api = WA.rxKit.makeEngine({
    name: 'rx-setup-payoff',
    ns: 'rxSetupPayoff',
    version: VERSION,
    def: { enabled: false, debtCap: 6, minChars: 250 },
    bounds: { debtCap: [1, 30], minChars: [50, 6000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      if (!chars) return { ok: false, reason: 'no-text' };
      const t = String(text);
      const cnt = {};
      NAME.lastIndex = 0;
      let m;
      while ((m = NAME.exec(t)) !== null) { const k = m[1]; cnt[k] = (cnt[k] || 0) + 1; }
      const names = Object.keys(cnt);
      let debt = 0;
      const once = [];
      for (let i = 0; i < names.length; i += 1) { if (cnt[names[i]] === 1) { debt += 1; if (once.length < 4) once.push(names[i]); } }
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && debt >= Number(cfg.debtCap)) band = 'watch';
      return { band: band, reading: { chars: chars, names: names.length, onlyOnce: debt, sample: once }, why: '引号专名 ' + names.length + ' 个，只提一次 ' + debt + ' 个' };
    }
  });
  WA.rxSetupPayoff = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-setup-payoff.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-setup-payoff 已加载（' + VERSION + '）');
})();
