/**
 * WorldAxis engines/rx-paragraph-mass.js (2.619.0) — V31 段落负担
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   手机屏幕上，一段超过 200 字就要滑两次。读者不会告诉你「这一段太长」，
 *   他只会在这里停下来、去翻聊天记录、然后不回来了。
 *   而本仓此前没有任何一处知道「这一段有多厚」。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   paraMean 与 paraP90 同时超线才算厚：只看均值会被一个短段拉低，只看最大值会被一处引文惊吓。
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
    name: 'rx-paragraph-mass',
    ns: 'rxParagraphMass',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      meanCap: 160,
      p90Cap: 260,
      alarmAt: 340
    },
    bounds: {
      meanCap: [20, 800],
      p90Cap: [20, 900],
      alarmAt: [20, 1200]
    },
    analyze: function (text, shape, cfg) {
      const lens = shape.paraLens || [];
      if (!lens.length) return { ok: false, reason: 'no-paragraph' };
      const sorted = lens.slice().sort(function (a, b) { return a - b; });
      const p90 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.9) - 1)];
      const mean = shape.paraMean;
      const max = sorted[sorted.length - 1];
      let band = 'ok';
      if (max >= Number(cfg.alarmAt)) band = 'alarm';
      else if (mean > Number(cfg.meanCap) && p90 > Number(cfg.p90Cap)) band = 'watch';
      return {
        band: band,
        reading: { paragraphs: lens.length, meanChars: Math.round(mean), p90: p90, maxChars: max, sep: shape.paraSep },
        why: lens.length + ' 段，均值 ' + Math.round(mean) + ' 字、最长 ' + max + ' 字'
      };
    }
  });

  WA.rxParagraphMass = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-paragraph-mass.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-paragraph-mass 已加载（' + VERSION + '）');
})();
