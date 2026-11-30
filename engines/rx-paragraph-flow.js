(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const FLOW = /^(?:他|她|它|这|那|然后|于是|但|可|又|接着|同时|此时|随后|谁知|不料|等到|过了|片刻)/;
  const api = WA.rxKit.makeEngine({
    name: 'rx-paragraph-flow',
    ns: 'rxParagraphFlow',
    version: VERSION,
    def: { enabled: false, noFlowCap: 0.6, minChars: 200 },
    bounds: { noFlowCap: [0, 1], minChars: [50, 6000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      if (!chars) return { ok: false, reason: 'no-text' };
      const paras = String(text).split(/\n+/).map(function (x) { return x.trim(); }).filter(function (x) { return x; });
      if (paras.length < 3) return { band: 'ok', reading: { chars: chars, paragraphs: paras.length, noFlow: 0, ratio: 0 }, why: '段数不足 3，不下判' };
      let noFlow = 0;
      for (let i = 1; i < paras.length; i += 1) { if (!FLOW.test(paras[i].slice(0, 4))) noFlow += 1; }
      const ratio = Math.round((noFlow / (paras.length - 1)) * 100) / 100;
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && ratio > Number(cfg.noFlowCap)) band = 'watch';
      return { band: band, reading: { chars: chars, paragraphs: paras.length, noFlow: noFlow, ratio: ratio }, why: '段首无承接 ' + noFlow + ' 段 / 共 ' + (paras.length - 1) + ' 个段首（' + ratio + '）' };
    }
  });
  WA.rxParagraphFlow = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-paragraph-flow.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-paragraph-flow 已加载（' + VERSION + '）');
})();
