/**
 * WorldAxis engines/rx-repetition.js (2.619.0) — V31 复读率
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   「他沉默了一会儿」在本轮出现三次、「空气仿佛凝固」出现两次 —— 读者会立刻
 *   感到这是机器在填充。复读不是内容问题，是**同一条消息内部的自相似**。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   rxScan.repeatGrams 找出长度 `gram` 且出现 ≥2 次的片段，取**重复字符数**
 *   （Σ (count-1) × gram 长度）占全文的比例：
 *     · 只数「多出来的那些遍」——一句话出现一次不算复读；
 *     · 长片段优先，故同一处重复不会被多个短片段重复计账（repeatGrams 已按
 *       count 排序，本台只取前 `topN` 条并去重重叠区间）。
 *
 *   为什么不用「最高次数」单指标：一条 3000 字的消息里「他点头」出现 5 次
 *   是口语习惯，而一条 200 字的消息里同一句出现 3 次才是真复读。比例才可比。
 *
 * ── 边界 ─────────────────────────────────────────────────────────
 *   ① 只数**多出来的遍数**（count-1），不复读的不进分子。
 *   ② 短于 `gram` 的重复不计（「他说」这种两字词组太常见）。
 *   ③ 不落盘、不掷骰、零模型调用。
 *   ④ 空正文 ⇒ `no-text`，不报 ok（缺读 != 没问题）。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.619.0';

  const api = WA.rxKit.makeEngine({
    name: 'rx-repetition',
    ns: 'rxRepetition',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      gram: 6,           // 片段长度：6 字在中文里已是一句的骨架
      topN: 12,          // 只看重复最多的前 12 条
      watchAt: 0.04,     // 重复字占比超过 4% ⇒ watch
      alarmAt: 0.10      // 超过 10% ⇒ alarm
    },
    bounds: { gram: [3, 24], topN: [1, 60], watchAt: [0, 1], alarmAt: [0, 1] },
    analyze: function (text, shape, cfg) {
      const g = WA.rxScan.repeatGrams(text, Number(cfg.gram) || 6, 8000);
      const list = (g.grams || []).slice(0, Math.max(1, Number(cfg.topN) || 12));
      if (!list.length) {
        return { band: 'ok', reading: { repeated: 0, extraChars: 0, ratio: 0, sample: [] }, why: '无长度 ≥' + (Number(cfg.gram) || 6) + ' 的重复片段' };
      }
      // 区间去重：长片段先占位，短片段落在已占区间内的不再计账。
      const marks = new Uint8Array(text.length);
      let extra = 0;
      const detail = [];
      for (let i = 0; i < list.length; i += 1) {
        const gram = list[i].g;
        const count = list[i].count;
        let at = text.indexOf(gram);
        let seen = 0;
        let counted = 0;
        while (at >= 0 && seen < count) {
          let free = true;
          for (let k = at; k < at + gram.length; k += 1) { if (marks[k]) { free = false; break; } }
          if (free) {
            for (let k = at; k < at + gram.length; k += 1) marks[k] = 1;
            counted += 1;
          }
          seen += 1;
          at = text.indexOf(gram, at + 1);
        }
        if (counted > 1) {
          const add = (counted - 1) * gram.length;
          extra += add;
          detail.push({ g: gram, count: counted, extra: add });
        }
      }
      detail.sort(function (a, b) { return (b.extra - a.extra) || (a.g < b.g ? -1 : 1); });
      const chars = shape.chars || 1;
      const ratio = extra / chars;
      let band = 'ok';
      if (ratio >= Number(cfg.alarmAt)) band = 'alarm';
      else if (ratio >= Number(cfg.watchAt)) band = 'watch';
      const top = detail.length ? detail[0] : null;
      return {
        band: band,
        reading: {
          repeated: detail.length,
          extraChars: extra,
          ratio: Math.round(ratio * 1000) / 1000,
          top: top ? top.g : '',
          topCount: top ? top.count : 0,
          sample: detail.slice(0, 5).map(function (x) { return x.g + '×' + x.count; })
        },
        why: top ? ('重复多出 ' + extra + ' 字（占 ' + Math.round(ratio * 100) + '%），最多「' + top.g + '」×' + top.count)
          : '有重复片段但多出的字数可忽略'
      };
    }
  });

  WA.rxRepetition = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-repetition.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-repetition 已加载（' + VERSION + '）');
})();
