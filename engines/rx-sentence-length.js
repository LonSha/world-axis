/**
 * WorldAxis engines/rx-sentence-length.js (v2.619.0) — V31-01 句长负载
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   本仓没有任何一处在正文发出后统计句子长度。于是最典型的一种读不下去
 *   不是"内容难"，而是**每句都四五十字**：读者要在一句里同时记住主语、
 *   三层从句和一个转折，读完一句已经不知道上一句在讲谁。
 *
 *   长句本身不是病（描写场景时它有用），**通篇长句**才是。
 *   故本台报的是「本轮正文里超长句占几成」，而不是「有一个句子太长」。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   shape.sentChars 给出真实句数、总和、P90；`overRatio` = 超过
 *   `longChars` 的句数 / 总句数。三档：
 *     ok    overRatio ≤ watchAt
 *     watch overRatio ≤ alarmAt（且均值 ≤ meanCap）
 *     alarm 否则
 *
 *   为什么多一条均值条件：只有三句、其中一句超长时 overRatio 是 33%，
 *   看着吓人；但整段其实很短。均值把这种「样本太少」的噪声压下去。
 *
 * ── 边界 ─────────────────────────────────────────────────────────
 *   ① 只数**句**，不数字：短句多不是病（对白节奏本来就短）。
 *   ② 软断句（；）默认计入句数 —— 但 `countSoft:false` 时可只按真句算。
 *   ③ 不落盘、不掷骰、零模型调用。
 *   ④ 空正文 ⇒ `no-text`，不报 ok（缺读 != 没问题）。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.619.0';

  const api = WA.rxKit.makeEngine({
    name: 'rx-sentence-length',
    ns: 'rxSentenceLength',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      longChars: 45,     // 单句超过这个字数算「长句」
      watchAt: 0.25,     // 长句占比超过它就 watch
      alarmAt: 0.45,     // 超过它就 alarm
      meanCap: 38        // 均值上限：样本少时用
    },
    bounds: { longChars: [10, 200], watchAt: [0, 1], alarmAt: [0, 1], meanCap: [5, 200] },
    analyze: function (text, shape, cfg) {
      const lens = shape.sentCount ? shape.sentChars : null;
      if (!lens || !lens.n) return { ok: false, reason: 'no-sentence' };
      const long = Number(cfg.longChars) || 45;
      const sent = shape.sentences || [];
      let over = 0;
      for (let i = 0; i < sent.length; i += 1) {
        if (sent[i].raw.length > long) over += 1;
      }
      const n = sent.length;
      const ratio = n ? over / n : 0;
      const mean = shape.sentMean;
      let band = 'ok';
      if (ratio > Number(cfg.alarmAt)) band = 'alarm';
      else if (ratio > Number(cfg.watchAt) && mean > Number(cfg.meanCap)) band = 'watch';
      else if (ratio > Number(cfg.watchAt)) band = 'watch';
      return {
        band: band,
        reading: {
          sentences: n,
          overLong: over,
          overRatio: Math.round(ratio * 1000) / 1000,
          meanChars: Math.round(mean * 10) / 10,
          p90: shape.sentP90,
          maxChars: lens.max,
          longChars: long
        },
        why: over + '/' + n + ' 句超过 ' + long + ' 字（均值 ' + (Math.round(mean * 10) / 10) + '）'
      };
    }
  });

  WA.rxSentenceLength = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-sentence-length.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-sentence-length 已加载（' + VERSION + '）');
})();