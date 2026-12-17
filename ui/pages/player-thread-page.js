/**
 * WorldAxis ui/pages/player-thread-page.js (v2.654.0) — V40 OPV40-01「线总览」
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   线账在引擎里是齐的：`threads`（悬案）有线索、权重与矛盾面，`eccentricThreads`
 *   （市井怪谈）有四段 stage，`threadSprout`（支线萌芽）有候选/进行中/噪点三栏，
 *   `currents`（暗流）有五段推进。**但玩家面只有三处互相看不见的碎片**：
 *     ① 手札「线索」页只列事件与伏笔（journal.js 的 pageThreads）；
 *     ② 概览「世界脉搏」只报计数，逐案明细为零（overview-world-pulse.js 的注释自己写了
 *        「引擎零 list 导出——只读 stat 聚合，不猜明细」）；
 *     ③ 面板「暗线大盘」只列最近 4 条（panel.js 的 `slice(-4)`）。
 *   玩家问「我现在到底挂着几条线、分别是什么」时，没有任何一屏答得出来。
 *
 * ── 本块的纪律（与 overview-world-pulse / suspense-block 同一条契约）──────
 *   ① **零业务逻辑**：四个分区全部取自引擎读口（`threads.listView()` /
 *      `eccentricThreads.listThreads()` / `threadSprout.view()` / `atlas.playerCurrent()`），
 *      本页不排序（除引擎已给的顺序）、不去重、不补默认值、不合并矛盾线索。
 *   ② **零写**：打开页面不推进任何引擎、不写 store、不落盘、不调模型。
 *   ③ **四态逐区分明**：引擎缺席 / 在场但缺读口 / 读口抛错 / 读到空 ——
 *      四种状态在画面上是四句话，绝不把「未知」渲染成「没有」。
 *   ④ **不显示概率**：本页不产任何百分比或「可能性」。可用的量化只有引擎自己算出的
 *      可靠度权重（`threads` 的 REL_W）与阶段，文案逐字说明「权重不是概率」。
 *   ⑤ **零控件、零 id**：只拼 HTML 字符串（与详情面板的只读面同型），因此不占 UI_BINDINGS
 *      的登记面，也不引入新的交互失败模式。
 *   ⑥ 暗流按 `atlas.playerCurrent()` 脱敏：hidden / trace 无 public_trace 的一律不列内容，
 *      只报「另有 N 条你没察觉」的**数量**——数量是事实，内容是剧透。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';

  const STATUS_CN = { open: '还在查', stalled: '悬置', resolved: '已结案', abandoned: '已放下' };
  const SETTLED = 'settled';

  function n(v) { return (typeof v === 'number' && isFinite(v)) ? v : 0; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function txt(v, cap) {
    const t = String(v == null ? '' : v).trim();
    return cap ? t.slice(0, cap) : t;
  }

  /** 四态里的「缺席」：未装载的文件名必须点名，否则「没有线」与「读不到」在画面上同形。 */
  function absent(esc, file, what) {
    return '<div class="wa-dim">' + esc(what) + '未装载（`' + esc(file) + '` 缺席）'
      + ' —— 这不是「没有线」，是这一区读不到</div>';
  }
  /** 在场但缺读口：功能加载不完整，与「没有线」也是两件事。 */
  function incomplete(esc, nsName, port) {
    return '<div class="wa-dim">' + esc(nsName) + ' 在场但缺少 `' + esc(port) + '`'
      + '（功能加载不完整）—— 不拿空表冒充「一条都没有」</div>';
  }
  function failed(esc, what, e) {
    return '<div class="wa-dim">' + esc(what) + '读数失败：'
      + esc(String((e && (e.message || e.reason)) || e || 'unknown')) + ' —— 不落成空态</div>';
  }

  /** ── 悬案：仍在查的在前，逐案给「几条线索 / 证据偏哪边 / 最近一条」 ── */
  function suspenseSect(s, ctx) {
    const E = ctx.esc;
    const head = function (extra) { return ctx.sec('在查的悬案', extra); };
    if (!WA.threads) return head(absent(E, 'engines/threads.js', '悬案引擎'));
    if (typeof WA.threads.listView !== 'function') return head(incomplete(E, 'WA.threads', 'listView()'));
    let r;
    try { r = WA.threads.listView({ cap: 8 }); } catch (e) { return head(failed(E, '悬案', e)); }
    if (!r || r.ok !== true) return head(failed(E, '悬案', (r && (r.reason || r.hint)) || 'unknown'));
    const c = r.counts || {};
    if (!r.rows || !r.rows.length) {
      return head('<div class="wa-dim">还没有立过案 —— 这不是「查不到」：悬案要你先提出问题</div>');
    }
    let html = '<div class="wa-dim">共 ' + E(n(c.cases)) + ' 桩：还在查 ' + E(n(c.open))
      + ' · 悬置 ' + E(n(c.stalled)) + ' · 已结案 ' + E(n(c.resolved))
      + ' · 已放下 ' + E(n(c.abandoned)) + '；线索合计 ' + E(n(c.leads)) + ' 条'
      + (r.truncated ? '（下面只列 ' + E(r.rows.length) + ' 桩，另有 ' + E(n(r.hidden)) + ' 桩未列出）' : '')
      + '</div>';
    r.rows.forEach(function (t) {
      const st = STATUS_CN[t.status] || t.status;
      const ev = (t.support || t.refutes)
        ? '支持 ' + n(t.support) + ' · 反证 ' + n(t.refutes) + ' · 净 ' + n(t.net)
        : '尚无线索';
      html += '<div class="wa-item"><b>' + E(t.question) + '</b>'
        + ' <span class="wa-dim">[' + E(st) + ' · 线索 ' + E(n(t.leadCount)) + ' 条 · ' + E(ev) + ']</span>'
        + (t.subject ? '<div class="wa-dim">涉及：' + E(t.subject) + '</div>' : '')
        + (t.lastLead ? '<div class="wa-dim">最近一条：' + E(txt(t.lastLead, 80))
          + (t.lastLeadSource ? '（来源：' + E(t.lastLeadSource) + '）' : '') + '</div>' : '')
        + (t.stalledReason && t.status === 'stalled' ? '<div class="wa-dim">为什么停下：' + E(t.stalledReason) + '</div>' : '')
        + '</div>';
    });
    html += '<div class="wa-dim">「支持/反证/净」是线索来源的<b>可靠度权重</b>（传闻 20 → 物证 90），'
      + '<b>不是概率</b>；互相打脸的线索各自留行，不取平均。</div>';
    return head(html);
  }

  /** ── 市井怪谈：四段 stage，已化解的单独计数 ── */
  function eccentricSect(s, ctx) {
    const E = ctx.esc;
    const head = function (extra) { return ctx.sec('市井怪谈', extra); };
    if (!WA.eccentricThreads) return head(absent(E, 'engines/eccentric-threads.js', '市井怪谈引擎'));
    if (typeof WA.eccentricThreads.listThreads !== 'function') {
      return head(incomplete(E, 'WA.eccentricThreads', 'listThreads()'));
    }
    let all;
    try { all = arr(WA.eccentricThreads.listThreads()); } catch (e) { return head(failed(E, '市井怪谈', e)); }
    const live = all.filter(function (t) { return t && t.stage !== SETTLED; });
    const done = all.length - live.length;
    if (!all.length) return head('<div class="wa-dim">街面上还没有传开的怪事 —— 这一区是空的，不是读不到</div>');
    const KL = WA.eccentricThreads.KIND_LABELS || {};
    const SL = WA.eccentricThreads.STAGE_LABELS || {};
    let html = '<div class="wa-dim">传开的 ' + E(live.length) + ' 条'
      + (done ? '，另有 ' + E(done) + ' 条已化解' : '') + '（下面只列还没化解的）</div>';
    live.slice(-6).forEach(function (t) {
      const kl = KL[t.kind] || '市井琐事';
      const sl = SL[t.stage] || t.stage;
      const leads = arr(t.leads);
      const last = leads.length ? leads[leads.length - 1] : null;
      html += '<div class="wa-item"><b>' + E(t.title || '（未命名）') + '</b>'
        + ' <span class="wa-dim">[' + E(kl) + '·' + E(sl) + ']</span>'
        + '<div class="wa-dim">' + E(txt((last && last.text) || t.premise || '', 90)) + '</div>'
        + (arr(t.participants).length ? '<div class="wa-dim">关联：' + E(arr(t.participants).join('、')) + '</div>' : '')
        + '</div>';
    });
    if (live.length > 6) html += '<div class="wa-dim">另有 ' + E(live.length - 6) + ' 条未列出（不是没有）</div>';
    return head(html);
  }

  /** ── 支线萌芽：候选（还没上钩）/ 进行中 / 噪点（只计数） ── */
  function sproutSect(s, ctx) {
    const E = ctx.esc;
    const head = function (extra) { return ctx.sec('长出来的支线', extra); };
    if (!WA.threadSprout) return head(absent(E, 'engines/thread-sprout.js', '支线萌芽引擎'));
    if (typeof WA.threadSprout.view !== 'function') return head(incomplete(E, 'WA.threadSprout', 'view()'));
    let v;
    try { v = WA.threadSprout.view() || {}; } catch (e) { return head(failed(E, '支线萌芽', e)); }
    const cand = arr(v.candidates), live = arr(v.live), noise = arr(v.noise);
    let html = '<div class="wa-dim">候选 ' + E(cand.length) + ' · 进行中 ' + E(live.length)
      + ' · 噪点 ' + E(noise.length)
      + (noise.length ? '（噪点是有痕无戏的降级线，只计数不列）' : '')
      + (v.enabled === false ? '。引擎当前关闭，历史仍在' : '') + '</div>';
    const line = function (t, tag) {
      return '<div class="wa-item"><b>' + E(txt(t.title || t.hook || '（未命名）', 60)) + '</b>'
        + ' <span class="wa-dim">[' + E(tag) + ']</span>'
        + (t.hook ? '<div class="wa-dim">' + E(txt(t.hook, 90)) + '</div>' : '')
        + (t.cost ? '<div class="wa-dim">代价：' + E(txt(t.cost, 60)) + '</div>' : '')
        + '</div>';
    };
    live.forEach(function (t) { html += line(t, '进行中'); });
    cand.forEach(function (t) { html += line(t, '还没上钩'); });
    if (!cand.length && !live.length) {
      html += '<div class="wa-dim">眼下没有长出来的岔口 —— 空着是世界没给，不是读不到</div>';
    }
    html += '<div class="wa-dim">支线来自人物目标 / 未兑现承诺 / 痕迹 / 你的选择；'
      + '「还没上钩」不等于会发生，接不接在你。</div>';
    return head(html);
  }

  /** ── 暗流：只列玩家能感知的（atlas 脱敏），未察觉的只报数量 ── */
  function currentSect(s, ctx) {
    const E = ctx.esc;
    const head = function (extra) { return ctx.sec('你察觉到的暗流', extra); };
    const rows = arr(s && s.currents);
    if (!rows.length) return head('<div class="wa-dim">世界里还没有成形的暗流 —— 这一区是空的</div>');
    if (!WA.atlas || typeof WA.atlas.playerCurrent !== 'function') {
      return head('<div class="wa-dim">共 ' + E(rows.length) + ' 条暗流，但玩家视角脱敏口'
        + '（`WA.atlas.playerCurrent`）未装载 —— 不自己另立一把筛子，故不列内容</div>');
    }
    const seen = [];
    rows.forEach(function (c) {
      let v = null;
      try { v = WA.atlas.playerCurrent(c); } catch (e) { v = null; }
      if (v) seen.push({ c: c, v: v });
    });
    const hiddenCount = rows.length - seen.length;
    let html = '<div class="wa-dim">你已知情或亲历的 ' + E(seen.length) + ' 条'
      + (hiddenCount > 0 ? '；另有 ' + E(hiddenCount) + ' 条你尚未察觉（只报数量，不列内容）' : '') + '</div>';
    if (!seen.length) {
      html += '<div class="wa-dim">眼下没有一条走到你眼前 —— 世界在别处转，不等于没转</div>';
    }
    seen.slice(-8).forEach(function (x) {
      html += '<div class="wa-item"><b>' + E(x.v.title) + '</b>'
        + ' <span class="wa-dim">[' + E(x.c.stage || '阶段未记') + ']</span>'
        + '<div class="wa-dim">' + E(txt(x.v.text || '', 110)) + '</div></div>';
    });
    if (seen.length > 8) html += '<div class="wa-dim">另有 ' + E(seen.length - 8) + ' 条未列出</div>';
    return head(html);
  }

  /** ── 汇总行：只数「玩家能感知」的，不把作者面的私货算进来 ── */
  function summary(s, ctx) {
    const E = ctx.esc;
    const parts = [];
    let suspense = null;
    try { suspense = (WA.threads && typeof WA.threads.listView === 'function') ? WA.threads.listView({ cap: 64 }) : null; } catch (e) { suspense = null; }
    if (suspense && suspense.ok === true) {
      const c = suspense.counts || {};
      parts.push('悬案 ' + n(c.open) + ' 桩在查' + (n(c.stalled) ? '（另有 ' + n(c.stalled) + ' 桩悬置）' : ''));
    }
    try {
      if (WA.eccentricThreads && typeof WA.eccentricThreads.listThreads === 'function') {
        const live = arr(WA.eccentricThreads.listThreads()).filter(function (t) { return t && t.stage !== SETTLED; });
        if (live.length) parts.push('市井怪谈 ' + live.length + ' 条');
      }
    } catch (e) { /* 汇总少一段不影响其余 */ }
    try {
      if (WA.threadSprout && typeof WA.threadSprout.view === 'function') {
        const v = WA.threadSprout.view() || {};
        const l = arr(v.live).length, c2 = arr(v.candidates).length;
        if (l || c2) parts.push('支线 ' + l + ' 条在跟 / ' + c2 + ' 条候选');
      }
    } catch (e) { /* 同上 */ }
    try {
      if (WA.atlas && typeof WA.atlas.playerCurrent === 'function') {
        const seen = arr(s && s.currents).filter(function (c) { try { return !!WA.atlas.playerCurrent(c); } catch (e) { return false; } });
        if (seen.length) parts.push('察觉到的暗流 ' + seen.length + ' 条');
      }
    } catch (e) { /* 同上 */ }
    if (!parts.length) return '';
    let html = '<div class="wa-log wa-log-info">此刻挂着的线：' + E(parts.join(' · ')) + '</div>';
    // v2.654.0（EXV40-07 的第一个消费方）：头一条线的一句话。
    //   两道钉：次序用**线轴次序**（owner 固定 + 各源原有先后），不是「最重要的那条」；
    //   句子来自 threadDigest（抄 owner 字段），本页不自己拼第二份。
    try {
      if (WA.threadDigest && typeof WA.threadDigest.build === 'function') {
        const d = WA.threadDigest.build({ cap: 60 });
        if (d && d.ok === true) {
          const first = arr(d.rows).filter(function (r) { return r && r.complete && r.sentence; })[0];
          if (first) {
            html += '<div class="wa-dim">头一条（线轴顺序，不是重要性排序）：' + E(first.sentence) + '</div>';
          }
        }
      }
    } catch (e) { /* 少一句不影响汇总 */ }
    return html;
  }

  /** ── 到期压力（OPV40-04）：只读 threadDeadline；没锚的账逐本认账 ── */
  function deadlineSect(s, ctx) {
    const E = ctx.esc;
    const head = function (extra) { return ctx.sec('到期压力', extra); };
    if (!WA.threadDeadline || typeof WA.threadDeadline.build !== 'function') {
      return head('<div class="wa-dim">到期压力读口缺席（`engines/thread-deadline.js` 未装载）'
        + ' —— 这不是「没有该催的线」，是这一区读不到</div>');
    }
    let r = null, err = '';
    try { r = WA.threadDeadline.build({ cap: 200 }); } catch (e) {
      err = String((e && (e.message || e)) || 'unknown');
    }
    if (err) return head('<div class="wa-dim">到期压力读数失败：' + E(err) + ' —— 不落成空态</div>');
    if (!r || r.ok !== true) {
      return head('<div class="wa-dim">到期压力读数不可用（' + E((r && r.reason) || '未知') + '）</div>');
    }
    const c = r.counts || {};
    let html = '<div class="wa-dim">带到期锚的线 ' + E(n(c.rows)) + ' 条，其中已过期 ' + E(n(c.overdue)) + ' 条'
      + (n(c.worstDays) ? '（最久 ' + E(n(c.worstDays)) + ' 天）' : '')
      + '；另有 ' + E(n(c.noAnchor)) + ' 条在跟的线根本没有到期锚。</div>';
    const rows = arr(r.rows);
    if (!rows.length) {
      html += '<div class="wa-dim">没有一条线带到期锚 —— 「算不出来」不等于「都没到期」</div>';
    } else {
      rows.slice(0, 6).forEach(function (x) {
        const late = (x.overdueMs == null) ? '时间未知'
          : x.overdueMs > 0
            ? '逾期 ' + (x.overdueDays > 0 ? x.overdueDays + ' 天' : Math.max(1, Math.round(x.overdueMs / 3600000)) + ' 小时')
            : '还没到期（差 ' + Math.max(1, Math.round(-x.overdueMs / 3600000)) + ' 小时）';
        html += '<div class="wa-item"><b>' + E(x.title || x.key) + '</b>'
          + ' <span class="wa-dim">[' + E(x.owner) + ' · ' + E(late) + ']</span></div>';
      });
      if (rows.length > 6) html += '<div class="wa-dim">另有 ' + E(rows.length - 6) + ' 条未列出</div>';
    }
    const owners = r.owners || {};
    // 四本线账的中文名（v2.669.0：原来直接念 threads / eccentric / sprout / current）
    const OWNER_ZH = { threads: '悬案', eccentric: '市井怪谈', sprout: '支线萌芽', current: '此刻的线' };
    const none = ['threads', 'eccentric', 'sprout', 'current']
      .filter(function (k) { return owners[k] && owners[k].live != null; });
    if (none.length) {
      html += '<div class="wa-dim">没有到期锚的：' + E(none.map(function (k) {
        return (OWNER_ZH[k] || '另一本账') + ' ' + n(owners[k].live) + ' 条';
      }).join(' · ')) + ' —— 这几本账本来就不记期限，不是漏了。</div>';
    }
    if (arr(r.absent).length) {
      html += '<div class="wa-dim">读不到的部分（逐条点名）：' + E(arr(r.absent).map(function (x) {
        return x.source + '：' + x.why;
      }).join('；')) + '</div>';
    }
    if (r.atKnown === false) {
      html += '<div class="wa-dim">此刻的故事时刻读不到，逾期长短以各账自己的时钟为准。</div>';
    }
    return head(html);
  }

  /** ── 我在这条线上知道多少（OPV40-05）：只读 threadWitness，hidden 线一律不进来 ── */
  function witnessSect(s, ctx) {
    const E = ctx.esc;
    const head = function (extra) { return ctx.sec('我在这条线上知道多少', extra); };
    if (!WA.threadWitness || typeof WA.threadWitness.build !== 'function') {
      return head('<div class="wa-dim">亲历度读口缺席（`engines/thread-witness.js` 未装载）'
        + ' —— 这不是「你什么都不知道」</div>');
    }
    let ix = null;
    try {
      ix = (WA.threadIndex && typeof WA.threadIndex.build === 'function') ? WA.threadIndex.build({ cap: 200 }) : null;
    } catch (e) { ix = null; }
    if (!ix || ix.ok !== true) {
      return head('<div class="wa-dim">线轴读数不可用（' + E((ix && ix.reason) || '未知')
        + '）—— 亲历度要挂在线轴上，挂不上就不说</div>');
    }
    const visible = arr(ix.lines).filter(function (l) { return l && l.aware !== 'hidden'; });
    let r = null, err = '';
    try { r = WA.threadWitness.build({ lines: visible }); } catch (e) {
      err = String((e && (e.message || e)) || 'unknown');
    }
    if (err) return head('<div class="wa-dim">亲历度读数失败：' + E(err) + ' —— 不落成空态</div>');
    if (!r || r.ok !== true) {
      return head('<div class="wa-dim">亲历度读数不可用（' + E((r && r.reason) || '未知') + '）</div>');
    }
    const c = r.counts || {};
    const CN = WA.threadWitness.LEVEL_CN || {};
    let html = '<div class="wa-dim">你能感知的线 ' + E(n(visible.length)) + ' 条：'
      + ['seen', 'heard', 'inferred', 'unknown'].map(function (k) { return (CN[k] || k) + ' ' + n(c[k]); }).join(' · ')
      + '</div>';
    if (!visible.length) {
      html += '<div class="wa-dim">现在没有一条线走到你眼前 —— 这不是「你没记性」，是世界这一面还没亮起来</div>';
    }
    html += '<div class="wa-dim">「亲见 / 听说 / 推断」说的是<b>你怎么知道</b>，不是可不可信；'
      + '判不出来的不折叠进任何一档（你察觉不到的条目根本不进来）。</div>';
    if (arr(r.absent).length) {
      html += '<div class="wa-dim">读不到的部分（逐条点名）：' + E(arr(r.absent).map(function (x) {
        return x.source + '：' + x.why;
      }).join('；')) + '</div>';
    }
    return head(html);
  }

  /**
   * @param {object} s   store 快照（journal 传入，只读）
   * @param {object} ctx 排版原语注入 { esc, sec, empty }（转义单一真源在 journal）
   */
  /** ── 上一轮动过的线（OPV40-06）：只读 threadChurn；答不出话的账逐条点名 ── */
  function churnSect(s, ctx) {
    const E = ctx.esc;
    const head = function (extra) { return ctx.sec('上一轮动过的线', extra); };
    if (!WA.threadChurn || typeof WA.threadChurn.build !== 'function') {
      return head('<div class="wa-dim">线变更读口缺席（`engines/thread-churn.js` 未装载）'
        + ' —— 这不是「这一轮没动过线」，是这一区读不到</div>');
    }
    // 现在是第几轮：只问 evolution.roundOf。问不到就不猜一个数 —— 猜出来的轮次会把「上一轮」变成假的。
    let round = null;
    try { round = (WA.evolution && typeof WA.evolution.roundOf === 'function') ? WA.evolution.roundOf() : null; }
    catch (e) { round = null; }
    if (typeof round !== 'number' || !isFinite(round)) {
      return head('<div class="wa-dim">读不到「现在是第几轮」（`evolution.roundOf()` 缺席）'
        + ' —— 本块这回不显示，也不拿毫秒戳冒充轮次</div>');
    }
    let r = null, err = '';
    try { r = WA.threadChurn.build({ round: round, cap: 8 }); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
    if (err) return head('<div class="wa-dim">线变更读数失败：' + E(err) + ' —— 不落成空态</div>');
    if (!r || r.ok !== true) {
      return head('<div class="wa-dim">线变更读数不可用（' + E((r && r.reason) || '未知') + '）</div>');
    }
    const c = r.counts || {};
    const rows = arr(r.rows);
    const blind = arr(r.blind);
    let html = '';
    if (!rows.length) {
      html += blind.length
        ? '<div class="wa-dim">第 ' + E(round) + ' 轮按轮次戳问下来零条，但 ' + E(blind.length) + ' 类账答不出话 —— '
            + '「问不出」不是「世界没碰线」。</div>'
        : '<div class="wa-dim">世界这轮没碰线（四本账都按轮次戳答过了，零条）。</div>';
    } else {
      html += '<div class="wa-dim">第 ' + E(round) + ' 轮被动过的线 ' + E(n(c.touched)) + ' 条</div>';
      rows.forEach(function (x) {
        html += '<div class="wa-item"><b>' + E(txt(x.title, 60)) + '</b>'
          + ' <span class="wa-dim">[' + E(x.owner) + ' · 现在：' + E(x.stageWord || x.stage || '未知')
          + ' · 依据：' + E(x.stamp || '无戳') + ']</span></div>';
      });
      if (n(c.touched) > rows.length) html += '<div class="wa-dim">另有 ' + E(n(c.touched) - rows.length) + ' 条未列出</div>';
    }
    // 「从哪来」这一半：四源都没记，明说，不补。
    html += '<div class="wa-dim">只报「现在在哪」：四本账都没留「上一阶段」，所以不写「从哪来」'
      + '（编一个出来就是把线史写成小说）。</div>';
    if (blind.length) {
      html += '<div class="wa-dim">按轮次问不出话的账（逐条点名）：' + E(blind.map(function (x) {
        return x.owner + '：' + x.why;
      }).join('；')) + ' —— 要看它们得按时间窗问。</div>';
    }
    if (arr(r.absent).length) {
      html += '<div class="wa-dim">读不到的部分（逐条点名）：' + E(arr(r.absent).map(function (x) {
        return x.source + '：' + x.why;
      }).join('；')) + '</div>';
    }
    return head(html);
  }
  function page(s, ctx) {
    const c = ctx || {};
    const E = typeof c.esc === 'function' ? c.esc : function (x) { return String(x == null ? '' : x); };
    const sec = typeof c.sec === 'function' ? c.sec : function (t, body) { return '<section class="wa-sec">' + t + '</section>' + body; };
    const K = { esc: E, sec: sec, empty: c.empty };
    const body = summary(s, K) + deadlineSect(s, K) + witnessSect(s, K) + churnSect(s, K) + suspenseSect(s, K) + eccentricSect(s, K) + sproutSect(s, K) + currentSect(s, K);
    // v2.654.0（OPV40-01 收口）：给整页一个稳定容器，窄屏规则才有的可瞄。
    //   为什么不在容器上写死列数：这一页本来就是纵向单列读下来的；窄屏要治的是**长标题溢出**，
    //   不是「把多列折成一列」（没有多列可折，也就不存在「靠折叠藏条数」的余地）。
    return '<div class="wa-thread-overview" data-wa-page="thread-overview">'
      + '<div class="wa-sec">线总览<span class="wa-dim">（几条、各是什么、到哪一步；本页不估概率）</span></div>'
      + body + '</div>';
  }

  WA.playerThreadPage = { VERSION: VERSION, page: page };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/player-thread-page.js', { kind: 'ui', ver: VERSION });
  }
})();
