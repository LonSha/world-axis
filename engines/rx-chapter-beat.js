(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const CUT = /(?:第二天|次日|翌日|第二日|三天后|几日后|半个时辰后|一炷香后|与此同时|另一边|转眼|入夜|天亮|当晚|午后|黄昏)/g;
  const api = WA.rxKit.makeEngine({
    name: 'rx-chapter-beat',
    ns: 'rxChapterBeat',
    version: VERSION,
    def: { enabled: false, maxBeatCap: 25, alarmBeat: 40, minChars: 300 },
    bounds: { maxBeatCap: [10, 120], alarmBeat: [20, 300], minChars: [80, 6000] },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      const sents = shape.sentences || [];
      if (!chars || !sents.length) return { ok: false, reason: 'no-text' };
      CUT.lastIndex = 0;
      const beats = (String(text).match(CUT) || []).length + 1;
      let cur = 0, maxBeat = 0, curSents = 0;
      for (let i = 0; i < sents.length; i += 1) {
        const raw = String(sents[i].raw || '');
        if (CUT.test(raw)) { if (curSents > maxBeat) maxBeat = curSents; curSents = 0; CUT.lastIndex = 0; }
        curSents += 1;
      }
      if (curSents > maxBeat) maxBeat = curSents;
      const n = sents.length;
      let band = 'ok';
      if (chars >= Number(cfg.minChars)) {
        if (maxBeat >= Number(cfg.alarmBeat)) band = 'alarm';
        else if (maxBeat >= Number(cfg.maxBeatCap)) band = 'watch';
      }
      return { band: band, reading: { chars: chars, sentences: n, beats: beats, maxBeat: maxBeat, perBeat: Math.round((n / beats) * 10) / 10 }, why: '最长一拍 ' + maxBeat + ' 句（共 ' + beats + ' 拍）' };
    }
  });
  WA.rxChapterBeat = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-chapter-beat.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-chapter-beat 已加载（' + VERSION + '）');
})();
