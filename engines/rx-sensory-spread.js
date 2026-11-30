/**
 * WorldAxis engines/rx-sensory-spread.js (2.619.0) — V31 感官覆盖
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   只有视觉的描写，读者是**在看一张照片**；有声音、温度、气味才是站在那儿。
 *   本台数的不是「写了多少形容词」，而是**五种感官里有几种被用到**。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   五组词表各自命中数与种类数；种类 ≤ 1 且正文够长则 watch（正文太短时不下判）。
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
    name: 'rx-sensory-spread',
    ns: 'rxSensorySpread',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      minChars: 120,
      coverCap: 1
    },
    bounds: {
      minChars: [20, 4000],
      coverCap: [1, 5]
    },
    analyze: function (text, shape, cfg) {
      const GROUPS = {
        sight: ['看见', '看见', '望', '光线', '颜色', '影子', '亮', '暗', '闪现', '模糊'],
        sound: ['听见', '声音', '响', '寂静', '嘈杂', '低声', '嘶', '轰鸣', '脚步', '喘息'],
        touch: ['冷', '热', '烫', '湿', '粗糙', '柔软', '坚硬', '重量', '贴着', '握住'],
        smell: ['气味', '味道', '香', '臭', '腥', '焦', '霉', '烟气'],
        body: ['心跳', '呼吸', '发抖', '出汗', '头晕', '喉咙', '胃', '手指']
      };
      const keys = Object.keys(GROUPS);
      const per = {};
      let cover = 0;
      for (let i = 0; i < keys.length; i += 1) {
        const h = WA.rxScan.lexiconHits(text, GROUPS[keys[i]]).total;
        per[keys[i]] = h;
        if (h > 0) cover += 1;
      }
      const chars = shape.chars || 0;
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && cover <= Number(cfg.coverCap)) band = 'watch';
      if (chars >= Number(cfg.minChars) * 2 && cover === 0) band = 'alarm';
      return {
        band: band,
        reading: { chars: chars, cover: cover, total: keys.length, per: per },
        why: '五感用到 ' + cover + '/' + keys.length + ' 种（' + chars + ' 字）'
      };
    }
  });

  WA.rxSensorySpread = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-sensory-spread.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-sensory-spread 已加载（' + VERSION + '）');
})();
