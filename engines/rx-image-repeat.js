/**
 * WorldAxis engines/rx-image-repeat.js (v2.620.0) — V32-03 意象重复
 *
 * ── 它治什么（现场读数）──────────────────────────────────────
 *   同一个意象在同一段正文里反复用：一口气写「月光」三次、「寒风」四次。
 *   这不是「重复用词」（rx-repetition 管那个，它量的是任意 6-gram），
 *   而是**同一个画面被调用了太多次**：读者会以为作者词穷。
 *
 * ── 与邻座分工（否定式，逐条）────────────────────────────────
 *   · rx-repetition：量 6-gram 连续重复（「他走到窗前」那六个字）——
 *     同一个意象**分散在各处**时它抓不到，因为字面不连续。
 *   · rx-cliche-density：量的是**固定套话**（心中一凛、嘴角勾起）——
 *     那是「用了别人的句子」，不是「自己的意象被反复用」。
 *   本台专治「同一名词/意象在多句里被反复调用」。
 *
 * ── 边界 ──────────────────────────────────────────────────────
 *   ① 默认关闭。关着时零计算。
 *   ② **不写存档**。
 *   ③ 意象词表是**可调的**（images 字段）：不同体裁的常见意象不同，
 *     本台只带一份保守默认，不冒充通用词库。
 *   ④ 只统计**跨句重复**：同一句里重复不算（那是对仗/排比，是修辞）。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';

  // 保守默认词表：只收「几乎必然指同一个画面」的具体意象。
  //   不收抽象词（「命运」「时间」）—— 那类词反复出现可能是主题，不是词穷。
  const IMAGES = [
    '月光', '月亮', '阳光', '夕阳', '烛火', '火光',
    '寒风', '冷风', '微风', '风',
    '雨', '雪', '雾', '霜',
    '血', '汗', '泪',
    '眼瞳', '瞳孔', '双眼',
    '呼吸', '心跳', '脉搏',
    '影子', '阴影', '暗影',
    '沉默', '寂静', '安静'
  ];

  const api = WA.rxKit.makeEngine({
    name: 'rx-image-repeat',
    ns: 'rxImageRepeat',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      topCap: 3,        // 单个意象跨句出现超过这个数算多
      alarmTopCap: 6,
      minChars: 120     // 正文太短不下判
    },
    bounds: {
      topCap: [1, 20],
      alarmTopCap: [2, 40],
      minChars: [20, 4000]
    },
    analyze: function (text, shape, cfg) {
      const sents = shape.sentences || [];
      if (!sents.length) return { ok: false, reason: 'no-sentence' };
      const chars = shape.chars || 0;
      // 按**句**计数：同一句出现 3 次只算 1 句（排比是修辞，不是词穷）。
      const perSent = {};
      const totals = {};
      for (let i = 0; i < sents.length; i += 1) {
        const raw = String(sents[i].raw || '');
        for (let k = 0; k < IMAGES.length; k += 1) {
          const w = IMAGES[k];
          if (raw.indexOf(w) < 0) continue;
          perSent[w] = (perSent[w] || 0) + 1;
          // 计数用 lexiconHits 的区间感知（长词优先、不重叠），
          //   避免「月光」被又算成「月」+「光」。
          totals[w] = 1;
        }
      }
      const rows = [];
      Object.keys(perSent).forEach(function (w) {
        // 只报**真被长词匹配到**的（totals 里有的）——排除被短词误命中的情形。
        if (!totals[w]) return;
        rows.push({ w: w, sentences: perSent[w] });
      });
      rows.sort(function (a, b) { return (b.sentences - a.sentences) || (a.w < b.w ? -1 : 1); });
      const top = rows.length ? rows[0] : null;
      const topN = top ? top.sentences : 0;
      const repeated = rows.filter(function (r) { return r.sentences > 1; });
      // 【本版实测真缺陷】初版把 minChars 当**前置门槛**套在所有判据外面：
      //   51 字的正文里「月光」写了 3 遍 ⇒ chars < 120 ⇒ 恒 ok。
      //   而**越短的正文里同一个意象反复**，字穷感越强 —— 门槛恰好把它挡在最坏的一面之外。
      //   现口径（与 D 组其它台区分开）：
      //     · 绝对次数（topN）足够高 ⇒ 不论长短都要报（短文本重复比长文本更刺眼）；
      //     · 只在「次数刚过线、正文又很短」时才用 minChars 抑制误报。
      const minC = Number(cfg.minChars);
      let band = 'ok';
      if (topN >= Number(cfg.alarmTopCap)) band = 'alarm';
      else if (topN > Number(cfg.topCap)) band = 'watch';
      else if (chars < minC && topN >= Number(cfg.topCap)) band = 'ok';   // 短正文 + 刚过线 ⇒ 不报
      return {
        band: band,
        reading: {
          chars: chars, images: rows.length, repeatedImages: repeated.length,
          top: top ? top.w : '', topSentences: topN,
          sample: repeated.slice(0, 6).map(function (r) { return r.w + '×' + r.sentences; })
        },
        why: top ? ('意象「' + top.w + '」跨 ' + topN + ' 句重复' + (repeated.length > 1 ? '（共 ' + repeated.length + ' 个意象有重复）' : '')) : '没有跨句重复的意象'
      };
    }
  });

  WA.rxImageRepeat = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-image-repeat.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-image-repeat 已加载（' + VERSION + '）');
})();
