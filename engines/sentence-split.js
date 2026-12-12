/**
 * WorldAxis engines/sentence-split.js (v2.656.0) — 引号平衡感知切句
 *
 * ── 治的缺口（现场实测）────────────────────────────────────────────────
 *  `engines/canon.js` 的 `splitSentences` 是一条只看终止符的正则循环，不看引号。
 *  于是 `他说：「别走。」然后转身。` 被切成 `他说：「别走。` / `」然后转身。` 两片 ——
 *  引号被劈开，后半片以 `」` 开头。做「段/点」统计时这点误差看不出来；但一旦下游
 *  要**按句改写文本**（知情遮罩、替换、逐句裁决），劈在引号里就意味着一句台词被
 *  拆成两半、遮掉半句留半句。本仓的判据纪律是「判据的输入面必须与结论面同宽」：
 *  判据按句，就得先有**真的句**。
 *
 * ── 五条否定式边界（缺一条这一层就白做）───────────────────────────────
 *  ① **引号内不断句**：`「」『』“”‘’《》（）【】` 内出现的 `。！？；…` 一律不是句末。
 *     嵌套（`「他说：“走。”」`）按栈处理，内层闭合后外层才算外侧。
 *  ② **跨行强制收束**：换行**永远**是断点，并顺手清空引号栈 ——
 *     未闭合引号跨行接着吞，会把后面整块正文并成一句（实测：一段没收尾的引号
 *     能吞掉后面两千字，遮罩于是只遮第一句、放过后面全部）。这是**有意的失真**：
 *     宁可多断一句，不可少断一句。被强制的开引号如实记进 `forced`，不假装正常闭合。
 *  ③ **`<` 不当引号**：注入块用 `<world_axis_state>` 这类标签，标签不闭合是常态。
 *     把 `<` 当开引号，整块注入文本会变成「从未闭合」⇒ 永不断句 ⇒ 遮罩失效。
 *  ④ **错位闭引号不弹栈**：只认栈顶。弹了会把后面的引号层级全算错，且把
 *     「闭引号没有开引号」这条坏数据静默修好，坏数据再也查不出来（记进 `stray`）。
 *  ⑤ **未闭合如实报**：扫到文末栈非空时 `unclosed: true` 并给出**开引号位置**；
 *     不静默补一个闭合符（补了之后「作者没写完」与「本来就闭合」就同形了）。
 *
 * ── 可断言口径（本模块唯一的硬承诺）──────────────────────────────────
 *  `pieces.map(p => p.text).join('') === text` **恒成立**（不 trim、不复写、不补标点；
 *  唯一例外是调用方显式传 `trim:true`）。`start/end` 是原串 UTF-16 下标，
 *  所以任何按片改写都能精确回填，不需要按内容搜索。
 *
 * ── 与既有模块的分工（不读写对方）──────────────────────────────────────
 *   · `engines/canon.js` 的 `splitSentences` 是**统计口径**，本模块不动它一行：
 *     把它的正则换成引号感知会改变段/点基线（那一片有多把读数锁钉着），
 *     而本模块要的只是「遮罩用的句子边界」——两件事不共用同一个出口。
 *   · 本模块零 IO、零设置、零副作用、零 console：只吃字符串，只吐边界。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.656.0';

  /** 成对引号。**刻意不含 `<` / ASCII 双引号**（见边界 ③）。 */
  const PAIRS = Object.freeze({
    '「': '」', '『': '』', '“': '”', '‘': '’', '《': '》', '（': '）', '【': '】'
  });
  const CLOSERS = Object.freeze((function () {
    const s = {};
    Object.keys(PAIRS).forEach(function (k) { s[PAIRS[k]] = k; });
    return s;
  })());
  const DEFAULT_TERMINATORS = Object.freeze(['。', '！', '？', '；', '…']);
  const MAX_PIECES = 8000;

  /**
   * 终止符归一。**显式空数组 = 禁用终止符**（只按换行断），不再是「回落默认」——
   * 回落过一次的后果是 `isBalanced()` 变成「按句断但句子由默认终止符决定」，
   * 于是「括号是否闭合」这个问题的答案暗含了另一个开关，读数不可复算。
   */
  function normTerminators(opts) {
    if (opts && Array.isArray(opts.terminators)) {
      const out = [];
      opts.terminators.forEach(function (x) { const s = String(x); if (s) out.push(s); });
      return out;
    }
    return DEFAULT_TERMINATORS.slice();
  }

  /**
   * 切句。返回 `{ ok, pieces, unclosed, unclosedAt, forced, stray, reason?, rest? }`。
   * @param {String} text
   * @param {Object} [opts]
   *   terminators: 终止符数组（显式 `[]` = 禁用）
   *   trim:       丢弃纯空白片（默认 false；开了之后 join 不再恒等于原串）
   *   closeBreaks: 外层引号刚闭合处也断句（默认 false。默认口径下
   *                `他说：「别走。」然后转身。` 仍是**一整片**：台词内的句号不是句末，
   *                真正的句末只有叙事末尾那个；要拿到「台词一片 + 叙事一片」得显式开启）
   */
  function split(text, opts) {
    const src = String(text === null || text === undefined ? '' : text);
    if (!src) return { ok: true, pieces: [], unclosed: false, unclosedAt: null, forced: [], stray: [] };
    const terms = normTerminators(opts);
    const dropBlank = !!(opts && opts.trim === true);
    const closeBreaks = !!(opts && opts.closeBreaks === true);
    const pieces = [];
    const stack = [];      // [{ open, close, at }]：开引号字符 / 期待闭引号 / 原串下标
    const forced = [];     // 换行时被强制收束的开引号（如实记录，不当作正常闭合）
    const stray = [];      // 无开引号的闭引号位置
    let bufStart = 0;
    let i = 0;
    const push = function (end) {
      if (!(end > bufStart)) return;
      const piece = src.slice(bufStart, end);
      if (!dropBlank || piece.trim()) pieces.push({ text: piece, start: bufStart, end: end });
      bufStart = end;
    };
    while (i < src.length) {
      const ch = src[i];
      // 边界 ②：换行强制收束，并清空引号栈
      if (ch === '\n') {
        while (stack.length) {
          const o = stack.pop();
          forced.push({ open: o.open, at: o.at, end: i });
        }
        push(i + 1);
        i += 1;
        continue;
      }
      if (PAIRS[ch]) { stack.push({ open: ch, close: PAIRS[ch], at: i }); i += 1; continue; }
      if (CLOSERS[ch]) {
        // 边界 ④：只认栈顶；错位的闭引号不弹栈，只记录
        if (stack.length && stack[stack.length - 1].close === ch) {
          stack.pop();
          // 可选细切：外层（栈已空）引号刚闭合处即断。只对**真闭合**生效，
          // 孤儿闭引号不产生断点（原来那种写法会把 `」` 开头的残片也切出来）
          if (closeBreaks && !stack.length) {
            push(i + 1);
            i += 1;
            continue;
          }
        } else {
          stray.push({ ch: ch, at: i });
        }
        i += 1;
        continue;
      }
      if (!stack.length && terms.indexOf(ch) >= 0) {
        // 终止符连同**紧随的**同类终止符一起收（`……` / `？！` 不拆成两片）
        let j = i + 1;
        while (j < src.length && terms.indexOf(src[j]) >= 0) j += 1;
        push(j);
        i = j;
        // 防御：单片数超上限时不再按句切（返回已切部分 + 剩余原文，不假装配齐）
        if (pieces.length >= MAX_PIECES) {
          return {
            ok: false, reason: 'too-many-pieces', pieces: pieces,
            unclosed: stack.length > 0,
            unclosedAt: stack.length ? { depth: stack.length, open: stack.map(function (o) { return o.open; }).join(''), at: stack.map(function (o) { return o.at; }) } : null,
            forced: forced, stray: stray, rest: src.slice(bufStart)
          };
        }
        continue;
      }
      i += 1;
    }
    if (bufStart < src.length) push(src.length);
    return {
      ok: true,
      pieces: pieces,
      unclosed: stack.length > 0,
      unclosedAt: stack.length
        ? { depth: stack.length, open: stack.map(function (o) { return o.open; }).join(''), at: stack.map(function (o) { return o.at; }) }
        : null,
      forced: forced,
      stray: stray
    };
  }

  /** 括号是否闭合。只按换行断（`terminators: []` 显式禁用终止符），只问栈空不空。 */
  function isBalanced(text) {
    const r = split(text, { terminators: [] });
    return r.unclosed === false;
  }

  /** 诊断：句子边界的一眼读数（tool-diag / 专锁消费）。 */
  function probe(text) {
    const src = String(text === null || text === undefined ? '' : text);
    const r = split(src, {});
    return {
      chars: src.length,
      pieces: r.pieces.length,
      longest: r.pieces.reduce(function (m, p) { return Math.max(m, p.text.length); }, 0),
      unclosed: r.unclosed,
      unclosedOpen: r.unclosedAt ? r.unclosedAt.open : null,
      forced: r.forced.length,
      stray: r.stray.length,
      verbatim: r.pieces.map(function (p) { return p.text; }).join('') === src
    };
  }

  WA.sentenceSplit = {
    VERSION: VERSION,
    PAIRS: PAIRS,
    TERMINATORS: DEFAULT_TERMINATORS.slice(),
    split: split,
    isBalanced: isBalanced,
    probe: probe
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/sentence-split.js', { kind: 'engine', ver: VERSION });
  }
})();
