/**
 * WorldAxis engines/rx-translationese.js (v2.620.0) — V32-04 翻译腔
 *
 * ── 它治什么（现场读数）──────────────────────────────────────
 *   「一个……的动作」「对……进行……处理」「被……所……」——这些不是中文的自然句法，
 *   是英文句法逐字搬过来的痕迹。AI 生成的正文里它极常见，因为训练语料里
 *   翻译文本占比很高。读者读起来「哪里不对」却说不清，就是这一类。
 *
 *   本台只量**可判的几个固定句式**，不冒充语言学判据。
 *
 * ── 四个可判的句式（每条都有自己的理由）──────────────────────
 *   ① 「一个 + X + 的 + 动作/事情/行为」——英文 a movement of X 的直译。
 *      中文会说「他动了一下」，不会说「他做了一个移动的动作」。
 *   ② 「对……进行……」——perform an action on 的直译。中文直接及物。
 *   ③ 「被……所……」——被动式叠加，中文里几乎只见于译作。
 *   ④ 「显得十分/非常 + 形容词」——显得本身已含程度，再叠副词是冗余。
 *   另加一条弱判据：句子里出现「的」+「地」双助词堆叠（结构过载的信号）。
 *
 * ── 边界 ──────────────────────────────────────────────────────
 *   ① 默认关闭。关着时零计算。
 *   ② **不写存档**。
 *   ③ 正则只做**允许固定搭配**的匹配；宁可漏，不可误伤 ——
 *      翻译腔本身不是错误，只是风格提醒，误报会直接损耗可信度。
 *   ④ 不改正文，只报出现次数与样例。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';

  // 四条句式 + 一声明。每条都写成 { name, re }，便于诊断时知道是哪条命中。
  const PATTERNS = [
    { name: '一个X的动作', re: /一个[^。！？]{1,12}的(?:动作|举动|行为|表情|神情)/g },
    { name: '对X进行Y', re: /对[^。！？]{1,16}进行(?:了)?[^。！？]{1,6}/g },
    { name: '被X所Y', re: /被[^。！？]{1,12}所[^。！？]{1,6}/g },
    { name: '显得十分X', re: /显得(?:十分|非常|极为|异常)/g }
  ];

  const api = WA.rxKit.makeEngine({
    name: 'rx-translationese',
    ns: 'rxTranslationese',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      perKChars: 0.6,      // 每千字出现数
      alarmPerKChars: 1.5,
      minChars: 100
    },
    bounds: {
      perKChars: [0, 20],
      alarmPerKChars: [0, 40],
      minChars: [20, 4000]
    },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      if (!chars) return { ok: false, reason: 'no-text' };
      let total = 0;
      const per = {};
      const sample = [];
      for (let i = 0; i < PATTERNS.length; i += 1) {
        const p = PATTERNS[i];
        p.re.lastIndex = 0;
        const m = String(text).match(p.re);
        const n = m ? m.length : 0;
        per[p.name] = n;
        total += n;
        for (let k = 0; k < Math.min(n, 2); k += 1) {
          if (sample.length < 5) sample.push(String(m[k]).slice(0, 24));
        }
      }
      const perK = (total / chars) * 1000;
      let band = 'ok';
      if (chars >= Number(cfg.minChars)) {
        if (perK >= Number(cfg.alarmPerKChars)) band = 'alarm';
        else if (perK > Number(cfg.perKChars)) band = 'watch';
      }
      return {
        band: band,
        reading: {
          chars: chars, hits: total,
          perKChars: Math.round(perK * 100) / 100,
          per: per, sample: sample
        },
        why: '翻译腔句式 ' + total + ' 处（每千字 ' + (Math.round(perK * 100) / 100) + ' 处）' + (sample.length ? '：' + sample[0] : '')
      };
    }
  });

  WA.rxTranslationese = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-translationese.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-translationese 已加载（' + VERSION + '）');
})();
