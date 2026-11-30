/**
 * WorldAxis engines/rx-quote-balance.js (2.619.0) — V31 引号配对
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   一条消息里有一个开引号没闭上，读者会一直以为后面整段还在说话里。
 *   这是**唯一的硬错误**：它不需要阈值判断，只需要看清楚配对没配对。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   rxScan.dialogueSpans 返回 unterminated 即 alarm。没有引号不是错（纯叙述合法），报 ok 并注明。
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
    name: 'rx-quote-balance',
    ns: 'rxQuoteBalance',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false
    },
    bounds: {},
    analyze: function (text, shape, cfg) {
      const spans = shape.dialogueSpans || [];
      const bad = spans.filter(function (s) { return s.unterminated; });
      const band = bad.length ? 'alarm' : 'ok';
      return {
        band: band,
        reading: { spans: spans.length, unterminated: bad.length, at: bad.length ? bad[0].from : -1 },
        why: bad.length ? ('有 ' + bad.length + ' 处引号未闭合（首个在第 ' + bad[0].from + ' 字）') : (spans.length ? ('引号 ' + spans.length + ' 对，全部闭合') : '本轮不含对白')
      };
    }
  });

  WA.rxQuoteBalance = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-quote-balance.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-quote-balance 已加载（' + VERSION + '）');
})();
