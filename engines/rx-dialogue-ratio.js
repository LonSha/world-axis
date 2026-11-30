/**
 * WorldAxis engines/rx-dialogue-ratio.js (2.619.0) — V31 对白配比
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   通篇叙述没有一句人话，读感会像设定集；通篇对白没有一处动作，读感会像剧本。
 *   两头都不是错，**一直待在一头**才是。本台报的是本轮落在哪一头。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   dialogueChars / chars 得占比；低于 lowAt 记「叙述压过场面」，高于 highAt 记「场面压过叙述」。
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
    name: 'rx-dialogue-ratio',
    ns: 'rxDialogueRatio',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      lowAt: 0.08,
      highAt: 0.72
    },
    bounds: {
      lowAt: [0, 1],
      highAt: [0, 1]
    },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      if (!chars) return { ok: false, reason: 'no-chars' };
      const d = shape.dialogueChars || 0;
      const ratio = d / chars;
      const low = Number(cfg.lowAt);
      const high = Number(cfg.highAt);
      let band = 'ok';
      let why = '';
      if (ratio < low) { band = 'watch'; why = '对白仅占 ' + Math.round(ratio * 100) + '%，整段没有一句人话'; }
      else if (ratio > high) { band = 'watch'; why = '对白占 ' + Math.round(ratio * 100) + '%，整段没有一处动作与场景'; }
      else why = '对白占 ' + Math.round(ratio * 100) + '%';
      return {
        band: band,
        reading: { chars: chars, dialogueChars: d, ratio: Math.round(ratio * 1000) / 1000, spans: (shape.dialogueSpans || []).length },
        why: why
      };
    }
  });

  WA.rxDialogueRatio = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-dialogue-ratio.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-dialogue-ratio 已加载（' + VERSION + '）');
})();
