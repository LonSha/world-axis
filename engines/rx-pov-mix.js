/**
 * WorldAxis engines/rx-pov-mix.js (2.619.0) — V31 人称混用
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   第三人称正文里突然冒出「我」，读者会瞬间分不清这是谁在说话：
 *   是角色的心里话、是作者的插话、还是系统在播报？
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   第三人称代词与第一人称代词各自密度。两者都超过 floor 才算混用（对白里的「我」不该误判）。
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
    name: 'rx-pov-mix',
    ns: 'rxPovMix',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      firstFloor: 2,
      thirdFloor: 3,
      mixRatio: 0.45
    },
    bounds: {
      firstFloor: [1, 200],
      thirdFloor: [1, 200],
      mixRatio: [0, 1]
    },
    analyze: function (text, shape, cfg) {
      const narr = (shape.dialogueSpans || []).length
        ? text.split('').map(function (ch, i) {
            for (let k = 0; k < shape.dialogueSpans.length; k += 1) {
              if (i >= shape.dialogueSpans[k].from && i < shape.dialogueSpans[k].to) return ' ';
            }
            return ch;
          }).join('')
        : text;
      const first = WA.rxScan.lexiconHits(narr, ['我', '我们', '咱']).total;
      const third = WA.rxScan.lexiconHits(narr, ['他', '她', '他们', '她们']).total;
      const total = first + third;
      let band = 'ok';
      let why = '叙述里第一人称 0 次、第三人称 ' + third + ' 次';
      if (total > 0) {
        const share = Math.min(first, third) / total;
        why = '叙述里第一人称 ' + first + ' 次、第三人称 ' + third + ' 次（较少一方占 ' + Math.round(share * 100) + '%）';
        if (first >= Number(cfg.firstFloor) && third >= Number(cfg.thirdFloor) && share >= Number(cfg.mixRatio)) band = 'watch';
        if (first >= Number(cfg.firstFloor) * 3 && third >= Number(cfg.thirdFloor) * 3 && share >= Number(cfg.mixRatio)) band = 'alarm';
      }
      return { band: band, reading: { first: first, third: third, total: total }, why: why };
    }
  });

  WA.rxPovMix = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-pov-mix.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-pov-mix 已加载（' + VERSION + '）');
})();
