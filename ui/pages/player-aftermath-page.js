/**
 * WorldAxis ui/pages/player-aftermath-page.js — 玩家「余绪」页（v2.635.0，R320）
 *
 * ── 它治什么 ─────────────────────────────────────────────
 *   前四页接的是「世界现在长什么样」：世间 / 运转 / 世道 / 底账。
 *   这一页接的是**故事的余绪**：埋下的伏笔、没交代的线头、能不能收、
 *   静默的第几轮、打断留下了多少账、已经退场的人、前世带来的东西、身后还记着谁。
 *   八台引擎全都有干净的读口，而 ui/ 对它们的引用数都是 0。
 *
 * ── 一句话：一页八块，八条读口─但**不是同一族**（这点必须说清）
 *   五块读 `stat()`：返回 Object.assign({}, 计数器)，**不带 ok**，带 refused 与 lastReason；
 *   三块读行集口：`exitRite.list()` / `pastLife.residue()` / `posthumous.remembrance()`，
 *   三者的返回体都是 **以 ok: true 开头**，带 count/rows/items。
 *   所以：前五块不能套 `v.ok !== true`（一套全成拒收），后三块必须套（不套就看不出拒收）。
 *
 * ── 与 R319「底账」页的实质反差（如实登记）────────────────
 *   八台引擎**都没有总开关**（无 getSettings / __settingsRegs）
 *   ⇒ 本页里面有**没有**「被关掉了」分支；照抄「底账」页就是死码。
 *
 * ── 四条硬契约（与前四页同款）────────────────────────────
 *   ① **缺席即点名**：引擎不在场时报 engines/*.js 文件名并说「接线缺口」，绝不渲染成 0；
 *   ② **零写世界**：只调 stat() / list() / residue() / remembrance()，不碰 store 写面；
 *   ③ **空态与缺席不同形**：在场但空才是空态句，且不点名文件；
 *   ④ **esc/esc/sec/empty 由 ui/journal.js 注入**，本页不自带兜底。
 *
 * ── 刻意不做 ─────────────────────────────────────────────
 *   · 不把计数算成「故事健康分」：分数会掩盖是哪一笔没交代；
 *   · 不把行集截成摘要：玩家要看的是「谁」和「什么」，不是条数；
 *   · 不加任何会动世界的按钮。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.635.0';
  function absenceOf(nsName, file, needFns) {
    const ns = WA[nsName];
    if (!ns) return '`' + file + '` 未装载';
    const miss = (needFns || ['stat']).filter(function (f) { return typeof ns[f] !== 'function'; });
    if (miss.length) return '`' + file + '` 在场但缺少 ' + miss.join(' / ') + '（功能加载不完整）';
    return null;
  }
  function paint(ctx, title, body) { return ctx.sec(title, body); }
  function hint(ctx, t) { return t ? '<p class="wj-hint">' + ctx.esc(t) + '</p>' : ''; }
  function nz(v) { return v == null ? '—' : String(v); }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }
  function nums(ctx, pairs) {
    const parts = pairs.map(function (p) { return p[0] + ' ' + nz(p[1]); });
    return hint(ctx, parts.join(' · '));
  }
  function refusedLine(ctx, st) {
    const n = Number(st && st.refused);
    if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');
    return hint(ctx, '拒收过 ' + n + ' 次，最近一次：' + nz(st.lastReason));
  }
  const BLOCKS = [
    { id: 'foreshadow', ns: 'foreshadowTree', file: 'engines/foreshadow-tree.js', need: ['stat'], title: '埋下的伏笔', port: 'foreshadowTree.stat()' },
    { id: 'loose', ns: 'looseEnds', file: 'engines/loose-ends.js', need: ['stat'], title: '没交代的线头', port: 'looseEnds.stat()' },
    { id: 'finale', ns: 'finale', file: 'engines/finale.js', need: ['stat', 'state'], title: '能不能收了', port: 'finale.stat() + state()' },
    { id: 'quiet', ns: 'quietRound', file: 'engines/quiet-round.js', need: ['stat'], title: '静默的轮', port: 'quietRound.stat()' },
    { id: 'interrupt', ns: 'interruptCost', file: 'engines/interrupt-cost.js', need: ['stat'], title: '打断的代价', port: 'interruptCost.stat()' },
    { id: 'exit', ns: 'exitRite', file: 'engines/exit-rite.js', need: ['stat', 'list'], title: '已经退场的人', port: 'exitRite.list() + stat()' },
    { id: 'past', ns: 'pastLife', file: 'engines/past-life.js', need: ['stat', 'residue'], title: '前世带来的东西', port: 'pastLife.residue() + stat()' },
    { id: 'posthumous', ns: 'posthumous', file: 'engines/posthumous.js', need: ['stat', 'remembrance'], title: '身后还记着谁', port: 'posthumous.remembrance() + stat()' }
  ];
  function blockForeshadow(ctx) {
    const cf = BLOCKS[0];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这层缺席：' + a + ' —— 不是没埋过，是这项功能暂不可用。'));
    let st = null, err = '';
    try { st = WA.foreshadowTree.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没埋过。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没埋过。'));
    const line = nums(ctx, [
      ['在账的树', st.totalTrees], ['还睡着', st.activeDormant],
      ['收了的', st.harvested], ['烂掉的', st.decayed]
    ]);
    if (!(Number(st.totalTrees) > 0)) return paint(ctx, cf.title, hint(ctx, '这一局还没埋下伏笔。') + line);
    return paint(ctx, cf.title, line + nums(ctx, [
      ['埋过', st.planted], ['发酵过', st.fermented], ['扭过', st.distorted],
      ['按原意收的', st.harvestedTrue], ['按歪掉的收的', st.harvestedDistorted]
    ]) + refusedLine(ctx, st));
  }
  function blockLoose(ctx) {
    const cf = BLOCKS[1];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这层缺席：' + a + ' —— 不是没记过线头，是这项功能暂不可用。'));
    let st = null, err = '';
    try { st = WA.looseEnds.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没记过线头。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没记过线头。'));
    const line = nums(ctx, [
      ['记过', st.added], ['交代完的', st.closed], ['有上限', WA.looseEnds.CAP]
    ]);
    if (!(Number(st.added) > 0)) return paint(ctx, cf.title, hint(ctx, '这一局还没有没交代的线头。') + line);
    return paint(ctx, cf.title, line + nums(ctx, [
      ['拒过', st.rejected], ['数目不对的入参', st.badInput]
    ]));
  }
  function blockFinale(ctx) {
    const cf = BLOCKS[2];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这层缺席：' + a + ' —— 不是没判过，是这项功能暂不可用。'));
    let st = null, sm = null, err = '';
    try { st = WA.finale.stat(); sm = WA.finale.state(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没判过。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没判过。'));
    let body = nums(ctx, [
      ['判过', st.checked], ['能收了', st.ready], ['还差东西', st.notReady], ['完结后限产查过', st.gated]
    ]);
    if (!(Number(st.checked) > 0)) return paint(ctx, cf.title, hint(ctx, '还没判过终局条件 —— 不冒充能收了。') + body);
    if (sm && sm.ok === true && sm.judged === true && sm.last) {
      body += nums(ctx, [
        ['最近一次能收了', sm.last.ready === true ? '是' : '否'],
        ['主线还开着', sm.last.main], ['账没清', sm.last.debts], ['人没交代', sm.last.left]
      ]);
    }
    return paint(ctx, cf.title, body);
  }
  function blockQuiet(ctx) {
    const cf = BLOCKS[3];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这层缺席：' + a + ' —— 不是没静过，是这项功能暂不可用。'));
    let st = null, err = '';
    try { st = WA.quietRound.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没静过。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没静过。'));
    const line = nums(ctx, [
      ['判过', st.judged], ['冷场', st.quiet], ['最长连着', st.longest], ['记载上限', WA.quietRound.HIST_CAP]
    ]);
    if (!(Number(st.judged) > 0)) return paint(ctx, cf.title, hint(ctx, '还没判过冷场。') + line);
    return paint(ctx, cf.title, line + nums(ctx, [['数目不对的入参', st.badInput]]));
  }
  function blockInterrupt(ctx) {
    const cf = BLOCKS[4];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这层缺席：' + a + ' —— 不是没被打断过，是这项功能暂不可用。'));
    let st = null, err = '';
    try { st = WA.interruptCost.stat(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没被打断过。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没被打断过。'));
    const line = nums(ctx, [
      ['打断过', st.cuts], ['原谅冲淡的', st.forgiven], ['压了话的', st.blocked],
      ['最多记', WA.interruptCost.CAP], ['每人上限', WA.interruptCost.ROW_CAP]
    ]);
    if (!(Number(st.cuts) > 0)) return paint(ctx, cf.title, hint(ctx, '这一局还没有人被打断过。') + line);
    return paint(ctx, cf.title, line + nums(ctx, [['数目不对的入参', st.badInput]]));
  }
  function blockExit(ctx) {
    const cf = BLOCKS[5];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这层缺席：' + a + ' —— 不是没人退场，是这项功能暂不可用。'));
    let st = null, l = null, err = '';
    try { st = WA.exitRite.stat(); l = WA.exitRite.list(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没人退场。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没人退场。'));
    let body = nums(ctx, [
      ['记过的退场', st.rites], ['交代手续的', st.handoffs], ['有上限', WA.exitRite.CAP]
    ]);
    if (l && l.ok === true) {
      if (!(Number(l.count) > 0)) body += hint(ctx, '还没人退场。');
      else {
        const rows = (l.rows || []).slice(0, 6).map(function (r) {
          return (r.id || '（无名）') + ' — ' + (r.causeCN || r.cause || '—')
            + '于' + (r.where || '—') + '（' + ((r.witnesses || []).length) + ' 人见证）';
        });
        body += hint(ctx, '已退场 ' + nz(l.count) + ' 人：' + rows.join('；'));
      }
    } else body += hint(ctx, '退场名单读取失败（这一面未以 ok 回报）。');
    return paint(ctx, cf.title, body);
  }
  function blockPast(ctx) {
    const cf = BLOCKS[6];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这层缺席：' + a + ' —— 不是没带过东西，是这项功能暂不可用。'));
    let st = null, r = null, err = '';
    try { st = WA.pastLife.stat(); r = WA.pastLife.residue(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没带过东西。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没带过东西。'));
    let body = nums(ctx, [
      ['摊到过', st.offered], ['选了', st.chosen], ['没选', st.declined], ['最多带', WA.pastLife.CAP]
    ]);
    if (r && r.ok === true) {
      if (!(Number(r.count) > 0)) body += hint(ctx, '这一局没从上一局带东西过来。');
      else {
        const from = (r.from && r.from.label) ? r.from.label : '上一局';
        const items = (r.items || []).map(function (it) { return (it && it.text) ? it.text : '—' });
        body += hint(ctx, '从' + from + '带来 ' + nz(r.count) + ' 样：' + items.join('；') + '（这些不是这一世发生的事）');
      }
    } else body += hint(ctx, '前世包袱读取失败（这一面未以 ok 回报）。');
    return paint(ctx, cf.title, body);
  }
  function blockPosthumous(ctx) {
    const cf = BLOCKS[7];
    const a = absenceOf(cf.ns, cf.file, cf.need);
    if (a) return paint(ctx, cf.title, ctx.empty('这层缺席：' + a + ' —— 不是没人记着，是这项功能暂不可用。'));
    let st = null, m = null, err = '';
    try { st = WA.posthumous.stat(); m = WA.posthumous.remembrance(); } catch (e) { err = errOf(e); }
    if (err) return paint(ctx, cf.title, ctx.empty('读取失败（' + ctx.esc(err) + '）—— 不是没人记着。'));
    if (!st || typeof st !== 'object') return paint(ctx, cf.title, ctx.empty('这一面没有返回内容 —— 这是读不出来，不是没人记着。'));
    let body = nums(ctx, [
      ['留下过遗言的', st.wills], ['被背弃的', st.breached], ['翻过来的', st.overturned],
      ['记着的人上限', WA.posthumous.MEM_CAP]
    ]);
    if (m && m.ok === true) {
      const keep = Number(m.remembered), gone = Number(m.forgotten);
      if (!(keep > 0) && !(gone > 0)) body += hint(ctx, '现在还没人记着谁。');
      else {
        const who = (m.rows || []).map(function (r) { return r.who + '（' + ((r.keepers || []).length) + ' 人记着）' });
        body += hint(ctx, '还记着的 ' + nz(m.remembered) + ' 位：' + (who.length ? who.join('；') : '—'));
        if (gone > 0) body += hint(ctx, '已经忘了的 ' + nz(m.forgotten) + ' 位——忘了不是没发生过。');
      }
    } else body += hint(ctx, '身后名录读取失败（这一面未以 ok 回报）。');
    return paint(ctx, cf.title, body);
  }

  // ── 第九块：已收的线（OPV40-12）────────────────────────────────
  //   前八块讲「还没收的」；这一块讲「已经收掉的」，以及它们收掉时留下的那一句。
  //   它**不进 BLOCKS/IDS/FILES**：那三张表被 tests/player-aftermath-v2635.js 逐项对账（各 8 项），
  //   往里塞第九项就是把既有判据面改小 —— 与 readfeel 页加第九段时的做法同款：挂在 PAINTERS 之后。
  //   OWNER_CN 只是账名的显示名（`threads`/`foreshadow` 是固定键，不是会漂的阶段词），
  //   阶段词一律用引擎给的 stageWord，本页**不写第二份词表**。
  const OWNER_CN = { threads: '悬案', foreshadow: '伏笔', eccentric: '市井怪谈', sprout: '支线', current: '暗流' };
  function ownerCn(k) { return OWNER_CN[k] || String(k || '没记账名'); }
  function blockSettled(ctx) {
    if (!WA.threadSettled || typeof WA.threadSettled.build !== 'function') {
      return paint(ctx, '已收的线', hint(ctx, '`engines/thread-settled.js` 未装载 —— 这一栏是接线缺口，不是「没有已收的线」。'));
    }
    let r = null, err = '';
    // 必须写成 `WA.threadSettled.build` 这个形态：契约扫描只认 `WA.ns.member`，
    //   写成 `const ns = WA.threadSettled; ns.build()` 在导出面上等于零读（本仓咬过好几次）。
    try { r = WA.threadSettled.build({ cap: 12 }); } catch (e) { err = errOf(e); }
    if (err) {
      return paint(ctx, '已收的线', hint(ctx, '这一栏算不出来（' + err + '）—— 是没读，不是「没有已收的线」。'));
    }
    if (!r || r.ok !== true) {
      return paint(ctx, '已收的线', hint(ctx, '这一栏没读出来（'
        + ((r && r.reason) ? String(r.reason) : '未给出原因') + '）—— '
        + ((r && r.why) ? String(r.why) : '没判，不是「没有已收的线」') + '。'));
    }
    const parts = [];
    const rows = Array.isArray(r.rows) ? r.rows : [];
    if (!rows.length) {
      parts.push(hint(ctx, '这一局还没有已收的线 —— 是判得动的两本账（悬案 / 伏笔）上都没有终态的行，不是这一栏没读。'));
    } else {
      const items = rows.slice(0, 6).map(function (x) {
        const tail = x.closureKnown
          ? ('余波：' + String(x.closure))
          : ('账上没留收掉时的那一句（' + (x.closureFrom || '这个终态本来就不带余波字段') + '）');
        return '<li>' + ctx.esc(String(x.title || '—')) + '（' + ctx.esc(ownerCn(x.owner))
          + '·' + ctx.esc(String(x.stageWord || x.stage || '—')) + '）—— ' + ctx.esc(tail) + '</li>';
      });
      parts.push('<ul class="wj-list wa-aftermath-settled">' + items.join('') + '</ul>');
      const settled = Number(r.counts && r.counts.settled) || rows.length;
      const more = settled - rows.slice(0, 6).length;
      if (more > 0) parts.push(hint(ctx, '另有 ' + more + ' 条已收的线这一栏没放（不是没有，是没铺开）。'));
    }
    const uj = Array.isArray(r.unjudged) ? r.unjudged : [];
    if (uj.length) {
      const bits = uj.map(function (u) {
        return ownerCn(u.owner) + (u.lines == null ? '（连条数都没读出）' : ' ' + Number(u.lines) + ' 条');
      });
      parts.push(hint(ctx, '另有 ' + bits.join(' · ')
        + ' 这三本里已收与否没判 —— 它们没导出终态词表，这一页不猜。'));
    }
    const ab = Array.isArray(r.absent) ? r.absent : [];
    if (ab.length) {
      const bits = ab.map(function (a) { return ownerCn(a.owner) + '：' + String(a.why || '没给出原因'); });
      parts.push(hint(ctx, '判得动的两本里有一本没到场 —— ' + bits.join('；') + '。'));
    }
    parts.push(hint(ctx, r.hint || '这一栏只读：已收的线在它自己的账上留着；要接就回那本账上新开一条，不在这里复活。'));
    return paint(ctx, '已收的线', parts.join(''));
  }

  const PAINTERS = [blockForeshadow, blockLoose, blockFinale, blockQuiet, blockInterrupt, blockExit, blockPast, blockPosthumous];
  function page(s, ctx) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<section class="wj-sec"><h3>「余绪」这一页缺席</h3><p>页面未能加载（esc / sec / empty）—— 这不是余绪不存在，是页面未能加载完整。</p></section>';
    }
    return PAINTERS.map(function (p) { return p(ctx); }).join('') + blockSettled(ctx);
  }
  WA.playerAftermathPage = {
    VERSION: VERSION,
    page: page,
    BLOCKS: BLOCKS,
    IDS: BLOCKS.map(function (b) { return b.id; }),
    FILES: BLOCKS.map(function (b) { return b.file; })
  };
})();
