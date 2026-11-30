/**
 * WorldAxis engines/rx-pronoun-load.js (2.619.0) — V31 指代负荷
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   「他说……她又说……他们都看着它」—— 连续几句都以代词起首时，读者要自己
 *   回溯每个「他」是谁。指代过密不是文风问题，是**读者要多做一次内存寻址**。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   代词字数占比 + 「连续以代词起首的句数」。两者都超线才 alarm。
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
    name: 'rx-pronoun-load',
    ns: 'rxPronounLoad',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      ratioCap: 0.06,
      runCap: 3,
      alarmRun: 5
    },
    bounds: {
      ratioCap: [0, 1],
      runCap: [1, 20],
      alarmRun: [1, 30]
    },
    analyze: function (text, shape, cfg) {
      const PRON = ['他', '她', '它', '他们', '她们', '它们', '其', '该', '此', '这', '那'];
      const hit = WA.rxScan.lexiconHits(text, PRON);
      const chars = shape.chars || 1;
      const ratio = hit.total / chars;
      const sent = shape.sentences || [];
      let run = 0, worstRun = 0;
      for (let i = 0; i < sent.length; i += 1) {
        let s = sent[i].raw;
        let k = 0;
        while (k < s.length && /\s/.test(s[k])) k += 1;
        const head = PRON.some(function (p) { return s.slice(k, k + p.length) === p; });
        if (head) { run += 1; if (run > worstRun) worstRun = run; } else { run = 0; }
      }
      let band = 'ok';
      if (worstRun >= Number(cfg.alarmRun) || (ratio > Number(cfg.ratioCap) && worstRun >= Number(cfg.runCap))) band = 'alarm';
      else if (worstRun >= Number(cfg.runCap) || ratio > Number(cfg.ratioCap)) band = 'watch';
      return {
        band: band,
        reading: { pronounHits: hit.total, ratio: Math.round(ratio * 1000) / 1000, runLongest: worstRun, per: hit.per },
        why: '代词 ' + hit.total + ' 次（占 ' + Math.round(ratio * 100) + '%），最长连续 ' + worstRun + ' 句以代词起首'
      };
    }
  });

  WA.rxPronounLoad = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-pronoun-load.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-pronoun-load 已加载（' + VERSION + '）');
})();
