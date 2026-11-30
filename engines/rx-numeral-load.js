/**
 * WorldAxis engines/rx-numeral-load.js (2.619.0) — V31 数值堆砌
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   「生命值下降到 37，护甲剩余 12，消耗 3 点体力，造成 8 点伤害」——
 *   结算读数是给玩家看的，不是给正文读的。正文里连着三句都是数字，
 *   读者会从故事里被拽出来算账。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   阿拉伯数字 + 常见量词的命中密度。数字本身不是错（年代、距离要用），**连着堆**才是。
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
    name: 'rx-numeral-load',
    ns: 'rxNumeralLoad',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      perSentCap: 1.2,
      alarmPerSent: 2.2
    },
    bounds: {
      perSentCap: [0, 10],
      alarmPerSent: [0, 20]
    },
    analyze: function (text, shape, cfg) {
      const digits = (text.match(/[0-9]+/g) || []);
      const units = WA.rxScan.lexiconHits(text, ['点', '级', '层', '枚', '件', '个', '次', '倍', '%']);
      const total = digits.length + Math.round(units.total * 0.5);
      const sent = (shape.sentences || []).length || 1;
      const per = total / sent;
      const band = per >= Number(cfg.alarmPerSent) ? 'alarm' : (per > Number(cfg.perSentCap) ? 'watch' : 'ok');
      return {
        band: band,
        reading: { digits: digits.length, units: units.total, perSentence: Math.round(per * 100) / 100 },
        why: '数字 ' + digits.length + ' 处、量词 ' + units.total + ' 处，平均每句 ' + (Math.round(per * 100) / 100) + ' 个'
      };
    }
  });

  WA.rxNumeralLoad = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-numeral-load.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-numeral-load 已加载（' + VERSION + '）');
})();
