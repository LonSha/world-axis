(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const TR = /(?:然后|接着|于是|与此同时|随后|片刻|过了|不久|这时|此时|谁知|不料|原来|另一边|回到|转瞬|须臾|等到|等|当|自|从)/;
  const CUT3 = /(?:第二天|次日|翌日|三天后|几日后|半个时辰后|与此同时|另一边|转眼|入夜|天亮|当晚|午后|黄昏)/;
  const api = WA.rxKit.makeEngine({
    name: 'rx-transition-quality',
    ns: 'rxTransitionQuality',
    version: VERSION,
    def: { enabled: false, coverCap: 0.3, minChars: 200 },
    bounds: { coverCap: [0, 1], minChars: [50, 6000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      if (!chars) return { ok: false, reason: 'no-text' };
      const paras = String(text).split(/\n+/).map(function (x) { return x.trim(); }).filter(function (x) { return x; });
      if (paras.length < 4) return { band: 'ok', reading: { chars: chars, paragraphs: paras.length, covered: 0, cover: 1 }, why: '段数不足 4，不下判' };
      let cuts = 0, covered = 0;
      for (let i = 1; i < paras.length; i += 1) {
        if (CUT3.test(paras[i].slice(0, 10))) { cuts += 1; if (TR.test(paras[i].slice(0, 12))) covered += 1; }
      }
      const cover = cuts ? Math.round((covered / cuts) * 100) / 100 : 1;
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && cuts > 0 && cover < Number(cfg.coverCap)) band = 'watch';
      else if (chars >= Number(cfg.minChars) && cuts >= 3 && cover === 0) band = 'alarm';
      return { band: band, reading: { chars: chars, paragraphs: paras.length, cuts: cuts, covered: covered, cover: cover }, why: '切点 ' + cuts + ' 个，有过渡 ' + covered + ' 个（' + cover + '）' };
    }
  });
  WA.rxTransitionQuality = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-transition-quality.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-transition-quality 已加载（' + VERSION + '）');
})();
