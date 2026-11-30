/**
 * WorldAxis engines/rx-hook-load.js (v2.620.0) — V32-07 钩子负载（跨回合）
 *
 * ── 它治什么 ──
 *   每回合收尾都留钩是好事，但连续几回合用**同一种钩**（全是问句 / 全是省略号）
 *   就成了套路：读者能预判下一句怎么停。本台记钩子类型序列，看是否只剩一种。
 *
 * ── 边界 ──
 *   ① 默认关闭，关着零计算；② 不写存档；③ 不调模型；④ 三档只认 ok/watch/alarm。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const hist = [];
  const api = WA.rxKit.makeEngine({
    name: 'rx-hook-load',
    ns: 'rxHookLoad',
    version: VERSION,
    def: { enabled: false, sameRunCap: 3, minChars: 120 },
    bounds: { sameRunCap: [2, 8], minChars: [40, 4000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      const sents = shape.sentences || [];
      if (!chars || !sents.length) return { ok: false, reason: 'no-text' };
      const tail = String(sents[sents.length - 1].raw || '');
      let type = 'none';
      if (/[？?]/.test(tail)) type = 'question';
      else if (/(?:…|\.\.\.)/.test(tail)) type = 'ellipsis';
      else if (/(?:那件事|那人|却不知|不知道的是|此人)/.test(tail)) type = 'dangling';
      hist.push(type);
      while (hist.length > 8) hist.shift();
      let sameRun = 1;
      for (let i = hist.length - 1; i > 0; i -= 1) { if (hist[i] === hist[i - 1] && hist[i] !== 'none') sameRun += 1; else break; }
      let band = 'ok';
      if (chars >= Number(cfg.minChars)) {
        if (sameRun >= Number(cfg.sameRunCap)) band = 'watch';
        else if (type === 'none') band = 'watch';
      }
      return { band: band, reading: { chars: chars, type: type, sameRun: sameRun, samples: hist.length }, why: '钩型 ' + type + '，同型连 ' + sameRun + ' 回合' };
    }
  });
  WA.rxHookLoad = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-hook-load.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-hook-load 已加载（' + VERSION + '）');
})();
