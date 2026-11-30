/**
 * WorldAxis engines/rx-info-density.js (v2.620.0) — V32-05 信息密度
 *
 * ── 它治什么（现场读数）──────────────────────────────────────
 *   V31 的十八台量的几乎都是**减法**（太长、太多、太重复）。但正文还有一个
 *   相反方向的病：**一句里塞太多新信息**。
 *     「他推开门，屋里没有窗，炉子早就冷了，墙角蹲着一个穿灰衣的人，
 *       手里挖着一枚带血的铜牌。」
 *   一句话五个新事实。读者第一遍只看得到前两个 —— 后面的全白写了。
 *
 *   这不是「句子长」（rx-sentence-length 管那个），而是**名词性新实体的密度**：
 *   短句一样可以塞满新信息（「三十七人、七匹马、两箱火药。」）。
 *
 * ── 机制（一句说完）──────────────────────────────────────────────
 *   近似量「每句的限定修饰语与实体词数」：用一个保守的
 *   「量词 + 名词」与「数字 + 量词」模式，加上**并列顿号**的个数。
 *   两者都是中文里「新信息在堆积」的可靠表面信号。
 *
 * ── 边界（重要，防止把本台变成「别写细节」的教条）────────────
 *   ① 默认关闭。关着时零计算。
 *   ② **不写存档**。
 *   ③ 只报**建议**：本台判的是「密度偏高，考虑拆开」，不是「错了」。
 *   ④ minChars **只抑制「均值刚过线」那一路**；单句绝对值（worstCap）不论长短都报
 *      —— 正文越短、单句塞满越刺眼（v2.620.0 实测修的真缺陷，与 rx-image-repeat 同型）。
 *   ⑤ 只有**双向**台才需要 alarm：过密是病，过稀不是 —— 不同体裁差异太大，
 *      故本台只出 watch，**不出 alarm**（宁可少报，不可把描写类正文全判红）。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';

  // 数字 + 量词（三十七人 / 两箱 / 三枚）
  const QTY = /(?:[一二三四五六七八九十百千万两三四五六七八九d]+)(?:个|只|枚|片|把|柄|根|条|张|匹|箱|袋|瓶|盏|座|间|扇|道|股|缕|阵|把|声|次|轮)/g;
  // 顿号并列：一句里连续用顿号枚举，是新信息堆叠最直接的信号。
  const ENUM = /、/g;

  const api = WA.rxKit.makeEngine({
    name: 'rx-info-density',
    ns: 'rxInfoDensity',
    version: VERSION,   // v2.620.0：让本文件声明的版本真在 api.VERSION / view().version 里可见
    def: {
      enabled: false,
      perSentCap: 2.2,     // 每句新信息单元数（均值口径）
      worstCap: 8,         // 单句新信息单元的绝对上界（不看整篇长短）
      minChars: 150        // 正文太短不下判（只抑制「均值刚过线」那一路）
    },
    bounds: {
      perSentCap: [0, 20],
      worstCap: [1, 60],
      minChars: [20, 4000]
    },
    analyze: function (text, shape, cfg) {
      const chars = shape.chars || 0;
      const sents = shape.sentences || [];
      if (!chars || !sents.length) return { ok: false, reason: 'no-text' };
      QTY.lastIndex = 0;
      ENUM.lastIndex = 0;
      const qty = String(text).match(QTY);
      const qtyN = qty ? qty.length : 0;
      const enumN = (String(text).match(ENUM) || []).length;
      const n = sents.length;
      // 一个「顿号」≈ 一个枚举项；一个量词短语 ≈ 一个新实体。
      const units = qtyN + enumN;
      const per = units / n;
      // 最密的一句：单独看它有几句的信息量。
      let worst = 0, worstSample = '';
      for (let i = 0; i < sents.length; i += 1) {
        const raw = String(sents[i].raw || '');
        QTY.lastIndex = 0;
        const q = raw.match(QTY);
        const e = raw.split('、').length - 1;
        const u = (q ? q.length : 0) + e;
        if (u > worst) { worst = u; worstSample = raw.slice(0, 36); }
      }
      // 【本版实测真缺陷，与 rx-image-repeat 同型】初版把 minChars 当**前置门槛**套在
      //   所有判据外面：53 字的正文里一句塞了 14 件新事 ⇒ chars < 150 ⇒ 恒 ok。
      //   而**正文越短，单句塞满越刺眼**（读者刚进场就被灌一屏清单）—— 门槛恰好
      //   把它挡在最坏的一面之外。现口径：
      //     · 单句绝对值（worst）过线 ⇒ 不论长短都报；
      //     · 只有「均值刚过线」那一路才看 minChars —— 短回复天然密度高，那是体裁
      //       差异不是缺陷（本台始终只出 watch，不出 alarm 的理由也在这）。
      let band = 'ok';
      if (worst > Number(cfg.worstCap)) band = 'watch';
      else if (chars >= Number(cfg.minChars) && per > Number(cfg.perSentCap)) band = 'watch';
      return {
        band: band,
        reading: {
          chars: chars, sentences: n, qtyPhrases: qtyN, enumerations: enumN,
          units: units, perSentence: Math.round(per * 100) / 100,
          worst: worst, sample: worstSample
        },
        why: '新信息单元 ' + units + ' 个 / ' + n + ' 句（每句 ' + (Math.round(per * 100) / 100) + ' 个），最密一句 ' + worst + ' 个'
      };
    }
  });

  WA.rxInfoDensity = api;
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-info-density.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-info-density 已加载（' + VERSION + '）');
})();
