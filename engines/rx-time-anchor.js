/**
 * WorldAxis engines/rx-time-anchor.js (2.619.0) — V31 时间锚点
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   「他愣了一下，然后做了那件事，接着又想起另一件事」——没有一处说清这是
 *   现在、刚才还是三年前。读者会一路猜时间，猜到放弃。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   时间词命中数 / 段落数。低于 floor 且正文够长 ⇒ watch（**不判对错，只报没锚**）。
 *
 * ── 边界 ─────────────────────────────────────────────────────────
 *   ① 默认关闭（enabled:false）：关着时 analyze 立刻返回 disabled，不做任何计算。
 *   ② **不写存档**：本批量的是正文形态（派生读数），重算即得；落盘只会多出
 *      一个会漂移的容器。最近一次结果与八条环形只留在内存，重启即清零。
 *   ③ 读不到就进拒绝码（no-text / no-shape / no-sentence / …），**不报 ok**。
 *   ④ 不改正文、不掷骰、不读时钟、零模型调用。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.619.0';

  const api = WA.rxKit.makeEngine({
    name: 'rx-time-anchor',
    ns: 'rxTimeAnchor',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      minChars: 150,
      perParaFloor: 0.6
    },
    bounds: {
      minChars: [20, 4000],
      perParaFloor: [0, 8]
    },
    analyze: function (text, shape, cfg) {
      const TIME = ['刚才', '此刻', '现在', '如今', '当年', '三年前', '昨夜', '今早', '黄昏', '天亮', '之后', '之前', '过了一会儿', '片刻', '紧接着', '直到', '随后', '同时'];
      const hit = WA.rxScan.lexiconHits(text, TIME);
      const paras = (shape.paragraphs || []).length || 1;
      const per = hit.total / paras;
      const chars = shape.chars || 0;
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && per < Number(cfg.perParaFloor)) band = 'watch';
      return {
        band: band,
        reading: { hits: hit.total, paragraphs: paras, perParagraph: Math.round(per * 100) / 100, chars: chars, per: hit.per },
        why: '时间词 ' + hit.total + ' 次，平均每段 ' + (Math.round(per * 100) / 100) + ' 个'
      };
    }
  });

  WA.rxTimeAnchor = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-time-anchor.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-time-anchor 已加载（' + VERSION + '）');
})();
