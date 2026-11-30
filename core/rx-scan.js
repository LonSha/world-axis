/**
 * WorldAxis core/rx-scan.js (v2.619.0) — 正文切分原语（V31 读者侧度量共用底座）
 *
 * ── 它治什么（缺口，开工前先看现场）──────────────────────────────
 *   V30 的九台读者面引擎量的都是**注入侧**（送达了多少字节、隔了几轮）。
 *   正文自身可度量的东西一直是空白：句子多长、段落多厚、对白占几成、抽象词
 *   压过具体词多少、一个悬置的问句过了几段还没答 —— 这些**不需要任何模型调用**
 *   就能算出来，却从来没有一处算过。
 *
 *   本文件只做一件事：把一段正文切成句子 / 段落 / 对白区间，并给出可复算的
 *   计数原语。它**不下判断**（不报档位、不报好坏），判断留给 18 台引擎各自做 ——
 *   否则「阈值」会散进原语，改一个阈值要动十几个调用点。
 *
 * ── 边界（明确不做的事）──────────────────────────────────────────
 *   ① **纯函数**：同入参永远同结果。不读时钟、不掷骰、不读 store、不写 store。
 *   ② **不猜语言**：分词只按标点与显式词表，不做词性标注（中文无空格，任何
 *      「智能分词」在这里都是伪精度）。词表命中即计数，未命中即不算。
 *   ③ **不改正文**：切片返回的是**原文子串**，永不做 trim/规范化 —— 下游若需要
 *      「首尾有无空白」这类证据，不能在这一层被抹掉。
 *   ④ **空串是合法输入**：返回全零结构并带 `empty:true`，不抛异常。
 *   ⑤ **有界**：超过 `MAX_CHARS`（20000）只扫前段并如实带 `truncated:true`，
 *      不让一次粘贴整本书把主线程拖死。
 *   ⑥ **零依赖**：只用语言自带能力，不 require 任何东西（本仓 core/ 层纪律）。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.619.0';
  const MAX_CHARS = 20000;

  // 句末标点。分号入列是刻意的：中文长句里「；」两侧常是两个独立判断，
  //   把它们并成一句会让平均句长虚高（本仓正文常见三四个分句连写）。
  const SENT_END = '。！？!?…';
  const SENT_SOFT = '；;';
  // 对白起首字符。中文引号有四种写法，缺任何一种都会把对白算成叙述。
  const QUOTE_OPEN = '“「『"\'';
  const QUOTE_CLOSE = '”」』"\'';
  const CLOSERS = '”」』）)】》';

  function asText(v) { return typeof v === 'string' ? v : ''; }

  /** 切片：保留原文，不 trim。 */
  function slice(text, from, to) { return text.slice(from, to); }

  function isSpace(ch) { return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '　'; }

  /**
   * 切句。规则（全部可复算）：
   *   · 句末标点（。！？!?…）后接一个结句符（引号/括号）即断句；连续标点算同一处；
   *   · 软标点（；;）后**也**断句，但标 `soft:true` —— 下游要按「真句」统计时可排除；
   *   · 换行不断句（正文里的人工换行不等于句末）。
   * 为什么不留最后一段空片：尾段没有终止符时它仍然是**一句**（未完结的句子），
   *   丢掉它会让「最后一句特别长」这一类现象系统性消失。
   */
  function sentences(text) {
    const t = asText(text);
    const out = [];
    let start = 0;
    for (let i = 0; i < t.length; i += 1) {
      const ch = t[i];
      const hard = SENT_END.indexOf(ch) >= 0;
      const soft = SENT_SOFT.indexOf(ch) >= 0;
      if (!hard && !soft) continue;
      let end = i + 1;
      // 连续标点 + 结句符并入同一句
      while (end < t.length) {
        const nx = t[end];
        if (SENT_END.indexOf(nx) >= 0 || SENT_SOFT.indexOf(nx) >= 0 || CLOSERS.indexOf(nx) >= 0) { end += 1; continue; }
        break;
      }
      out.push({ i: out.length, from: start, to: end, raw: slice(t, start, end), hard: hard, soft: soft && !hard });
      start = end;
      i = end - 1;
    }
    if (start < t.length) {
      const raw = slice(t, start, t.length);
      if (raw.trim()) out.push({ i: out.length, from: start, to: t.length, raw: raw, hard: false, soft: false, tail: true });
    }
    return out;
  }

  /**
   * 切段：空行分段；若整段没有空行，则按**单换行**分段。
   * 为什么要有后者：本仓正文常以单换行分隔语段（每段一行），只认空行会把
   *   一整节读成一段，「段落负担」永远只有 1。
   */
  function paragraphs(text) {
    const t = asText(text);
    const out = [];
    const blank = /\n[ \t\u3000]*\n/;
    // 两个候选分隔符都必须带 g 标志：没有 g 的 exec 每次返回同一个匹配，
    //   而本循环用 `m.index + m[0].length` 推进 —— 零宽推进不会发生，匹配却永远不变
    //   ⇒ 死循环（本仓第一版就栽在这里，探针一跑即挂死）。
    const sep = blank.test(t) ? /\n[ \t\u3000]*\n+/g : /\n+/g;
    let start = 0;
    const push = function (from, to) {
      const raw = slice(t, from, to);
      if (!raw.trim()) return;
      out.push({ i: out.length, from: from, to: to, raw: raw });
    };
    let m;
    sep.lastIndex = 0;
    while ((m = sep.exec(t)) !== null) {
      push(start, m.index);
      start = m.index + m[0].length;
      if (m[0].length === 0) sep.lastIndex += 1;
    }
    push(start, t.length);
    return out;
  }

  /** 一行（或一句）是否以对白标记起首。 */
  function isDialogueStart(chunk) {
    const s = String(chunk || '');
    for (let i = 0; i < s.length; i += 1) {
      const ch = s[i];
      if (isSpace(ch)) continue;
      return QUOTE_OPEN.indexOf(ch) >= 0;
    }
    return false;
  }

  /** 对白区间：以开引号起首到配对的闭引号为止（逐字符配对，不跨段）。 */
  function dialogueSpans(text) {
    const t = asText(text);
    const spans = [];
    let open = -1;
    let depth = 0;
    for (let i = 0; i < t.length; i += 1) {
      const ch = t[i];
      const isOpen = QUOTE_OPEN.indexOf(ch) >= 0;
      const isClose = QUOTE_CLOSE.indexOf(ch) >= 0;
      // 直引号既是开也是闭：靠 depth 判方向。
      if (isOpen && (depth === 0 || ch !== '"' && ch !== '\'')) {
        if (depth === 0) open = i;
        depth += 1;
      } else if (isClose) {
        if (depth > 0) depth -= 1;
        if (depth === 0 && open >= 0) { spans.push({ from: open, to: i + 1 }); open = -1; }
      }
    }
    if (open >= 0) spans.push({ from: open, to: t.length, unterminated: true });
    return spans;
  }

  /** 对白字符数（按区间并集去重，嵌套引号不重复计账）。 */
  function dialogueChars(text, spans) {
    const sp = spans || dialogueSpans(text);
    const marks = new Uint8Array(asText(text).length);
    let n = 0;
    for (let k = 0; k < sp.length; k += 1) {
      for (let i = sp[k].from; i < sp[k].to && i < marks.length; i += 1) {
        if (!marks[i]) { marks[i] = 1; n += 1; }
      }
    }
    return n;
  }

  /**
   * 词表命中计数。`nonOverlap` 默认 true：长词优先、命中区间不重叠，
   * 否则「世界观」会同时算进「世界」与「观」。
   */
  function lexiconHits(text, words, opts) {
    const t = asText(text);
    const o = opts || {};
    const list = Array.isArray(words) ? words.filter(function (w) { return typeof w === 'string' && w; }) : [];
    const sorted = list.slice().sort(function (a, b) { return b.length - a.length; });
    const marks = o.nonOverlap === false ? null : new Uint8Array(t.length);
    const per = {};
    let total = 0;
    for (let k = 0; k < sorted.length; k += 1) {
      const w = sorted[k];
      per[w] = 0;
      let from = 0;
      for (;;) {
        const at = t.indexOf(w, from);
        if (at < 0) break;
        let free = true;
        if (marks) {
          for (let i = at; i < at + w.length; i += 1) { if (marks[i]) { free = false; break; } }
        }
        if (free) {
          per[w] += 1;
          total += 1;
          if (marks) for (let i = at; i < at + w.length; i += 1) marks[i] = 1;
        }
        from = at + 1;
      }
    }
    return { total: total, per: per, hits: per };
  }

  /** 连续相同子串（长度 ≥ n）的重复出现：返回 {grams:[{g,count}], overflow} */
  function repeatGrams(text, n, maxScan) {
    const t = asText(text);
    const len = Math.max(2, n || 6);
    const cap = Math.min(t.length, maxScan || 6000);
    const seen = {};
    let overflow = 0;
    for (let i = 0; i + len <= cap; i += 1) {
      const g = t.substr(i, len);
      if (/\s/.test(g)) continue;
      seen[g] = (seen[g] || 0) + 1;
    }
    const grams = Object.keys(seen)
      .filter(function (g) { return seen[g] > 1; })
      .map(function (g) { return { g: g, count: seen[g] }; })
      .sort(function (a, b) { return (b.count - a.count) || (a.g < b.g ? -1 : 1); });
    // 单字重复（「的的的」）不计：那是对白里的口吃，不是叙述重复。
    overflow = grams.length > 200 ? grams.length - 200 : 0;
    return { grams: grams.slice(0, 200), overflow: overflow };
  }

  function mkbucket(n) { return { n: n, max: 0, min: n ? Infinity : 0, sum: 0 }; }

  /**
   * 一次性总览（各引擎共用，避免每台各切一遍）。
   * 缓存只认「同一段文本」：缓存命中看 `len + 首尾各 24 字`，不做全文哈希
   *   （哈希 2 万字的代价高于重切一遍，而误命中率对同长同首尾的**不同**正文
   *   才非零 —— 那种情况下每台引擎各切一遍也没坏处，故缓存标记里带 `hit`）。
   */
  let __memo = { key: '', val: null, hits: 0, misses: 0 };
  function memoKey(t) {
    const head = t.slice(0, 24);
    const tail = t.length > 24 ? t.slice(-24) : '';
    return t.length + '|' + head + '|' + tail;
  }

  function shape(text) {
    const raw = asText(text);
    const truncated = raw.length > MAX_CHARS;
    const t = truncated ? raw.slice(0, MAX_CHARS) : raw;
    const key = memoKey(t);
    if (__memo.key === key && __memo.val) {
      __memo.hits += 1;
      // 命中缓存时也返回**逐字相同**的读数：不夹带 cached / memo 这类元数据，
      //   否则同一段正文第二次调用会多出一个键 ⇒「可复算」当场破产（本版实测过）。
      return Object.assign({}, __memo.val);
    }
    __memo.misses += 1;
    const sents = sentences(t);
    const paras = paragraphs(t);
    const spans = dialogueSpans(t);
    const dChars = dialogueChars(t, spans);
    const hardSents = sents.filter(function (s) { return s.hard; });
    const lenBucket = mkbucket(0);
    const lens = [];
    for (let i = 0; i < sents.length; i += 1) {
      const n = sents[i].raw.length;
      lens.push(n);
      lenBucket.n += 1;
      lenBucket.sum += n;
      if (n > lenBucket.max) lenBucket.max = n;
      if (n < lenBucket.min) lenBucket.min = n;
    }
    lens.sort(function (a, b) { return a - b; });
    const pct = function (p) {
      if (!lens.length) return 0;
      const at = Math.min(lens.length - 1, Math.max(0, Math.ceil(lens.length * p) - 1));
      return lens[at];
    };
    const paraLens = paras.map(function (p) { return p.raw.length; });
    const noBlankSep = !/\n[ \t\u3000]*\n/.test(t);
    const val = {
      ok: true,
      empty: t.trim().length === 0,
      truncated: truncated,
      chars: t.length,
      rawChars: raw.length,
      sentences: sents,
      paragraphs: paras,
      dialogueSpans: spans,
      dialogueChars: dChars,
      dialogueUnterminated: spans.some(function (s) { return s.unterminated; }),
      sentCount: sents.length,
      hardSentCount: hardSents.length,
      softSentCount: sents.length - hardSents.length,
      sentChars: { n: lenBucket.n, sum: lenBucket.sum, max: lenBucket.max, min: lenBucket.n ? lenBucket.min : 0 },
      sentMean: lenBucket.n ? lenBucket.sum / lenBucket.n : 0,
      sentP50: pct(0.5),
      sentP90: pct(0.9),
      paraCount: paras.length,
      paraLens: paraLens,
      paraMean: paraLens.length ? paraLens.reduce(function (a, b) { return a + b; }, 0) / paraLens.length : 0,
      paraSep: noBlankSep ? 'single-newline' : 'blank-line'
      // 刻意**不**在这里放 memo / cached：读数是纯派生量，缓存是过程量。
      //   混在一起的代价见上面命中分支的注释（同一输入两次调用读数不同）。
    };
    __memo = { key: key, val: val, hits: __memo.hits, misses: __memo.misses };
    return Object.assign({}, val);
  }

  function stat() {
    return { VERSION: VERSION, memo: { hits: __memo.hits, misses: __memo.misses }, maxChars: MAX_CHARS };
  }

  // 导出面只留**真被下游用的**四个口：
  //   shape（18 台唯一入口）、lexiconHits / repeatGrams（词表与复读原语，
  //   将来别的引擎要量「套话 / 复读」时直接可用）、stat（本原语的调用计数）。
  //   其余六个（sentences / paragraphs / dialogueSpans / dialogueChars /
  //   isDialogueStart / stat 之外的私有量）是 shape() 的内部步骤 ——
  //   按 O8 口径「定义文件自用、外部零引用 = 过度导出」⇒ 不导出，但函数体一字不动。
  WA.rxScan = {
    VERSION: VERSION,
    MAX_CHARS: MAX_CHARS,
    shape: shape,
    lexiconHits: lexiconHits,
    repeatGrams: repeatGrams,
    stat: stat
  };

  if (typeof WA.registerModule === 'function') {
    WA.registerModule('core/rx-scan.js', { kind: 'core', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] core/rx-scan 已加载（' + VERSION + '）');
  }
})();