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
 *   · 契约共知（`sharedAwareness`）的**按 id 查询**仍然不做：它的读口是 `viewPact(pactId, who)` /
 *     `coordination(pactId)`，都要一个 pact id，而引擎没有「列出所有契约」的导出。
 *     但 v2.651.0（OPV38-04）起，**人×事实这一维**改由 `knowledgeMap.sheet()` 给出
 *     （第四节「谁知道什么」）—— 那张表本来就不需要 pact id。按 id 看某一份约定的
 *     修订与确认，仍留给工具页；本页不编一个「我猜是这些 id」的入口。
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
  /** 读一层引擎；读崩了也返回 fallback（一层崩不许把整页带黑）。 */
  function tryCall(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }
  /** 把磨损给出的泛称拼成一句：某个人 · 某个地方 · 那阵子 · 一些。 */
  function blurText(b) {
    if (!b || typeof b !== 'object') return '记不清';
    return [b.who, b.where, b.when, b.count].filter(Boolean).join(' · ');
  }
  /** 清晰档念得出具体的人 / 地方 / 时间 / 数目 —— 与「记不清」形成对照。 */
  function detailText(d) {
    if (!d || typeof d !== 'object') return '';
    const parts = [d.who, d.where, d.when];
    if (d.count != null && d.count !== '') parts.push(String(d.count) + ' 个');
    return parts.filter(Boolean).join(' · ');
  }
  /**
   * ③ 我知道什么（v2.648.0 · OPV37-06）。
   *   它治的缺口：记忆在引擎里有层级（memory-tiers）、有磨损（memory-wear）、有传染
   *   （meme-contagion）、还有被自己编过的风险（psyche-dissociation），而玩家一次都看不到 ——
   *   于是「我记不清了」「我没听说过」「我记的是假的」在页面上长得一样。
   *
   *   四条承重的纪律：
   *     ① **空层也要念**：三层都列出来，条数为 0 的那层也列 —— 「这层还没结出东西」
   *        和「这层不存在」不是一回事。
   *     ② **淡了就说「记不清」**：磨损档 >= 1 时明写「细节记不清」并把泛称念出来，
   *        **不许留空**（留空等于让玩家以为细节还在，只是没显示）。
   *     ③ **「记不清」与「被改写」分开说**：前者是记忆淡了，后者是解离把记忆编成了别的；
   *        两句必须不同，处置也不同。
   *     ④ **渲染零写**：只调 view / list / read，不调 knot / sink / remember / wear /
   *        seed / spread / correct / triggerTraumaShock，不碰 store。
   */
  function memoryBlock(ctx) {
    const esc = ctx.esc, sec = ctx.sec, empty = ctx.empty;
    const me = playerName();
    let html = '';

    const a1 = absenceOf('memoryTiers', 'engines/memory-tiers.js', ['view']);
    if (a1) {
      html += sec('我知道什么 · 记忆分几层', empty('「记忆分层」这一层缺席：' + a1.absent
        + ' —— 这不是你什么都没记住，是接线缺口。'));
    } else {
      const tv = tryCall(function () { return WA.memoryTiers.view(); }, null);
      if (!tv || typeof tv !== 'object') {
        html += sec('我知道什么 · 记忆分几层', empty('「记忆分层」没有返回值 —— 这是读不出来，不是没有记忆。'));
      } else if (tv.enabled === false) {
        html += sec('我知道什么 · 记忆分几层', empty('「记忆分层」在设置里被关掉了（enabled = false）'
          + ' —— 关掉不等于你没有记忆，只是它不再分层。'));
      } else {
        const order = ['shallow', 'middle', 'deep'];
        const label = tv.tierLabel || {}, counts = tv.counts || {};
        const rows = order.map(function (t) {
          return '<li><span class="wj-tag">' + esc(String(label[t] || t)) + '</span>'
            + '<b>' + esc(String(counts[t] || 0)) + ' 条</b></li>';
        }).join('');
        html += sec('我知道什么 · 记忆分几层', '<ul class="wj-list wj-know">' + rows + '</ul>'
          + '<p class="wj-hint">三层都念，空的层也念 —— 「这一层还没结出东西」'
          + '和「这一层不存在」不是一回事。</p>');
      }
    }

    const a2 = absenceOf('memoryWear', 'engines/memory-wear.js', ['list']);
    if (a2) {
      html += sec('我知道什么 · 记忆会淡', empty('「记忆磨损」这一层缺席：' + a2.absent
        + ' —— 这不是你记性好，是接线缺口。'));
    } else {
      const wv = tryCall(function () { return WA.memoryWear.list(); }, null);
      if (!wv || wv.ok !== true) {
        html += sec('我知道什么 · 记忆会淡', empty('「记忆磨损」读不出来（reason: '
          + esc(String((wv && wv.reason) || 'no-return')) + '）—— 这是读不出来，不是记忆没淡。'));
      } else if (!wv.count) {
        html += sec('我知道什么 · 记忆会淡', empty('引擎在场，但还没有登记过任何可磨损的记忆。'));
      } else {
        const rows = (wv.rows || []).map(function (r) {
          if (!r || typeof r !== 'object') return '';
          const f = Number(r.fuzz) || 0;
          const meta = [String(r.fuzzLabel || '')];
          if (f >= 1) meta.push('细节记不清');
          return '<li><b>' + esc(String(r.what || '')) + '</b>'
            + '<span>' + esc(meta.filter(Boolean).join(' · ')) + '</span>'
            + (f >= 1
              ? '<span class="wj-blur">细节：' + esc(blurText(r.blurred)) + '（记不清）</span>'
              : (detailText(r.details) ? '<span class="wj-detail">细节：' + esc(detailText(r.details)) + '</span>' : ''))
            + '</li>';
        }).join('');
        html += sec('我知道什么 · 记忆会淡（' + wv.count + '）', '<ul class="wj-list wj-know">' + rows + '</ul>'
          + '<p class="wj-hint">还答得出「发生过什么」，细节却只剩「某个人 / 某个地方 / 那阵子 / 一些」'
          + ' —— 这里是「记不清」，不是「没发生」。</p>');
      }
    }

    const a3 = absenceOf('memeContagion', 'engines/meme-contagion.js', ['list', 'read']);
    if (a3) {
      html += sec('我知道什么 · 你信着的念头', empty('「念头传染」这一层缺席：' + a3.absent
        + ' —— 这不是你没听信什么，是接线缺口。'));
    } else if (!me) {
      html += sec('我知道什么 · 你信着的念头', empty('拿不到你的名字（宿主上下文里没有 name1）'
        + ' —— 念头是按人取的，没有名字就查不了；这既不是「你没被传过」，也不是「传的都收回了」。'));
    } else {
      const ml = tryCall(function () { return WA.memeContagion.list(); }, null);
      if (!ml || ml.ok !== true) {
        html += sec('我知道什么 · 你信着的念头', empty('「念头传染」读不出来（reason: '
          + esc(String((ml && ml.reason) || 'no-return')) + '）—— 这是读不出来，不是你没被传过。'));
      } else {
        const mine = [];
        (Array.isArray(ml.memes) ? ml.memes : []).forEach(function (m) {
          if (!m || !m.id) return;
          const r = tryCall(function () { return WA.memeContagion.read({ id: m.id }); }, null);
          if (!r || r.ok !== true) return;
          const hit = (Array.isArray(r.carriers) ? r.carriers : []).filter(function (c) { return c && c.who === me; })[0];
          if (hit) mine.push({ claim: String(r.claim || ''), depth: Number(hit.depth) || 0, corrected: !!r.corrected });
        });
        const rows = mine.map(function (x) {
          return '<li><b>' + esc(x.claim) + '</b><span>'
            + esc('第 ' + (x.depth + 1) + ' 手' + (x.corrected ? ' · 已被证据收回（你还记得它）' : '')) + '</span></li>';
        }).join('');
        html += sec('我知道什么 · 你信着的念头（' + mine.length + '）',
          (rows ? '<ul class="wj-list wj-know">' + rows + '</ul>'
            : empty('引擎在场，也没有一条传到你这里的念头。'))
          + '<p class="wj-hint">「第 N 手」是它离源头隔了几层 —— 越远越可能是听来的，不是见过的。</p>');
      }
    }

    const a4 = absenceOf('psycheDissociation', 'engines/psyche-dissociation.js', ['view']);
    if (a4) {
      html += sec('我知道什么 · 记忆可不可信', empty('「心智解离」这一层缺席：' + a4.absent
        + ' —— 这不是你的记忆一定可靠，是接线缺口。'));
    } else if (!me) {
      html += sec('我知道什么 · 记忆可不可信', empty('拿不到你的名字 —— 解离读数按人取，没有名字就查不了。'));
    } else {
      const dv = tryCall(function () { return WA.psycheDissociation.view(me); }, null);
      if (!dv || dv.ok !== true) {
        const why = String((dv && (dv.refusal || dv.reason)) || 'no-return');
        html += sec('我知道什么 · 记忆可不可信', empty('「心智解离」没有你的记录（' + esc(why) + '）'
          + ' —— 这说的是「没记过你」，不是「你的记忆一定可靠」。'));
      } else if (dv.confabulationRisk) {
        html += sec('我知道什么 · 记忆可不可信', '<p class="wj-hint">你的记忆有被<b>自己编过</b>的风险'
          + '（创伤 ' + esc(String(dv.traumaIndex)) + ' / 偏执 ' + esc(String(dv.paranoiaLevel)) + '）'
          + ' —— 这和「记不清」不是一回事：一个是被改写，一个是淡了。'
          + (dv.activeFlashback ? '（此刻正处在闪回里：' + esc(String(dv.distortion || '')) + '）' : '') + '</p>');
      } else {
        html += sec('我知道什么 · 记忆可不可信', '<p class="wj-hint">目前没有被解离改写的迹象'
          + '（创伤 ' + esc(String(dv.traumaIndex)) + ' / 偏执 ' + esc(String(dv.paranoiaLevel)) + '）。</p>');
      }
    }
    return html;
  }
  /**
   * ④ 谁知道什么（v2.651.0 · OPV38-04）—— 人 × 事实表。
   *
   *   ── 它治的缺口 ──────────────────────────────────────────────
   *   这一页此前**明确不显示**契约共知（见头注「这一版刻意不做」那段）：
   *   `shared-awareness` 的读口都要一个 pact id，而它没有「列出全部」的导出。
   *   于是玩家答不出「这件事到底有几个人知道、我最晚在哪一轮才听说、
   *   谁其实只是我以为他了解」。EXV38-04（`knowledge-map`）补的正是这张表。
   *
   *   ── 三条承重纪律 ────────────────────────────────────────────
   *   ① **逐人一行、逐格有据**：每人名下最多列 3 件（多了如实说「还有 N 件」），
   *      每件都标来路（我以为了解 / 听来的）、几轮前、老化档 —— 不给一个光秃秃的总数。
   *   ② **老化档缺席如实说**：`fact-age` 在惰性档，首帧常常不在场；此时表里的档是
   *      `unclassified`，页面明写「老化档未装载（engines/fact-age.js）」，
   *      不假装分过档，也不自己编阈值。
   *   ③ **渲染零写**：只调 `view()` / `sheet()`，不碰 store、不落盘、零控件。
   *
   *   名称用「谁知道什么」而不是「我知道了什么」：这张表是**所有人的**，
   *   把别人的知情写成「我」的知情，正是这一页以前最容易犯的错。
   */
  function knowledgeBlock(ctx) {
    const esc = ctx.esc, sec = ctx.sec, empty = ctx.empty;
    // 只要求**本页真调的那一个口**：多要一个用不到的 view 会把「有表可看」误判成装载残缺。
    const a = absenceOf('knowledgeMap', 'engines/knowledge-map.js', ['sheet']);
    if (a) {
      return sec('谁知道什么', empty('「认知地图」这一层缺席：' + a.absent
        + ' —— 这不是谁都不知道，是接线缺口（人×事实表缺了半边）。'));
    }
    const v = tryCall(function () { return WA.knowledgeMap.sheet({}); }, null);
    if (!v || typeof v !== 'object') {
      return sec('谁知道什么', empty('「认知地图」没有返回值 —— 这是读不出来，不是没人知道。'));
    }
    if (v.enabled === false) {
      return sec('谁知道什么', empty('「认知地图」在设置里被关掉了（enabled = false）'
        + ' —— 关掉不等于谁都不知道，只是不再摊表。'));
    }
    const people = Array.isArray(v.people) ? v.people : [];
    if (!v.total) {
      const t = String(v.text || '');
      return sec('谁知道什么', empty(t.indexOf('接线缺口') >= 0 ? t
        : '这世上还没有「谁知道什么」可摊 —— 先有人听说、先有人以为对方知道，才有这张表。'));
    }
    const me = playerName();
    const rows = [];
    const mineFirst = people.slice().sort(function (p, q) {
      const pm = (me && p.who === me) ? 0 : 1, qm = (me && q.who === me) ? 0 : 1;
      if (pm !== qm) return pm - qm;
      return (q.rows || []).length - (p.rows || []).length;
    });
    mineFirst.slice(0, 8).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      const cells = (Array.isArray(p.rows) ? p.rows : []).map(function (r) {
        const ev = (r.evidences || []).indexOf('meta') >= 0 ? '我以为了解' : '听来的';
        const bits = [ev, '来自' + String(r.via || '不明')];
        if (r.age === null || r.age === undefined) bits.push('轮次不明');
        else bits.push(String(r.age) + ' 轮前');
        bits.push('档 ' + String(r.level || 'unclassified'));
        return '<li><b>' + esc(String(r.fact || '')) + '</b><span>' + esc(bits.join(' · ')) + '</span></li>';
      }).join('');
      const more = Number(p.more || 0);
      rows.push('<li class="wj-know-person"><b>' + esc(String(p.who || '')) + '</b>'
        + (me && p.who === me ? '<span class="wj-tag">你</span>' : '')
        + (cells ? '<ul class="wj-list wj-know">' + cells + '</ul>' : '')
        + (more > 0 ? '<span class="wj-hint">还有 ' + esc(String(more)) + ' 件没列（每人最多 3 件）</span>' : '')
        + '</li>');
    });
    const counts = v.counts || {};
    let hint = '知道的人 ' + esc(String(counts.people || people.length)) + ' 位 · 事情 '
      + esc(String(counts.facts || 0)) + ' 件';
    if (people.length > rows.length) hint += '（只列前 ' + rows.length + ' 位）';
    if (v.truncated) hint += '；表格被上限截过，共 ' + esc(String(v.total)) + ' 格';
    if (String(v.levelOwner || '').indexOf('engines/') === 0) {
      hint += '；老化档未装载（' + esc(String(v.levelOwner)) + ' 在惰性档）—— 所以上面每格的「档」是未分档，不是「很旧」';
    }
    return sec('谁知道什么（' + people.length + ' 人 / ' + (counts.facts || 0) + ' 件事）',
      '<ul class="wj-list wj-know">' + rows.join('') + '</ul>'
      + '<p class="wj-hint">' + hint + '</p>');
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

    // ③ 我知道什么（记忆分层 / 磨损 / 念头 / 解离）—— OPV37-06
    html += memoryBlock({ esc: esc, sec: sec, empty: empty });

    // ④ 谁知道什么（人 × 事实）—— OPV38-04（接 EXV38-04 认知地图）
    html += knowledgeBlock({ esc: esc, sec: sec, empty: empty });

    // ── 这一页不做什么 ──────────────────────────────────────────────
    html += '<p class="wj-hint">这一页只把「你知道什么、你以为什么」摆出来，'
      + '不替你改：一条线走到哪一步、一个判断对不对，都是世界里发生的事，不是按钮。</p>';
    return html;
  }
  WA.playerKnowPage = { VERSION: '2.629.0', page: page };
})();