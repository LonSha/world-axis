/**
 * WorldAxis engines/quote-evidence.js (v2.665.0) — R366-3 逐字引用证据
 *
 * ── 它治什么（缺口，开工前先看现场）──────────────────────────
 *   全仓 `逐字引用` **0 命中**。于是「他这一轮表达了这个念头」只是**模型的自述**：
 *   它可以把两段不相干的原文拼起来、把标点改掉、用省略号把中间删掉，读者无从核对。
 *   缝合来源 PENDULUM v1.4.3 的 q 协议（原文口径）：所有申报（表达 / 事实 / 消退）
 *   必须逐字复制原文 8–60 字，**不拼接、不改标点、不自加省略号**。
 *   本模块把这条纪律变成**机器可判**的一件事：q 必须是某一侧原文的连续切片。
 *
 * ── 机制（一句说完）────────────────────────────────────
 *   `check({claims, publicText, userText})` 逐条判：
 *     · express / fact 只能取自**正文**（publicText）；
 *     · void（消退证据）可取正文，也可取玩家原文（userText）；
 *     · 4 字以下直接拒；60 字以上**只警告不拒**（长引用仍是原文）；400 字以上拒。
 *   返回 `accepted` / `rejected` / `counts`，`buildBlock()` 把拒收项翻成下一轮提示。
 *
 * ── 否定式边界（每条都有判据咬）──────────────────────────
 *   ① **不做模糊匹配**：只认 `indexOf === 0` 以上的连续切片；不归一化空白、不改标点。
 *   ② **不替模型改 q**：没有 trim 后回写、没有「最像的一段」搜索 —— 只报拒收原因。
 *   ③ **越界来源判红**：fact / express 引玩家原文 ⇒ 拒（负控制）。
 *   ④ **空引用不是通过**：空串 / 非字符串 / 纯空白 一律拒。
 *   ⑤ 纯函数：不改 claims、不读时钟、不写 store、不掷骰。
 *
 * ── 导出面 ──────────────────────────────────────────
 *   VERSION / MIN / SOFT_MAX / HARD_MAX / trim / check / buildBlock / stat / reset
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.665.0';
  const MIN = 4, SOFT_MAX = 60, HARD_MAX = 400, BOX_CAP = 200;
  const KINDS = ['express', 'fact', 'void'];
  const stats = { calls: 0, accepted: 0, rejected: 0, byCode: {}, reset: 0 };
  // v2.666.0（R367）：消费点的内存槽（不写 store）。无驱动 ⇒ 空串。
  let lastCheck = null;
  function remember(res) { lastCheck = res || null; return lastCheck; }
  function last() { return lastCheck; }

  function trim(items) {
    const ks = Object.keys(items || {});
    if (ks.length <= BOX_CAP) return 0;
    const sorted = ks.map(function (k) {
      const it = items[k] || {};
      return { k: k, at: (typeof it.at === 'number' ? it.at : 0) };
    }).sort(function (a, b) { return a.at - b.at; });
    const drop = sorted.slice(0, ks.length - BOX_CAP);
    for (let i = 0; i < drop.length; i++) delete items[drop[i].k];
    return drop.length;
  }

  function bad(i, kind, quote, code, why) {
    stats.rejected += 1;
    stats.byCode[code] = (stats.byCode[code] || 0) + 1;
    return { index: i, kind: kind, quote: quote, code: code, why: why };
  }

  function check(input) {
    input = input || {};
    stats.calls += 1;
    const pub = input.publicText == null ? '' : String(input.publicText);
    const usr = input.userText == null ? '' : String(input.userText);
    const claims = Array.isArray(input.claims) ? input.claims : [];
    const accepted = [], rejected = [];
    for (let i = 0; i < claims.length; i++) {
      const c = claims[i] || {};
      const kind = c.kind;
      const q = c.quote;
      if (KINDS.indexOf(kind) < 0) { rejected.push(bad(i, kind, q, 'bad-kind', 'kind 不是 express / fact / void')); continue; }
      if (typeof q !== 'string') { rejected.push(bad(i, kind, q, 'bad-quote', 'q 不是字符串')); continue; }
      if (q.trim() === '') { rejected.push(bad(i, kind, q, 'empty', 'q 是空的')); continue; }
      const len = Array.from(q).length;
      if (len < MIN) { rejected.push(bad(i, kind, q, 'too-short', 'q 至少 ' + MIN + ' 字')); continue; }
      if (len > HARD_MAX) { rejected.push(bad(i, kind, q, 'too-long', 'q 超过 ' + HARD_MAX + ' 字（不是引用，是复述整段）')); continue; }
      const src = kind === 'void' ? [pub, usr] : [pub];
      let from = null;
      for (let j = 0; j < src.length; j++) {
        if (src[j] && src[j].indexOf(q) >= 0) { from = j === 0 ? 'assistant' : 'user'; break; }
      }
      if (!from) {
        // 给拒收一个**可操作**的理由：省略号 / 首尾空白 / 已经不是原文。
        if (q.indexOf('…') >= 0 || q.indexOf('...') >= 0) {
          rejected.push(bad(i, kind, q, 'ellipsis', '原文里没有这个省略号：不拼接、不省略'));
        } else if (pub.indexOf(q.trim()) >= 0 || usr.indexOf(q.trim()) >= 0) {
          rejected.push(bad(i, kind, q, 'edge-space', '首尾空白与原文不一致（逐字复制包含空白）'));
        } else {
          rejected.push(bad(i, kind, q, 'not-found', '不是任何一侧原文的连续切片'));
        }
        continue;
      }
      stats.accepted += 1;
      accepted.push({
        index: i, kind: kind, quote: q, source: from,
        long: len > SOFT_MAX, length: len
      });
    }
    return {
      ok: rejected.length === 0,
      accepted: accepted, rejected: rejected,
      counts: {
        total: claims.length, accepted: accepted.length,
        rejected: rejected.length, long: accepted.filter(function (x) { return x.long; }).length
      }
    };
  }

  /** 下一轮提示。全绿时返回空串（不占 token）。 */
  function buildBlock(res) {
    if (res === undefined) res = lastCheck;
    const bads = (res && res.rejected) || [];
    if (!bads.length) return '';
    const list = bads.slice(0, 6).map(function (x) {
      const q = typeof x.quote === 'string' ? x.quote.replace(/\s+/g, ' ').slice(0, 24) : '(非字符串)';
      return '#' + (x.index + 1) + ' ' + x.kind + '/' + x.code + '「' + q + '」';
    }).join('；');
    return '\n【引用核对】本轮 ' + bads.length + ' 条申报的 q 不是原文连续片段（' + list + '）。'
      + '请重新生成该楼：q 必须逐字复制能独立说明该事件的最短连续原文，'
      + '不拼接、不改标点、不自加省略号；express / fact 只能取公开正文，void 可取玩家原文。';
  }

  function stat() {
    return {
      ok: true, ns: 'quoteEvidence', version: VERSION,
      min: MIN, softMax: SOFT_MAX, hardMax: HARD_MAX,
      calls: stats.calls, accepted: stats.accepted, rejected: stats.rejected,
      byCode: Object.assign({}, stats.byCode)
    };
  }
  function reset() {
    stats.calls = 0; stats.accepted = 0; stats.rejected = 0;
    stats.byCode = {}; stats.reset += 1;
    return { ok: true };
  }

  WA.quoteEvidence = {
    VERSION: VERSION, MIN: MIN, SOFT_MAX: SOFT_MAX, HARD_MAX: HARD_MAX,
    trim: trim, check: check, buildBlock: buildBlock, stat: stat, reset: reset,
    remember: remember, last: last
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/quote-evidence.js', { kind: 'engine', ver: VERSION });
  }
})();