/**
 * WorldAxis engines/rx-de-run.js (v2.620.0) — V32-01 「的」的连用
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   中文里「的」是结构助词，正常密度约每句 1~2 个。同一个句子里
 *   「的」出现 4 次以上，几乎必然是**长定语套长定语**：
 *     「这是一个在那种情况下被人做出的决定的结果」
 *   读者要一层层把定语剥完才知道主语是什么。
 *
 *   这不是「词用错了」，是**句子结构太重**。V31 的 rx-clause-chain 量的是
 *   逗号（一口气不断句），本台量的是**「的」的绝对密度** —— 两件事：
 *   一个句子可以只有一个逗号却有五个「的」。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   逐句数「的」的个数 / 句长，取「每 10 字一个的」的密度；再统计
 *   「最坏一句里有几个的」。两个条件都看：短句里堆的比长句里稀的更呛人。
 *
 * ── 边界 ───────────────────────────────────────────────────────
 *   ① 默认关闭（enabled:false）：关着时 analyze 立刻返回 disabled，零计算。
 *   ② **不写存档**：派生读数，重算即得。
 *   ③ 只数**叙述句**：先剥掉对白区间 —— 角色口语里的「的」不是作者的问题。
 *   ④ 不改正文、不掷骰、不读时钟、零模型调用。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';

  const api = WA.rxKit.makeEngine({
    name: 'rx-de-run',
    ns: 'rxDeRun',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      perTenFloor: 1.2,   // 每 10 字超过这个数算「重」
      worstCap: 4,        // 单句超过这个数算「堆」
      alarmWorst: 5
    },
    bounds: {
      perTenFloor: [0, 10],
      worstCap: [1, 20],
      alarmWorst: [2, 40]
    },
    analyze: function (text, shape, cfg) {
      const sents = shape.sentences || [];
      if (!sents.length) return { ok: false, reason: 'no-sentence' };

      // 【本版实测真缺陷】初版用 raw.length 当分母，把标点与空白也算进字数，
      //   于是「的」的密度被系统性低估（37 字的句子里 4 个的，实字只有 25 个
      //   ⇒ 真实密度 1.6/10 字，初版算成 1.08）。密度判据靠的就是分母，
      //   分母灌水等于阈值全部失准。现口径：只数**汉字与字母数字**。
      function solidLen(raw) {
        let n = 0;
        for (let i = 0; i < raw.length; i += 1) {
          const c = raw.charCodeAt(i);
          // 汉字 4E00-9FFF、全角字母数字、ASCII 字母数字算实字；其余（标点/空白）不算
          if ((c >= 0x4E00 && c <= 0x9FFF) || (c >= 0x30 && c <= 0x39) ||
              (c >= 0x41 && c <= 0x5A) || (c >= 0x61 && c <= 0x7A)) n += 1;
        }
        return n;
      }
      // 剥对白：用 dialogueSpans 的区间做减法，只量叙述句里的「的」。
      const spans = shape.dialogueSpans || [];
      function inDialogue(from, to) {
        for (let i = 0; i < spans.length; i += 1) {
          const s = spans[i];
          if (s.from == null || s.to == null) continue;
          if (from >= s.from && to <= s.to) return true;
        }
        return false;
      }
      let deTotal = 0, narrChars = 0, worst = 0, worstSent = '';
      let overWorst = 0, narrSents = 0;
      for (let i = 0; i < sents.length; i += 1) {
        const s = sents[i];
        if (inDialogue(s.from, s.to)) continue;
        narrSents += 1;
        const raw = String(s.raw || '');
        let n = 0;
        for (let k = 0; k < raw.length; k += 1) if (raw[k] === '的') n += 1;
        deTotal += n;
        narrChars += solidLen(raw);
        if (n > worst) { worst = n; worstSent = raw.slice(0, 40); }
        if (n > Number(cfg.worstCap)) overWorst += 1;
      }
      if (!narrSents) return { ok: false, reason: 'no-sentence' };
      const perTen = narrChars ? (deTotal / narrChars) * 10 : 0;
      let band = 'ok';
      if (worst >= Number(cfg.alarmWorst)) band = 'alarm';
      else if (worst > Number(cfg.worstCap) || perTen > Number(cfg.perTenFloor)) band = 'watch';
      return {
        band: band,
        reading: {
          deTotal: deTotal, narrChars: narrChars, narrSents: narrSents,
          perTen: Math.round(perTen * 100) / 100,
          worst: worst, overWorst: overWorst,
          sample: worstSent
        },
        why: '叙述句里「的」' + deTotal + ' 个 / ' + narrChars + ' 字（每 10 字 ' + (Math.round(perTen * 100) / 100) + ' 个），最重一句 ' + worst + ' 个'
      };
    }
  });

  WA.rxDeRun = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-de-run.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-de-run 已加载（' + VERSION + '）');
})();
