/**
 * WorldAxis engines/rx-adverb-load.js (2.619.0) — V31 副词堆叠
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   「突然猛地一下就非常直接地」——副词叠着用，是力气不足时的补丁。
 *   读者感觉到的不是更强烈，而是**更不确定**：不知道到底多强。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   程度/方式副词命中数 / 句数。同一句里出现两个以上尤其显眼，故另记 maxPerSentence。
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
    name: 'rx-adverb-load',
    ns: 'rxAdverbLoad',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      perSentCap: 0.6,
      alarmPerSent: 1,
      maxPerSentence: 3
    },
    bounds: {
      perSentCap: [0, 5],
      alarmPerSent: [0, 5],
      maxPerSentence: [1, 12]
    },
    analyze: function (text, shape, cfg) {
      const ADV = ['很', '非常', '极其', '十分', '格外', '特别', '异常', '突然', '猛地', '骤然', '顿时', '立刻', '马上', '缓缓', '慢慢', '微微', '轻轻', '狠狠', '死死', '几乎', '简直', '真的', '确实', '干脆'];
      const hit = WA.rxScan.lexiconHits(text, ADV);
      const sent = shape.sentences || [];
      let maxPer = 0;
      for (let i = 0; i < sent.length; i += 1) {
        const h = WA.rxScan.lexiconHits(sent[i].raw, ADV).total;
        if (h > maxPer) maxPer = h;
      }
      const n = sent.length || 1;
      const per = hit.total / n;
      let band = 'ok';
      if (per >= Number(cfg.alarmPerSent) || maxPer > Number(cfg.maxPerSentence)) band = 'alarm';
      else if (per > Number(cfg.perSentCap)) band = 'watch';
      return {
        band: band,
        reading: { hits: hit.total, sentences: n, perSentence: Math.round(per * 100) / 100, maxPerSentence: maxPer, per: hit.per },
        why: '副词 ' + hit.total + ' 次，单句最多 ' + maxPer + ' 个'
      };
    }
  });

  WA.rxAdverbLoad = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-adverb-load.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-adverb-load 已加载（' + VERSION + '）');
})();
