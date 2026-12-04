/**
 * WorldAxis ui/pages/player-know-page.js — 玩家「所知」页（v2.629.0，R314）
 *
 * ── 它治什么（现场量法）──────────────────────────────────────────────
 *   世界里有整整一层在管「你**知道**了什么、又**以为**自己知道什么」，而玩家一次都够不到：
 *     · `engines/dormant-ladder.js`（六态阶梯：未闻 / 听闻 / 未确认 / 已介入 / 已错过 / 已了结）
 *       —— 它把「玩家可知的暗线与伏笔走到哪一步」投影出来，`view()` 就是那个读口；
 *       `ui/` 对 `dormantLadder` 的引用数为 0。
 *     · `engines/misbelief.js`（误信账）—— `view({id})` 给出某人手上**未被纠正**的错误判断，
 *       含 `confidence` 与 `truth`（known-true / known-false / unknown）；
 *       `ui/` 对 `misbelief` 的引用数同样为 0（只有面板诊断节读过）。
 *   于是「你听说了三件事、其中两件你还信错了」与「你什么都不知道」在玩家眼里长得一样。
 *   与 R310（身家页）/ R311（行动面）/ R312（待办面）/ R313（存档面）同型：
 *   引擎建好了、开发者面能看、玩家面零入口。
 *
 * ── 本页做两件事，且只做这两件 ─────────────────────────────────────
 *   ① 暗线阶梯：`dormantLadder.view()` 的 items（标题 / 阶梯态 / 来路 / 属于哪种线），
 *      以及「这一轮注入单提了几条」的**名额读数**（`block`）。
 *   ② 我以为的：`misbelief.view({id: 玩家名})` 的未纠正条目（说法 / 有多信 / 与真相的关系）。
 *
 * ── 四件承重的事（每一件都有判据咬）────────────────────────────────
 *   ① **「引擎不在场」≠「你没有线」**：两层各自缺席各自点名引擎文件名，
 *      绝不肯渲染成「没有内容」。三层口径分开：未装载 / 被关掉（enabled=false）/
 *      在场但返回 0 条 —— 三句话不同，处置也不同。
 *   ② **`null` 与 `0` 不许混成一个读数**：`view().block === null` 说的是「本进程还没构建过
 *      注入单」，`picked: 0` 说的是「构建过、这一轮一条都没提」。前者是没发生，后者是发生了。
 *      这是引擎 v2.556.0 专门在 `stat()` 里写明的纪律，本页照抄不重算。
 *   ③ **拿不到你的名字时不许猜**：`misbelief.view` 按人取账。若 `name1` 取不到，
 *      本页明说「拿不到你的名字」，而不是拿一个空 id 去查、再把 `actor-missing`
 *      渲染成「你没有误信」——那两句是完全不同的处境。
 *   ④ **渲染零写**：page() 只调 `view()`（两个读口），不碰 store、不落盘、不改设置、零控件。
 *
 * ── 这一版刻意不做（如实登记，不是漏）──────────────────────────────
 *   · 契约共知（`sharedAwareness`）：它的读口是 `viewPact(pactId, who)` / `coordination(pactId)`，
 *     **都要一个 pact id**，而引擎没有「列出所有契约」的导出 —— 要让玩家用，得先有一个
 *     id 清单来源（store 的键面属于实现细节，本页不去翻）。宁可这一版不显示，
 *     也不在页里编一个「我猜是这些 id」的入口。
 *   · 阶梯态的**改**（`dormantLadder.mark`）：那是叙事侧的事（谁在哪一刻知道了什么），
 *     玩家不该自己把一条线标成「已了结」。本页只读。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const SIDE_LABEL = { current: '暗线', seed: '埋下的线', foreshadow: '伏笔' };
  const TRUTH_LABEL = {
    'known-false': '已知是假的',
    'known-true': '已证实',
    unknown: '还没证实'
  };
  function sideName(v) {
    const k = String(v == null ? '' : v);
    return SIDE_LABEL[k] || k || '（没标来路）';
  }
  function truthName(v) {
    const k = String(v == null ? '' : v);
    return TRUTH_LABEL[k] || k;
  }
  function stampText(at) {
    const n = Number(at);
    if (!isFinite(n) || n <= 0) return '';
    try {
      const d = new Date(n);
      const p = function (x) { return (x < 10 ? '0' : '') + x; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    } catch (e) { return ''; }
  }
  /** 玩家名：拿不到就是拿不到（返回空串），由页面如实说明，绝不编一个。 */
  function playerName() {
    try {
      const c = WA.compat && typeof WA.compat.context === 'function' ? WA.compat.context() : null;
      const n = c && c.name1 ? String(c.name1).trim() : '';
      return n;
    } catch (e) { return ''; }
  }
  /**
   * 读一层引擎的「缺席」形态，返回统一的 {} 或 { absent: 说明 }。
   * 刻意只认两件事：命名空间在不在、读口是不是函数 —— 不猜引擎内部状态。
   */
  function absenceOf(nsName, file, needFns) {
    const ns = WA[nsName];
    if (!ns) return { absent: '`' + file + '` 未装载' };
    const miss = needFns.filter(function (f) { return typeof ns[f] !== 'function'; });
    if (miss.length) {
      return { absent: '`' + file + '` 在场但缺少 ' + miss.join(' / ') + '（装载面残缺）' };
    }
    return null;
  }
  function page(s, ctx) {
    ctx = ctx || {};
    if (typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<div class="wj-empty">「所知」这一页缺注入符号（esc / sec / empty 由 ui/journal.js 提供）'
        + ' —— 这是接线缺口，不是你知道得少。</div>';
    }
    const esc = ctx.esc, sec = ctx.sec, empty = ctx.empty;
    let html = '';

    // ── ① 暗线阶梯 ──────────────────────────────────────────────────
    const a1 = absenceOf('dormantLadder', 'engines/dormant-ladder.js', ['view']);
    if (a1) {
      html += sec('你知道的线', empty('「暗线阶梯」这一层缺席：' + a1.absent
        + ' —— 这不是你什么都不知道，是接线缺口。'));
    } else {
      let v = null, err = '';
      try { v = WA.dormantLadder.view(); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
      if (err) {
        html += sec('你知道的线', empty('「暗线阶梯」读不出来（' + esc(err) + '）—— 这是读不出来，不是没有线。'));
      } else if (!v || typeof v !== 'object') {
        html += sec('你知道的线', empty('「暗线阶梯」没有返回值 —— 这是读不出来，不是没有线。'));
      } else if (v.enabled === false) {
        // 被关掉 ≠ 没有线：这一层关着时，本页不能替它说「你没听说什么」。
        html += sec('你知道的线', empty('「暗线阶梯」这一层在设置里被关掉了（enabled = false）'
          + ' —— 关掉不等于你没有线，只是它不再投影。'));
      } else {
        const items = Array.isArray(v.items) ? v.items : [];
        // 名额读数：null（从没构建过）与 picked:0（构建过、一条没提）分开说。
        const b = v.block && typeof v.block === 'object' ? v.block : null;
        let quota = '';
        if (!b) {
          quota = '这一轮还没有构建过注入单（不是「提了 0 条」）。';
        } else {
          const cand = Number(b.candidates || 0), pick = Number(b.picked || 0), q = Number(b.quota || 0);
          quota = '本轮的注入单：候选 ' + cand + ' 条，名额 ' + q + ' 条，实际提了 ' + pick + ' 条'
            + (cand > pick ? '（名额不够，深的那几条优先）' : '');
        }
        const rows = items.map(function (x) {
          if (!x || typeof x !== 'object') return '';
          const title = String(x.title || x.id || '（没标题的线）');
          const meta = [sideName(x.side), String(x.how || '')];
          const ts = stampText(x.at);
          if (ts) meta.push(ts);
          return '<li><span class="wj-tag">' + esc(String(x.state || '未闻')) + '</span>'
            + '<b>' + esc(title) + '</b>'
            + '<span>' + esc(meta.filter(Boolean).join(' · ')) + '</span></li>';
        }).join('');
        html += sec('你知道的线（' + items.length + '）',
          (rows ? '<ul class="wj-list wj-know">' + rows + '</ul>' : empty('引擎在场，但没有你能看见的暗线。'))
          + '<p class="wj-hint">' + esc(quota) + '</p>');
      }
    }

    // ── ② 我以为的 ──────────────────────────────────────────────────
    const a2 = absenceOf('misbelief', 'engines/misbelief.js', ['view']);
    if (a2) {
      html += sec('你以为的', empty('「误信账」这一层缺席：' + a2.absent
        + ' —— 这不是你判断都对，是接线缺口。'));
    } else {
      const me = playerName();
      if (!me) {
        html += sec('你以为的', empty('拿不到你的名字（宿主上下文里没有 name1）'
          + ' —— 误信账是按人取的，没有名字就查不了；这既不是「你没有误信」，也不是「都查清了」。'));
      } else {
        let mv = null, merr = '';
        try { mv = WA.misbelief.view({ id: me }); } catch (e) { merr = String((e && (e.message || e)) || 'unknown'); }
        if (merr) {
          html += sec('你以为的', empty('「误信账」读不出来（' + esc(merr) + '）—— 这是读不出来，不是你没有误信。'));
        } else if (!mv || typeof mv !== 'object' || mv.ok !== true) {
          // actor-missing 等拒收码原样念：它说的是「这一层里没有你的记录」，不是「你没有误信」。
          const why = mv && mv.reason ? String(mv.reason) : 'no-return';
          html += sec('你以为的', empty('「误信账」没有给出你的条目（reason: ' + esc(why) + '）'
            + ' —— 引擎按人说事，这条拒收码说的是「没记过你」，不是「你想的都对」。'));
        } else {
          const all = Array.isArray(mv.beliefs) ? mv.beliefs : [];
          const live = all.filter(function (x) { return x && !x.corrected; });
          const wrong = Number(mv.wrong || 0);
          const rows = live.map(function (x) {
            const about = x.about ? String(x.about) : '';
            const belief = String(x.belief || '');
            const conf = Number(x.confidence);
            const meta = [truthName(x.truth)];
            if (isFinite(conf)) meta.push('信 ' + Math.round(conf) + '%');
            if (about) meta.push('关于「' + about + '」');
            return '<li><b>' + esc(belief) + '</b><span>' + esc(meta.filter(Boolean).join(' · ')) + '</span></li>';
          }).join('');
          html += sec('你以为的（' + live.length + '）',
            (rows ? '<ul class="wj-list wj-know">' + rows + '</ul>'
              : empty('引擎在场，也没有你还没纠正的判断。'))
            + '<p class="wj-hint">其中 ' + esc(String(wrong)) + ' 条已被证实是错的'
            + '（错的只剩还没被纠正的才会列在上面）。</p>');
        }
      }
    }

    // ── 这一页不做什么 ──────────────────────────────────────────────
    html += '<p class="wj-hint">这一页只把「你知道什么、你以为什么」摆出来，'
      + '不替你改：一条线走到哪一步、一个判断对不对，都是世界里发生的事，不是按钮。</p>';
    return html;
  }
  WA.playerKnowPage = { VERSION: '2.629.0', page: page };
})();