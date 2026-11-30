/**
 * WorldAxis engines/rx-tension-curve.js (v2.620.0) — V32-06 张力曲线（跨回合）
 *
 * ── 它治什么 ──
 *   V31 量的是「这一段」的形态。但叙事真正的病是**几回合下来张力一点没动**：
 *   回合与回合等长、等密度、等强度，读者读到第三回合就困了。
 *   本台给每回合打一个张力分（短句比 / 叹问句比 / 动作词密度），看跨回合是否停滞。
 *
 * ── 边界 ──
 *   ① 默认关闭，关着零计算；② 不写存档；③ 不调模型；④ 三档只认 ok/watch/alarm。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const SHORT = 12;
  const ACTION = /(?:抓|推|拉|撞|跑|冲|拔|砍|劈|砸|踹|扑|躲|闪|翻|扔|摔|捏|握|按|扯|撕|踏|咬|喊|吼)/g;
  const hist = [];
  let stallN = 0;
  const api = WA.rxKit.makeEngine({
    name: 'rx-tension-curve',
    ns: 'rxTensionCurve',
    version: VERSION,
    def: { enabled: false, stallRounds: 3, minChars: 200 },
    bounds: { stallRounds: [2, 8], minChars: [50, 4000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      const sents = shape.sentences || [];
      if (!chars || !sents.length) return { ok: false, reason: 'no-text' };
      let short = 0, quest = 0, bang = 0;
      for (let i = 0; i < sents.length; i += 1) {
        const raw = String(sents[i].raw || '');
        const len = (raw.match(/[\u4e00-\u9fa5]/g) || []).length;
        if (len > 0 && len <= SHORT) short += 1;
        if (/[？?]/.test(raw)) quest += 1;
        if (/[！!]/.test(raw)) bang += 1;
      }
      ACTION.lastIndex = 0;
      const acts = (String(text).match(ACTION) || []).length;
      const n = sents.length;
      const rShort = short / n;
      const rMark = (quest + bang) / n;
      const rAct = Math.min(1, acts / Math.max(1, chars / 60));
      const score = Math.round((rShort * 0.5 + rMark * 0.3 + rAct * 0.2) * 1000) / 1000;
      hist.push(score);
      while (hist.length > 8) hist.shift();
      if (hist.length >= 2 && Math.abs(hist[hist.length - 1] - hist[hist.length - 2]) <= 0.02) stallN += 1; else stallN = 0;
      const climb = hist.length >= 2 ? Math.round((hist[hist.length - 1] - hist[0]) * 1000) / 1000 : 0;
      let band = 'ok';
      if (chars >= Number(cfg.minChars) && stallN + 1 >= Number(cfg.stallRounds)) band = 'watch';
      return { band: band, reading: { chars: chars, score: score, shortRatio: Math.round(rShort * 100) / 100, climb: climb, samples: hist.length, stall: stallN + 1 }, why: '张力分 ' + score + '，' + hist.length + ' 回合起伏 ' + climb + '，停 ' + (stallN + 1) + ' 回合' };
    }
  });
  WA.rxTensionCurve = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-tension-curve.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-tension-curve 已加载（' + VERSION + '）');
})();
