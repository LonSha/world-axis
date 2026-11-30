/**
 * WorldAxis engines/rx-action-verb.js (2.619.0) — V31 动作动词密度
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   整段都在「他是这样的人」「这件事意味着」——没有一个人动过。
 *   读者读完不知道自己刚才看了什么，因为他没有看到任何人做任何事。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   动作动词命中数 / 句数。低到 nearly 零且正文够长 ⇒ watch（不是错，是**没发生事**）。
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
    name: 'rx-action-verb',
    ns: 'rxActionVerb',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      minChars: 150,
      perSentFloor: 0.25
    },
    bounds: {
      minChars: [20, 4000],
      perSentFloor: [0, 5]
    },
    analyze: function (text, shape, cfg) {
      const VERB = ['走', '跑', '推', '拉', '抓', '握', '扔', '放', '坐', '站', '转身', '抬头', '低头', '伸手', '退后', '靠近', '打开', '关上', '递', '接', '打', '踢', '撞', '擦', '掀', '拎', '扶', '抱', '挣', '低头'];
      const hit = WA.rxScan.lexiconHits(text, VERB);
      const sent = (shape.sentences || []).length || 1;
      const per = hit.total / sent;
      const chars = shape.chars || 0;
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && per < Number(cfg.perSentFloor)) band = 'watch';
      if (chars >= Number(cfg.minChars) * 2 && hit.total === 0) band = 'alarm';
      return {
        band: band,
        reading: { hits: hit.total, sentences: sent, perSentence: Math.round(per * 100) / 100, chars: chars },
        why: '动作动词 ' + hit.total + ' 次，平均每句 ' + (Math.round(per * 100) / 100) + ' 个'
      };
    }
  });

  WA.rxActionVerb = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-action-verb.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-action-verb 已加载（' + VERSION + '）');
})();
