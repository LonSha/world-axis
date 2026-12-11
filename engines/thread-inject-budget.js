/**
 * WorldAxis engines/thread-inject-budget.js (v2.654.0) — EXV40-13 线注入预算
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   注入这一侧已经有两层账：
 *     · `inject-budget`（engines/inject-budget.js）管**总量**：按源给 rank、按预算
 *       折叠最不重要的段落，`plan()` / `apply()` 都是它。
 *     · `inject-channel` 管**槽位**：一个槽放几个源。
 *   两层都按「源」算，**没有一处按「线」算**。于是四本账长到几十条线以后，
 *   「线这一块吃掉多少 token、超了先折哪条」在任何读数里都不存在 ——
 *   摘要块要么整块留着（挤掉别人的预算），要么整块被折成一段（玩家不知道被折了）。
 *
 * ── 本模块只做三件事 ───────────────────────────────────────────────
 *   ① 逐线估 token：只量 `thread-digest` 已经拼好的那句 `sentence`（**不另拼一次**）；
 *   ② 超预算时**折叠最不紧迫的线**：紧迫度只认 `thread-deadline` 给的过期差值，
 *      没有锚的线进「紧迫度未知」，排在最后但**不被说成不急**；
 *   ③ 折叠/丢弃**如实报数**：`folded[]` / `dropped[]` 各自带原因与省下的 token。
 *
 * ── 七条否定式边界 ─────────────────────────────────────────────────
 *   ① **零写**：不写 store、不落盘、不改任何线；只读 digest / deadline / inject-budget 三张表的只读口。
 *   ② **不另拼一句话**：token 只量 digest 的 `sentence`。自己拼第二句 = 第二个措辞真源。
 *   ③ **不造紧迫度词表**：紧迫度就是 `thread-deadline` 的 `overdueMs` 原值（正数=已过期）。
 *      没有锚的线记 `urgencyKnown:false`，**不拿 0 冒充「刚到期」**，也不折成「不急」。
 *   ④ **不猜 token**：一律用 `injectBudget.tokensOf()`（中日韩 1 字≈1 token 的那把尺）。
 *      它缺席就报 `budget-absent`，**不拿 `length/4` 冒充**。
 *   ⑤ **折叠不是删除**：折叠后仍保留标题+阶段（玩家还能认出是哪条线），省下的 token 如实报。
 *      折叠到 `FOLD_FLOOR` 以下仍放不下 ⇒ 记为 `dropped` 并说清是「预算不够」，不是「这条线没了」。
 *   ⑥ **有界**：`lines` 最多 `CAP` 条，超出报 `truncated/hidden`。
 *   ⑦ **缺席逐条点名**：digest / deadline / inject-budget 任一不在场，各报各的缺席，
 *      不合并成一句「预算算不出来」。
 */

(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 60;
  /**
   * 折叠后的**保留下限**（token）：低于它就不再留。
   * 为什么是 6 而不是几十：折叠形态天生就短（「谁在敲门（活跃）」≈ 8 token）——
   * 门槛若定到二十几，折叠就永远跨不过去，于是每条放不下的线都直接变 dropped，
   * 「折叠」这条路等于没修。留 6 的意思是：短到只剩两个字的标题就别硬留了，
   * 但「标题 +（阶段）」这种**还能认出是哪条线**的形态必须留得住。
   */
  const FOLD_FLOOR = 6;

  const stat = { plans: 0, kept: 0, folded: 0, dropped: 0, lastReason: '', faults: {} };

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const x = Number(v);
    return Number.isFinite(x) ? x : null;
  }
  function clean(v, n) { return typeof v === 'string' ? v.slice(0, n || 90) : ''; }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try {
      const t = Number(WA.clock && WA.clock.now('threadInjectBudget'));
      return Number.isFinite(t) ? t : 0;
    } catch (e) { return 0; }
  }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }

  function refuse(code, why, extra) {
    stat.lastReason = code;
    fault(code);
    return Object.assign({
      ok: false,
      reason: code,
      why: why,
      at: nowAt(),
      budget: 0,
      budgetFrom: '',
      lines: [],
      kept: [],
      folded: [],
      dropped: [],
      used: 0,
      saved: 0,
      tokensTotal: 0,
      urgencyKnown: false,
      unjudged: [],
      filters: { dedupe: { ok: false, reason: 'unknown' }, cooldown: { ok: false, reason: 'unknown' } },
      filtered: [],
      clean: false,
      truncated: false,
      hidden: 0
    }, extra || {});
  }

  /** 预算：只认 inject-budget 的裁决口，不自己拍一个数。 */
  function budgetOf(opt) {
    const ib = WA.injectBudget;
    if (!ib || typeof ib.resolveBudget !== 'function' || typeof ib.tokensOf !== 'function') {
      return { ok: false, code: 'budget-absent', why: '注入预算裁判未装载（engines/inject-budget.js）—— 没有它的 token 尺与预算裁决，本面算不出「线吃了多少」' };
    }
    let rb = null;
    try { rb = ib.resolveBudget(num(opt && opt.budget)); }
    catch (e) { return { ok: false, code: 'budget-throw', why: '预算裁决抛错：' + clean(errOf(e), 120) }; }
    const b = num(rb && (rb.budget !== undefined ? rb.budget : rb));
    const mode = String((rb && rb.mode) || '');
    const from = clean([rb && rb.source, mode].filter(Boolean).join('/') || 'injectBudget.resolveBudget()', 60);
    // mode==='off' 是 inject-budget 自己的「不限」档（resolveBudget(0)），不是「没预算」。
    //   把它当成 0 会让每条线都被丢掉 —— 那是把「不限」读成了「一点都没有」。
    if (mode === 'off') return { ok: true, budget: Infinity, from: from + '(不限)', tokensOf: ib.tokensOf };
    if (b === null || b <= 0) {
      return { ok: false, code: 'budget-unavailable', why: '预算裁决没给出正数预算（原样：' + clean(String(rb && rb.budget), 40) + '，mode=' + clean(mode, 20) + '）—— 这不是「线不占预算」' };
    }
    return {
      ok: true,
      budget: Math.floor(b),
      from: from,
      tokensOf: ib.tokensOf
    };
  }

  /**
   * 紧迫度：只认 `thread-deadline.build()` 的 `overdueMs` 原值。
   * 返回 {known, map, why}——`known:false` 表示这张表读不到（不是「都不紧迫」）。
   */
  function urgencyOf() {
    const td = WA.threadDeadline;
    if (!td || typeof td.build !== 'function') {
      return { known: false, map: {}, why: '到期面未装载（engines/thread-deadline.js）—— 紧迫度未知，不是「都不紧迫」' };
    }
    let b = null;
    try { b = td.build({ cap: 200 }); }
    catch (e) { return { known: false, map: {}, why: '到期面抛错：' + clean(errOf(e), 100) }; }
    if (!b || b.ok !== true) {
      return { known: false, map: {}, why: '到期面没给出账（' + clean(String(b && b.reason), 40) + '）—— 紧迫度未知' };
    }
    const map = {};
    (Array.isArray(b.rows) ? b.rows : []).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      const k = String(r.key || '');
      const ms = num(r.overdueMs);
      if (!k || ms === null) return;
      map[k] = ms;
    });
    return { known: true, map: map, why: '' };
  }

  /** 折叠形态：标题 +（阶段词）。两段都来自 digest 那一行，不另取字段。 */
  function foldText(r) {
    const title = clean(r.title, 60);
    const sw = clean(r.stageWord, 24);
    if (!title) return '';
    return sw ? (title + '（' + sw + '）') : title;
  }

  function budgetView(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || CAP)));

    // ① 摘要：唯一的一句话来源
    if (!WA.threadDigest || typeof WA.threadDigest.build !== 'function') {
      return refuse('digest-absent', '线摘要未装载（engines/thread-digest.js）—— 这不是「线都不占预算」，是这一面量不出 token');
    }
    let d = null;
    try { d = WA.threadDigest.build({ cap: 200 }); }
    catch (e) { return refuse('digest-throw', '线摘要抛错：' + clean(errOf(e), 120)); }
    if (!d || d.ok !== true) {
      return refuse(clean(String(d && d.reason), 40) || 'digest-unavailable', '线摘要没给出账（' + clean(String(d && d.reason), 40) + '）—— 没判，不是线不需要预算');
    }

    // ② 预算与 token 尺
    const bu = budgetOf(o);
    if (!bu.ok) return refuse(bu.code, bu.why);

    // ③ 紧迫度
    const u = urgencyOf();

    const rows = Array.isArray(d.rows) ? d.rows : [];
    const unjudged = [];
    const items = [];
    rows.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      if (r.complete === false) {
        // 摘要自己说了「缺字段就不拼半句」——这里**不替它补半句**，只记没判。
        unjudged.push({ lineKey: clean(r.lineKey, 80), why: '摘要缺字段（' + (Array.isArray(r.missing) ? r.missing.join(' + ') : '未标注') + '），本面不替它拼' });
        return;
      }
      const text = String(r.sentence || '');
      if (!text) {
        unjudged.push({ lineKey: clean(r.lineKey, 80), why: '摘要这一行没有句子' });
        return;
      }
      const key = String(r.lineKey || '');
      const urg = Object.prototype.hasOwnProperty.call(u.map, key) ? u.map[key] : null;
      items.push({
        lineKey: key,
        owner: clean(r.owner, 20),
        title: clean(r.title, 60),
        stageWord: clean(r.stageWord, 24),
        text: text,
        tokens: Math.max(0, Math.floor(bu.tokensOf(text))),
        overdueMs: urg,
        urgencyKnown: urg !== null
      });
    });

    // ④ 装配（v2.654.0 · EXV40-14 / EXV40-15）：同源只注一次 → 连续几轮没动的先不注 → 再算预算。
    //    两个过滤器都**缺席降级**：写它们的人不在场时照旧注入，并在 filters 里说清「这一层没判」，
    //    绝不把「没有去重器」读成「没有重复」、把「没有冷却器」读成「没有该冷的线」。
    const filters = {
      dedupe: { ok: false, reason: 'absent', why: 'engines/thread-dedupe.js 未装载 —— 这一层没判，不是没有重复' },
      cooldown: { ok: false, reason: 'absent', why: 'engines/thread-cooldown.js 未装载 —— 这一层没判，不是没有该冷的线' }
    };
    const skip = {};
    if (WA.threadDedupe && typeof WA.threadDedupe.groups === 'function') {
      let g = null;
      try { g = WA.threadDedupe.groups({ cap: 40 }); } catch (e) { g = null; fault('dedupe-throw'); }
      if (g && g.ok === true) {
        filters.dedupe = { ok: true, dups: (g.counts && g.counts.dups) || 0, alsoIn: (g.alsoIn || []).length, unjudged: (g.unjudged || []).length };
        (g.alsoIn || []).forEach(function (x) { (x.also || []).forEach(function (k) { skip[k] = 'dedupe'; }); });
      } else {
        filters.dedupe = { ok: false, reason: clean(String(g && g.reason), 40) || 'dedupe-unavailable', why: String((g && g.why) || '去重面没给账 —— 没判') };
      }
    }
    if (WA.threadCooldown && typeof WA.threadCooldown.view === 'function') {
      const rr = (o.round === undefined || o.round === null) ? null : Number(o.round);
      if (rr === null) {
        // 没给轮次就不猜：冷却这一层「没判」，而不是「都不冷」。
        filters.cooldown = { ok: false, reason: 'round-absent', why: '调用方没给 round —— 算不出「连续几轮没动」，这一层没判' };
      } else {
        let cd = null;
        try { cd = WA.threadCooldown.view({ round: rr, idleRounds: o.idleRounds, touched: o.touched }); } catch (e) { cd = null; fault('cooldown-throw'); }
        if (cd && cd.ok === true) {
          filters.cooldown = { ok: true, cooled: (cd.cooled || []).length, warm: (cd.warm || []).length, unknown: (cd.unknown || []).length, touchKnown: cd.touchKnown === true };
          (cd.cooled || []).forEach(function (x) { skip[x.lineKey] = 'cooldown'; });
        } else {
          filters.cooldown = { ok: false, reason: clean(String(cd && cd.reason), 40) || 'cooldown-unavailable', why: String((cd && cd.why) || '冷却面没给账 —— 没判') };
        }
      }
    }
    const filtered = [];
    const itemsIn = items.filter(function (x) {
      if (skip[x.lineKey]) { filtered.push({ lineKey: x.lineKey, by: skip[x.lineKey] }); return false; }
      return true;
    });
    items.length = 0;
    itemsIn.forEach(function (x) { items.push(x); });
    // ④ 排序：已过期最久的先留；有锚未到期的其次（按剩余天数少的先）；没有锚的最后。
    //    同档内保持 digest 给的顺序（稳定排序，不另立次序）。
    const tier = function (x) {
      if (x.overdueMs === null) return 2;
      return x.overdueMs > 0 ? 0 : 1;
    };
    items.forEach(function (x, i) { x.__i = i; });
    items.sort(function (a, b) {
      const dTier = tier(a) - tier(b);
      if (dTier !== 0) return dTier;
      if (a.overdueMs !== null && b.overdueMs !== null && a.overdueMs !== b.overdueMs) return b.overdueMs - a.overdueMs;
      return a.__i - b.__i;
    });

    const budget = bu.budget;
    const lines = [], kept = [], folded = [], dropped = [];
    let used = 0, saved = 0, tokensTotal = 0;

    items.forEach(function (x) {
      tokensTotal += x.tokens;
      if (x.tokens === 0) return;                     // 空句不算吃掉预算
      if (used + x.tokens <= budget) {
        used += x.tokens;
        lines.push({ lineKey: x.lineKey, owner: x.owner, title: x.title, text: x.text, tokens: x.tokens, state: 'kept', why: '' });
        kept.push(x.lineKey);
        return;
      }
      // 放不下 ⇒ 折叠（保留标题+阶段，玩家还认得出是哪条线）
      const ft = foldText(x);
      const fTokens = ft ? Math.max(0, Math.floor(bu.tokensOf(ft))) : 0;
      if (ft && fTokens > 0 && fTokens >= FOLD_FLOOR && used + fTokens <= budget) {
        used += fTokens;
        saved += Math.max(0, x.tokens - fTokens);
        lines.push({ lineKey: x.lineKey, owner: x.owner, title: x.title, text: ft, tokens: fTokens, state: 'folded', why: '预算不够，折成「标题（阶段）」：省 ' + (x.tokens - fTokens) + ' token' });
        folded.push({ lineKey: x.lineKey, from: x.tokens, to: fTokens, saved: x.tokens - fTokens });
        return;
      }
      // 折叠也放不下（或折完认不出）⇒ 丢弃，并说清是预算问题
      lines.push({ lineKey: x.lineKey, owner: x.owner, title: x.title, text: '', tokens: 0, state: 'dropped', why: ft ? '折叠后仍超出预算（剩 ' + (budget - used) + '，折叠后 ' + fTokens + '）' : '摘要里没有标题，折叠形态认不出是哪条线' });
      dropped.push({ lineKey: x.lineKey, tokens: x.tokens, why: ft ? 'no-budget-after-fold' : 'no-title-to-fold' });
    });

    const shown = lines.slice(0, cap);
    stat.plans++;
    stat.kept += kept.length;
    stat.folded += folded.length;
    stat.dropped += dropped.length;
    stat.lastReason = dropped.length ? 'dropped' : (folded.length ? 'folded' : 'ok');

    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      budget: budget,
      budgetFrom: bu.from,
      lines: shown,
      kept: kept.slice(),
      folded: folded.slice(),
      dropped: dropped.slice(),
      used: used,
      saved: saved,
      tokensTotal: tokensTotal,
      urgencyKnown: u.known,
      urgencyWhy: u.why,
      unjudged: unjudged,
      filters: filters,
      filtered: filtered,
      clean: lines.length === 0,
      truncated: lines.length > shown.length,
      hidden: Math.max(0, lines.length - shown.length),
      hint: '折叠只省 token，不删线：每条线在账上仍然在，只是这一轮注入里换成了「标题（阶段）」'
    };
  }

  WA.threadInjectBudget = {
    VERSION: VERSION,
    CAP: CAP,
    FOLD_FLOOR: FOLD_FLOOR,
    budgetView: budgetView,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-inject-budget.js', { kind: 'engine', ver: VERSION });
  }
})();
