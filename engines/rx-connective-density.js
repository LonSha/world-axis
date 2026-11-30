/**
 * WorldAxis engines/rx-connective-density.js (2.619.0) — V31 连接词密度
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   「然而」「因此」「与此同时」「值得注意的是」——这些词在说明文里是路标，
 *   在小说里是**作者在替读者总结**。密度一高，正文就读起来像报告。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   连接词命中数 / 句数。每句都挂一个连接词即说明文腔。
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
    name: 'rx-connective-density',
    ns: 'rxConnectiveDensity',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      perSentCap: 0.5,
      alarmPerSent: 0.9
    },
    bounds: {
      perSentCap: [0, 5],
      alarmPerSent: [0, 5]
    },
    analyze: function (text, shape, cfg) {
      const CONN = ['然而', '因此', '所以', '与此同时', '与此同时', '不过', '尽管', '虽然', '并且', '而且', '于是', '总的来说', '换句话说', '值得注意的是', '更重要的是', '首先', '其次', '最后'];
      const hit = WA.rxScan.lexiconHits(text, CONN);
      const sent = (shape.sentences || []).length || 1;
      const per = hit.total / sent;
      const band = per >= Number(cfg.alarmPerSent) ? 'alarm' : (per > Number(cfg.perSentCap) ? 'watch' : 'ok');
      return {
        band: band,
        reading: { hits: hit.total, sentences: sent, perSentence: Math.round(per * 100) / 100, per: hit.per },
        why: '连接词 ' + hit.total + ' 次，平均每句 ' + (Math.round(per * 100) / 100) + ' 个'
      };
    }
  });

  WA.rxConnectiveDensity = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-connective-density.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-connective-density 已加载（' + VERSION + '）');
})();
