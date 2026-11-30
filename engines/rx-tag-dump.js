/**
 * WorldAxis engines/rx-tag-dump.js (2.619.0) — V31 标签泄漏
 *
 * ── 它治什么（现场读数）──────────────────────────────────────────
 *   正文里出现「【世界状态】」「（好感 +3）」「[线索：钥匙]」——这是系统读数
 *   漏进了读者眼前。读者要的是故事，不是仪表盘。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   方括号/书名号/圆括号块 + 常见读数词。**只要出现一处读数块就 alarm**（这是硬错误，不是风格）。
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
    name: 'rx-tag-dump',
    ns: 'rxTagDump',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false
    },
    bounds: {},
    analyze: function (text, shape, cfg) {
      // 括号块：全角/半角、圆/方/方头（【】）三种都认。
      //   【本版实测的真缺陷】初版写成 /[【\[（(][^】\]）)]{1,40}[】\]）)]/g ——
      //   **`\]` 在字符类里会直接闭合字符类**，于是那个正则永远匹配不到任何括号块，
      //   引擎恒报「括号块 0 处，不含读数词」⇒ 最该抓的标签泄漏被整条放过。
      //   治法：用**显式字符集**写三对开闭（不用转义的 `]` 做类成员）。
      //   【同一个坑今天踩了两次，写在这里省下一个人】
      //   坑一：`\]` 在字符类里**直接闭合字符类**（初版正则因此永远匹配不到）。
      //   坑二：`[` 在字符类里必须写成 `\[` —— 否则 `[【（([][^…` 会被解成两个类，
      //        语义整个走样（第二版因此仍然匹配不到）。
      // 【写法定案】字符类里全部用 \u 转义，不写字面标点 ——
      //   今天在同一处踩了两次：`\]` 在字符类里会提前闭合；`[` 写进字符类会被当成新类开头。
      //   用码位写就完全没有这两类歧义（读的人也一眼看出是哪三个开闭符）。
      //   【 U+3010 / （ U+FF08 / ( U+0028 / [ U+005B  ，对应 】 U+3011 / ） U+FF09 / ) U+0029 / ] U+005D
      // 【v2.619.0 实测真缺陷】上界曾写 {1,40}：括号块只要超过 40 字就**整块匹配不到**，
      //   于是「（句长 overRatio 0.62，段落 watch，均长 meanChars 51）」这种 42 字的读数泄漏
      //   被整条放过 —— 而本批自己产出的读数行正好长这样。上界的作用本该是「防跨块贪婪」，
      //   不是「给小读数设天花板」，故放宽到 200（远超任何一条真实读数行，仍然短于跨段贪婪）。
      const blocks = text.match(/[\u3010\uFF08\u0028\u005B][^\u3011\uFF09\u0029\u005D]{1,200}[\u3011\uFF09\u0029\u005D]/g) || [];
      // 读数词表分三族（**缺任何一族都会漏判**，本版现场实测：只写第一族时，
      //   正文里漏出「（句长 overRatio 0.62）」这种**本批自己产出的读数**被判成合格）：
      //   ① 游戏/机制读数（仓库既有）：好感 / 警戒 / 疲劳 / 轮次 / 回合 …
      //   ② V30 读者面读数：读者 / 记忆 / 术语债 / 可见度 / 回报延迟 / 节奏 / 困惑 …
      //   ③ V31 正文度量读数：句长 / 段落 / 对白 / 复读 / 引号 / 指代 / 副词 / 套话 …
      //      + 它们的英文字段名（overRatio / meanChars / paraMean / band / alarm / watch）
      const SYS = [
        // ① 机制读数
        '好感', '警戒', '疲劳', '轮次', '回合', '状态', '数值', '判定', '结算', '线索', '进度', '档位', '等级', '经验', 'HP', 'MP', 'SAN',
        // ② V30 读者面读数
        '读者', '记忆', '术语债', '可见度', '回报延迟', '节奏疲劳', '困惑', '注入档', '送达', '折叠',
        // ③ V31 正文度量读数（含字段名）
        '句长', '段落', '对白', '复读', '引号', '逗号链', '指代', '连接词', '数值密度', '副词',
        '套话', '感官', '动作', '人称', '时间锚', '地点锚', '问句', '标签泄漏',
        'overRatio', 'meanChars', 'paraMean', 'sentMean', 'perSentence', 'perParagraph', 'perKChars',
        'alarm', 'watch', 'band', 'reading'
      ];
      let bad = [];
      for (let i = 0; i < blocks.length; i += 1) {
        const b = blocks[i];
        for (let k = 0; k < SYS.length; k += 1) {
          if (b.indexOf(SYS[k]) >= 0) { bad.push(b.slice(0, 24)); break; }
        }
      }
      const band = bad.length ? 'alarm' : 'ok';
      return {
        band: band,
        reading: { blocks: blocks.length, readings: bad.length, sample: bad.slice(0, 3) },
        why: bad.length ? ('有 ' + bad.length + ' 处读数块漏进正文：' + bad.slice(0, 3).join('、')) : ('括号块 ' + blocks.length + ' 处，不含读数词')
      };
    }
  });

  WA.rxTagDump = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-tag-dump.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-tag-dump 已加载（' + VERSION + '）');
})();
