(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const hist = [];
  const api = WA.rxKit.makeEngine({
    name: 'rx-prose-voice',
    ns: 'rxProseVoice',
    version: VERSION,
    def: { enabled: false, jumpCap: 0.4, minChars: 150 },
    bounds: { jumpCap: [0.1, 2], minChars: [30, 6000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      const sents = shape.sentences || [];
      if (!chars || !sents.length) return { ok: false, reason: 'no-text' };
      const mean = Math.round((chars / sents.length) * 10) / 10;
      hist.push(mean);
      while (hist.length > 8) hist.shift();
      let jump = 0;
      if (hist.length >= 2) { const a = hist[hist.length - 2], b = hist[hist.length - 1]; jump = Math.round((Math.abs(b - a) / Math.max(1, Math.max(a, b))) * 100) / 100; }
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && hist.length >= 2 && jump > Number(cfg.jumpCap)) band = 'watch';
      return { band: band, reading: { chars: chars, sentences: sents.length, meanChars: mean, jump: jump, samples: hist.length }, why: '句均长 ' + mean + '，较上回合波动 ' + jump };
    }
  });
  WA.rxProseVoice = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-prose-voice.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-prose-voice 已加载（' + VERSION + '）');
})();
