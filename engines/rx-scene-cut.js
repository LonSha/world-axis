(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const PLACE = /^(?:门|屋|院|街|城|山|河|厅|堂|房|窗|楼上|楼下|城外|天色|日|月|夜|晨|早|晚|风|雨|雪)/;
  const TRANS = /(?:然后|接着|于是|与此同时|随后|片刻|过了|不久|这时|此时|谁知|不料|原来|另一边|回到|转瞬|须臾|等到)/;
  const api = WA.rxKit.makeEngine({
    name: 'rx-scene-cut',
    ns: 'rxSceneCut',
    version: VERSION,
    def: { enabled: false, ratioCap: 0.4, hardMin: 2, minChars: 200 },
    bounds: { ratioCap: [0, 1], hardMin: [1, 10], minChars: [50, 6000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      if (!chars) return { ok: false, reason: 'no-text' };
      const paras = String(text).split(/\n+/).map(function (x) { return x.trim(); }).filter(function (x) { return x; });
      if (paras.length < 3) return { band: 'ok', reading: { chars: chars, paragraphs: paras.length, hardCut: 0, ratio: 0 }, why: '段数不足 3，不下判' };
      let hardCut = 0;
      for (let i = 1; i < paras.length; i += 1) {
        const head = paras[i].slice(0, 6);
        if (PLACE.test(head) && !TRANS.test(head)) hardCut += 1;
      }
      const ratio = Math.round((hardCut / paras.length) * 100) / 100;
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && hardCut >= Number(cfg.hardMin) && ratio > Number(cfg.ratioCap)) band = 'watch';
      const s = { chars: chars, paragraphs: paras.length, hardCut: hardCut, ratio: ratio };
      return { band: band, reading: s, why: '硬切 ' + hardCut + ' 段 / 共 ' + paras.length + ' 段（' + ratio + '）' };
    }
  });
  WA.rxSceneCut = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-scene-cut.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-scene-cut 已加载（' + VERSION + '）');
})();
