/**
 * WorldAxis engines/rx-clause-chain.js (2.619.0) — V31 逗号链
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   一逗到底：一句话里塞六个逗号，中间没有句号也没有分号。
 *   读者读到第四个子句时必须回头找主语 —— 这是最典型的「字都认识但读不进去」。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   每句逗号数 / 句长。平均逗号间隔（字/逗号）低于 charsPerComma 即链太长。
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
    name: 'rx-clause-chain',
    ns: 'rxClauseChain',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      charsPerComma: 9,
      alarmCharNum: 46
    },
    bounds: {
      charsPerComma: [2, 40],
      alarmCharNum: [10, 200]
    },
    analyze: function (text, shape, cfg) {
      const sent = shape.sentences || [];
      if (!sent.length) return { ok: false, reason: 'no-sentence' };
      let commas = 0, chained = 0, worst = 0;
      for (let i = 0; i < sent.length; i += 1) {
        const raw = sent[i].raw;
        const c = (raw.match(/[，,]/g) || []).length;
        commas += c;
        if (c >= 3 && raw.length >= Number(cfg.alarmCharNum)) {
          chained += 1;
          if (c > worst) worst = c;
        }
      }
      const chars = shape.chars || 1;
      const per = commas ? chars / commas : chars;
      const ratio = chained / sent.length;
      let band = 'ok';
      if (worst >= 5 || ratio >= 0.34) band = 'alarm';
      else if (per < Number(cfg.charsPerComma) || ratio >= 0.18) band = 'watch';
      return {
        band: band,
        reading: { sentences: sent.length, commas: commas, charsPerComma: Math.round(per * 10) / 10, chained: chained, worstCommas: worst },
        why: '每 ' + (Math.round(per * 10) / 10) + ' 字一个逗号，' + chained + ' 句属长逗号链（最深 ' + worst + ' 个逗号）'
      };
    }
  });

  WA.rxClauseChain = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-clause-chain.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-clause-chain 已加载（' + VERSION + '）');
})();
