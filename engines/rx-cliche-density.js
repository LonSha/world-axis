/**
 * WorldAxis engines/rx-cliche-density.js (2.619.0) — V31 套话密度
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   「空气仿佛凝固」「时间仿佛静止」「心中五味杂陈」——这些句子本身没错，
 *   错在它们**不需要写**：读者一眼跳过去，字数却还是花掉了。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   显式套话词表命中数。词表是本仓可读的常量（不是隐藏模型），改词表即改判定，可复算。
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
    name: 'rx-cliche-density',
    ns: 'rxClicheDensity',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      perKChars: 1.2,
      alarmPerKChars: 2.4
    },
    bounds: {
      perKChars: [0, 20],
      alarmPerKChars: [0, 40]
    },
    analyze: function (text, shape, cfg) {
      const CLICHE = ['空气仿佛凝固', '时间仿佛静止', '五味杂陈', '心中一凛', '不由自主', '不知不觉', '若有所思', '意味深长', '微微一笑', '深吸一口气', '屏住呼吸', '如释重负', '心头一紧', '眼神复杂', '难以言喻', '不言而喻'];
      const hit = WA.rxScan.lexiconHits(text, CLICHE);
      const kchars = (shape.chars || 1) / 1000;
      const per = hit.total / kchars;
      const band = per >= Number(cfg.alarmPerKChars) ? 'alarm' : (per > Number(cfg.perKChars) ? 'watch' : 'ok');
      return {
        band: band,
        reading: { hits: hit.total, perKChars: Math.round(per * 100) / 100, per: hit.per },
        why: '套话 ' + hit.total + ' 处（每千字 ' + (Math.round(per * 100) / 100) + ' 处）'
      };
    }
  });

  WA.rxClicheDensity = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-cliche-density.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-cliche-density 已加载（' + VERSION + '）');
})();
