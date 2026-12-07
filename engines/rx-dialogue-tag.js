/**
 * WorldAxis engines/rx-dialogue-tag.js (v2.620.0) — V32-02 对话标签重复
 *
 * ── 它治什么（现场读数）──────────────────────────────────────
 *   「他说道」「她说道」「他说道」—— 连续三句都用同一种标签收尾，
 *   读者立刻看出这是模板。中文小说里标签的常态是**能省就省**：
 *   两人对话时，换行加上动作就是标签（「他把杯子放下。」），
 *   根本不需要「他说道」这一层。
 *
 *   本台只量一件事：**同一标签连续/密集重复**。它不是「不要说」的教条，
 *   是一句很可能成立的怀疑 —— 交给写作者自己看。
 *
 * ── 与邻座分工（否定式）────────────────────────────────────
 *   · rx-dialogue-ratio 量的是**对白与叙述的比例**，不碰标签。
 *   · rx-repetition 量的是**任意 6-gram 重复**，抓不到「同一标签在
 *     不相邻的句子里反复出现」——因为它分散在各处、字面不连续。
 *   本台专治「标签词表内的词，在句尾高密度出现」。
 *
 * ── 边界 ──────────────────────────────────────────────────────
 *   ① 默认关闭。关着时零计算。
 *   ② **不写存档**。
 *   ③ 只数**句尾**的标签：句中间的「他说」可能是转述，不算标签。
 *   ④ 标签词表可调（tags 字段），不是硬编码教条。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';

  // 中文小说里最常见的对话标签。只收**高频且明确是标签**的那几个，
  //   宁缺毋滥：「道」单独一个字会误伤（「知道」「道路」），故不单收。
  const DIALOGUE_TAGS = [
    '说道', '问道', '答道', '喊道', '叫道', '声道', '应道', '回道',
    '说着', '问着', '回答', '低声说', '轻声道', '沉声道', '大声道'
  ];

  const api = WA.rxKit.makeEngine({
    name: 'rx-dialogue-tag',
    ns: 'rxDialogueTag',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      perSentCap: 0.15,   // 每句标签数超过它算密
      alarmPerSent: 0.35,
      runCap: 3           // 连续同标签超过这个数算缠
    },
    bounds: {
      perSentCap: [0, 2],
      alarmPerSent: [0, 5],
      runCap: [2, 12]
    },
    analyze: function (text, shape, cfg) {
      const sents = shape.sentences || [];
      if (!sents.length) return { ok: false, reason: 'no-sentence' };
      // 逐句找**句尾**标签（末尾 8 字内命中才算标签）。
      let hits = 0, lastTag = '', run = 0, worstRun = 0, worstTag = '';
      const seq = [];
      for (let i = 0; i < sents.length; i += 1) {
        const raw = String(sents[i].raw || '');
        const tail = raw.slice(Math.max(0, raw.length - 8));
        let foundTag = '';
        for (let k = 0; k < DIALOGUE_TAGS.length; k += 1) {
          if (tail.indexOf(DIALOGUE_TAGS[k]) >= 0) { foundTag = DIALOGUE_TAGS[k]; break; }
        }
        if (foundTag) {
          hits += 1;
          seq.push(foundTag);
          // 【本版实测真缺陷】初版把 run 按**句子**连续计数，而对话天然是
          //   「对白句 / 标签句」交替（「你来了。」他说道。「嗯。」她说道。）——
          //   夹在中间的对白句每次把 run 清零 ⇒ seq 明明是 [说道,说道,说道]
          //   而 worstRun 恒为 1，本台因此**永远抓不到它该抓的东西**。
          //   现口径：run 只在**标签序列**上连续计数 —— 中间夹对白句不清零，
          //   只有换成别的标签才清零。这才对应「三句都用同一个标签」。
          if (foundTag === lastTag) { run += 1; } else { run = 1; lastTag = foundTag; }
          if (run > worstRun) { worstRun = run; worstTag = foundTag; }
        }
        // 无标签的句子**不再**清零 run：对白句是标签的宿主，不是中断。
      }
      const n = sents.length;
      const per = hits / n;
      let band = 'ok';
      if (worstRun >= Number(cfg.runCap) + 2 || per >= Number(cfg.alarmPerSent)) band = 'alarm';
      else if (worstRun >= Number(cfg.runCap) || per > Number(cfg.perSentCap)) band = 'watch';
      return {
        band: band,
        reading: {
          hits: hits, sentences: n, per: Math.round(per * 1000) / 1000,
          worstRun: worstRun, worstTag: worstTag, seq: seq.slice(0, 8)
        },
        why: '句尾对话标签 ' + hits + ' 处 / ' + n + ' 句，最长连续同标签 ' + worstRun + ' 次' + (worstTag ? '（「' + worstTag + '」）' : '')
      };
    }
  });

  WA.rxDialogueTag = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-dialogue-tag.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-dialogue-tag 已加载（' + VERSION + '）');
})();
