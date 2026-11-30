(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const CUT2 = /(?:第二天|次日|翌日|三天后|几日后|与此同时|另一边|转眼|入夜|天亮|当晚|午后|黄昏)/g;
  const api = WA.rxKit.makeEngine({
    name: 'rx-beat-density',
    ns: 'rxBeatDensity',
    version: VERSION,
    def: { enabled: false, lowPerK: 0.5, highPerK: 6, minChars: 800 },
    bounds: { lowPerK: [0, 5], highPerK: [1, 30], minChars: [200, 8000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      if (!chars) return { ok: false, reason: 'no-text' };
      CUT2.lastIndex = 0;
      const beats = (String(text).match(CUT2) || []).length + 1;
      const perK = Math.round((beats / (chars / 1000)) * 100) / 100;
      let band = 'ok';
      if (chars >= Number(cfg.minChars)) {
        if (perK > Number(cfg.highPerK)) band = 'watch';
        else if (perK < Number(cfg.lowPerK)) band = 'watch';
      }
      return { band: band, reading: { chars: chars, beats: beats, perKChars: perK }, why: '每千字 ' + perK + ' 拍（共 ' + beats + ' 拍）' };
    }
  });
  WA.rxBeatDensity = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-beat-density.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-beat-density 已加载（' + VERSION + '）');
})();
