/**
 * WorldAxis engines/rx-place-anchor.js (2.619.0) — V31 地点锚点
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   三个人在说话，谁也不知道站在哪儿：没有门、没有窗、没有桌角。
 *   读者不是不理解，是**看不见画面**，于是把整段当成纯信息读过去。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   空间词命中数 / 段落数。低于 floor 且正文够长 ⇒ watch。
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
    name: 'rx-place-anchor',
    ns: 'rxPlaceAnchor',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      minChars: 150,
      perParaFloor: 0.5
    },
    bounds: {
      minChars: [20, 4000],
      perParaFloor: [0, 8]
    },
    analyze: function (text, shape, cfg) {
      const PLACE = ['这里', '那里', '屋里', '门外', '院子', '走廊', '窗', '门口', '桌', '椅', '床', '街', '路口', '楼上', '楼下', '墙', '角落', '台阶', '地面', '远处'];
      const hit = WA.rxScan.lexiconHits(text, PLACE);
      const paras = (shape.paragraphs || []).length || 1;
      const per = hit.total / paras;
      const chars = shape.chars || 0;
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && per < Number(cfg.perParaFloor)) band = 'watch';
      return {
        band: band,
        reading: { hits: hit.total, paragraphs: paras, perParagraph: Math.round(per * 100) / 100, chars: chars, per: hit.per },
        why: '空间词 ' + hit.total + ' 次，平均每段 ' + (Math.round(per * 100) / 100) + ' 个'
      };
    }
  });

  WA.rxPlaceAnchor = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-place-anchor.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-place-anchor 已加载（' + VERSION + '）');
})();
