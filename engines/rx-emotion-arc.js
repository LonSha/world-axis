(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const POS = /(?:笑|喜|暖|柔|安心|松了口气|高兴|快活|甜|安慰|踏实)/g;
  const NEG = /(?:怒|恨|痛|恐|怕|冷|沉|悲|苦|颤|咬牙|心惊|发紧|发凉)/g;
  const api = WA.rxKit.makeEngine({
    name: 'rx-emotion-arc',
    ns: 'rxEmotionArc',
    version: VERSION,
    def: { enabled: false, flipCap: 8, minChars: 200 },
    bounds: { flipCap: [3, 40], minChars: [50, 6000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      const sents = shape.sentences || [];
      if (!chars || !sents.length) return { ok: false, reason: 'no-text' };
      let pos = 0, neg = 0, flips = 0, prev = 0;
      for (let i = 0; i < sents.length; i += 1) {
        const raw = String(sents[i].raw || '');
        POS.lastIndex = 0; NEG.lastIndex = 0;
        const p = (raw.match(POS) || []).length, g = (raw.match(NEG) || []).length;
        pos += p; neg += g;
        const cur = p > g ? 1 : (g > p ? -1 : 0);
        if (cur !== 0) { if (prev !== 0 && cur !== prev) flips += 1; prev = cur; }
      }
      let band = 'ok';
      if (chars >= Number(cfg.minChars)) {
        if (flips === 0 && (pos === 0 || neg === 0)) band = 'watch';
        else if (flips >= Number(cfg.flipCap)) band = 'watch';
      }
      return { band: band, reading: { chars: chars, pos: pos, neg: neg, flips: flips }, why: '情绪反转 ' + flips + ' 次（正 ' + pos + ' / 负 ' + neg + '）' };
    }
  });
  WA.rxEmotionArc = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-emotion-arc.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-emotion-arc 已加载（' + VERSION + '）');
})();
