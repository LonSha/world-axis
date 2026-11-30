/**
 * WorldAxis engines/rx-question-load.js (2.619.0) — V31 问句密度
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   一段里连着五个问句，读者会感到被审问；一个问句都没有，读者不知道
 *   「接下来要解决什么」。两头都不舒服，本台只报密度，不替你决定哪个好。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   问号数 + 「吗/呢/么」结尾句数，除以句数。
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
    name: 'rx-question-load',
    ns: 'rxQuestionLoad',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      watchAt: 0.35,
      alarmAt: 0.6
    },
    bounds: {
      watchAt: [0, 1],
      alarmAt: [0, 1]
    },
    analyze: function (text, shape, cfg) {
      const sent = shape.sentences || [];
      if (!sent.length) return { ok: false, reason: 'no-sentence' };
      let q = 0;
      for (let i = 0; i < sent.length; i += 1) {
        const raw = sent[i].raw;
        if (/[？?]/.test(raw) || /[吗呢么][。！!…]?$/.test(raw)) q += 1;
      }
      const ratio = q / sent.length;
      const band = ratio >= Number(cfg.alarmAt) ? 'alarm' : (ratio >= Number(cfg.watchAt) ? 'watch' : 'ok');
      return {
        band: band,
        reading: { sentences: sent.length, questions: q, ratio: Math.round(ratio * 1000) / 1000 },
        why: sent.length + ' 句里 ' + q + ' 个问句（' + Math.round(ratio * 100) + '%）'
      };
    }
  });

  WA.rxQuestionLoad = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-question-load.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-question-load 已加载（' + VERSION + '）');
})();
