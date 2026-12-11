/**
 * WorldAxis engines/thread-churn.js (v2.654.0) — EXV40-06 线变更
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `ledger` 记的是**世界级**变化摘要；`world-changes` 记的是**整体**差分快照。
 *   **没有一处按「线」记「这一轮谁被动过」** —— 玩家问「上一轮世界碰了哪几条线」，
 *   只能自己去四本账里一页页翻；作者回看「这条线是什么时候动起来的」也无处可查。
 *
 * ── 本模块只做一件事：把四源**现成**的时间戳/轮次戳，按一个窗口重放 ──
 *   `build({ round })` 或 `build({ since })`。逐条报
 *   `{ lineKey, owner, title, stage, stageWord, at, round, stamp }`。
 *   这里的关键词是「现成」：本模块**不新增任何写口**，只读 owner 已经盖下的戳。
 *
 * ── 最关键的一条：**不编 `from`、不编 `by`** ────────────────────────
 *   实测四源：`threads` 有 `updatedAt`、`foreshadow` 有 `updatedAt`/`round`、
 *   `eccentricThreads` 有 `updatedAt`、`threadSprout` 有 `at`/`round`。
 *   **没有任何一家留「上一阶段」字段，也没有任何一家留「谁动的」字段**
 *   （`eccentricThreads.history` 是容量挤出史，不是阶段变迁史 —— 名字像，用途不同，别误用）。
 *   故逐行 `from: null` + `fromKnown: false` + `by: 'unknown'`，并在 `gaps` 里逐条认账。
 *   本模块**没有**任何 `prevStage` / `guessFrom` 之类的猜测通道：猜错一次，
 *   玩家就会以为「这条线是从结案倒回在查的」—— 那是比不显示更坏的错。
 *   要补这一半，得由 owner 在**写口**盖戳（那是 owner 的活，不是读口的活）。
 *
 * ── 九条否定式边界（本模块存在的全部理由）──────────────────────────
 *   ① **零写**：不 store.transact、不改任何一条线、不动 stat 的写计数器。
 *   ② **不给窗口就不猜**：`round` / `since` 都没给 ⇒ `ok:false, reason:'no-window'`。
 *      「最近改的几条」不是「本轮动的线」，两者不许互相冒充。
 *   ③ **逐字相等判窗口**：`Number(t.round) === R` 或 `stamp >= since`，
 *      不做「大概在这轮」「差不多这一小时」。
 *   ④ **答不出话的账逐条点名**（`blind[]`）：只有毫秒戳的 owner 在 `round` 窗口下
 *      如实认账，**不静默算成「本轮没动」** —— 「没动」和「问不出」是两件事。
 *   ⑤ **依据要报**：每行带 `stamp`（`updatedAt` / `at` / `round`），说明「凭什么说它动过」。
 *   ⑥ **有界**：cap 默认 40，超出报 `truncated/hidden`。
 *   ⑦ **缺席逐条点名**：容器整个不在就写清，不静默当「没有变更」。
 *   ⑧ **零模型**：不调模型、不做「这条线看起来动过」的推断。
 *   ⑨ **范围写死并导出**：暗流（`current`）不进本模块 —— 它的 visibility 是每轮算式的结果，
 *      没有「被谁动过」这件事（见 `EXCLUDED`，随 `SCOPE` 一起导出，供专锁钉住）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 120;
  const stat = { builds: 0, touched: 0, blind: 0, lastReason: '', faults: {} };

  /** 不进本模块的 owner：理由写在这里，也随 `SCOPE.excluded` 导出（不写第二份词表）。 */
  const EXCLUDED = {
    current: '暗流（current）的可见度是本轮算出来的，不存在「这一轮谁动了它」'
  };

  function num(v) { if (v === null || v === undefined || v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null; }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 90); }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try { const t = Number(WA.clock && WA.clock.now('threadChurn')); return Number.isFinite(t) && t > 0 ? t : 0; }
    catch (e) { return 0; }
  }
  function snap() {
    try { return (WA.store && WA.store.get) ? (WA.store.get() || {}) : null; }
    catch (e) { return null; }
  }

  /**
   * 参与本模块的 owner 名单：**取 `threadIndex.OWNERS` 再剔掉 EXCLUDED**。
   * 为什么这样取：四源名单与顺序已经在 `thread-index` 里定过一次（铁律 7：不写第二份）。
   * `thread-index` 没装载时回落四个真源 owner —— 这是**保底**，不是第二套定义。
   */
  function owners() {
    const ix = WA.threadIndex;
    const all = (ix && Array.isArray(ix.OWNERS) && ix.OWNERS.length)
      ? ix.OWNERS.slice()
      : ['foreshadow', 'threads', 'eccentric', 'sprout'];
    return all.filter(function (k) { return !EXCLUDED[k]; });
  }

  /**
   * 阶段词表：**不在这里再造一份**。`thread-index` 已经把四源各自的 stage 词归一过
   * （FS_STAGE / TH_STAGE / SP_STAGE / STAGE_LABELS），这里按 lineKey 去那张表里取。
   * 取不到就回落原始 stage 码 —— 回落是「如实报码」，不是「猜个中文」。
   */
  function wordMap() {
    const m = {};
    try {
      const ix = (WA.threadIndex && typeof WA.threadIndex.build === 'function') ? WA.threadIndex.build({ cap: 200 }) : null;
      if (ix && ix.ok === true && Array.isArray(ix.lines)) {
        ix.lines.forEach(function (l) {
          if (l && l.lineKey) m[String(l.lineKey)] = String(l.stageWord == null ? '' : l.stageWord);
        });
      }
    } catch (e) { fault('index-read-failed'); }
    return m;
  }

  /**
   * 逐源收集候选行。**每源读自己的真源**，因为封装口（`threads.listView` / `threadSprout.view`）
   * 都刻意不回传时间戳（界面不该按毫秒排事）—— 判「这轮谁被动过」只能读真源。
   * 返回 { rows, absent, noStamp }。每行形状：
   *   { owner, ref, title, stage, at, round, stamp }
   */
  function collect(s) {
    const rows = [], absent = [], noStamp = [];

    // ── threads：悬案 ──
    if (Array.isArray(s.threads)) {
      s.threads.forEach(function (t, i) {
        if (!t || typeof t !== 'object') return;
        const at = num(t.updatedAt), rd = num(t.round);
        rows.push({ owner: 'threads', ref: String(t.id || ('t' + i)),
          title: clean(t.question, 90) || '（未命名）', stage: String(t.status || 'open'),
          at: at, round: rd, stamp: (at !== null ? 'updatedAt' : (rd !== null ? 'round' : '')) });
      });
    } else {
      absent.push({ source: 'threads', why: 'store.threads 不在（这局还没立过案）—— 不等于「本轮没动过线」' });
    }

    // ── foreshadow：伏笔 ──
    const fsList = (s.memory && Array.isArray(s.memory.foreshadows)) ? s.memory.foreshadows : null;
    if (fsList) {
      fsList.forEach(function (f, i) {
        if (!f || typeof f !== 'object') return;
        const at = (num(f.updatedAt) !== null ? num(f.updatedAt) : num(f.at));
        const rd = num(f.round);
        rows.push({ owner: 'foreshadow', ref: String(f.id || ('f' + i)),
          title: clean(f.content || f.title, 90) || '（未命名）', stage: String(f.status || 'waiting'),
          at: at, round: rd, stamp: (at !== null ? 'updatedAt' : (rd !== null ? 'round' : '')) });
      });
    } else {
      absent.push({ source: 'foreshadow', why: 'memory.foreshadows 缺席 —— 不等于「本轮没动过伏笔」' });
    }

    // ── eccentric：市井怪谈（真源是 { threads: [] } 容器，不是数组） ──
    const ec = s.eccentricThreads;
    const ecArr = (ec && Array.isArray(ec.threads)) ? ec.threads : null;
    if (ecArr) {
      ecArr.forEach(function (t, i) {
        if (!t || typeof t !== 'object') return;
        const at = num(t.updatedAt);
        rows.push({ owner: 'eccentric', ref: String(t.id || ('e' + i)),
          title: clean(t.title, 90) || '（未命名）', stage: String(t.stage || ''),
          at: at, round: null, stamp: (at !== null ? 'updatedAt' : '') });
      });
    } else {
      absent.push({ source: 'eccentric', why: 'eccentricThreads.threads 缺席 —— 不等于「本轮没动过怪谈」' });
    }

    // ── sprout：支线萌芽（存在 currents 里，kind:'seed'；与 thread-index 同一判据） ──
    if (Array.isArray(s.currents)) {
      s.currents.forEach(function (t, i) {
        if (!t || typeof t !== 'object' || t.kind !== 'seed') return;
        const at = num(t.at), rd = num(t.round);
        rows.push({ owner: 'sprout', ref: String(t.id || ('s' + i)),
          title: clean(t.title || t.hook, 90) || '（未命名）', stage: String(t.stage || ''),
          at: at, round: rd, stamp: (rd !== null ? 'round' : (at !== null ? 'at' : '')) });
      });
    } else {
      absent.push({ source: 'sprout', why: 'store.currents 不在 —— 不等于「本轮没发芽」' });
    }

    return { rows: rows, absent: absent, noStamp: noStamp };
  }

  /** 各 owner 手里到底有什么戳 —— 用于 `blind[]` 的逐条认账，不猜。 */
  function stampProfile(rows) {
    const p = {};
    rows.forEach(function (r) {
      const x = p[r.owner] = p[r.owner] || { count: 0, withMs: 0, withRound: 0 };
      x.count++;
      if (r.at !== null) x.withMs++;
      if (r.round !== null) x.withRound++;
    });
    return p;
  }

  function build(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || 40)));
    const R = num(o.round), SINCE = num(o.since);
    const s = snap();
    if (!s) {
      fault('store-absent');
      return { ok: false, reason: 'store-absent', rows: [], counts: {}, absent: [{ source: 'store', why: '读不到世界快照' }],
        blind: [], gaps: [], window: { kind: 'none', value: null }, cap: cap, truncated: false, hidden: 0 };
    }
    if (R === null && SINCE === null) {
      fault('no-window');
      return { ok: false, reason: 'no-window', rows: [], counts: {}, absent: [], blind: [], gaps: [],
        window: { kind: 'none', value: null }, cap: cap, truncated: false, hidden: 0,
        hint: '不给窗口就不猜：要 round 或 since。「最近改的几条」不是「本轮动的线」' };
    }

    const kind = (R !== null) ? 'round' : 'since';
    const value = (R !== null) ? R : SINCE;
    const c = collect(s);
    const prof = stampProfile(c.rows);
    const names = owners();
    const words = wordMap();

    const blind = [];
    names.forEach(function (k) {
      const st = prof[k];
      if (!st) return; // 这一源根本没装或根本没条目：absent 已经点名，不重复
      if (kind === 'round' && st.withRound === 0) {
        blind.push({ owner: k, why: '只盖了毫秒戳（updatedAt / at），没有轮次戳 —— 按轮问不出话', canAnswer: 'since' });
        fault('blind-round:' + k);
      }
      if (kind === 'since' && st.withMs === 0) {
        blind.push({ owner: k, why: '没有毫秒戳 —— 按时间窗问不出话', canAnswer: 'round' });
        fault('blind-since:' + k);
      }
    });

    const matched = c.rows.filter(function (r) {
      if (kind === 'round') return r.round !== null && r.round === R;
      return r.at !== null && r.at >= SINCE;
    });

    matched.sort(function (x, y) {
      const ax = x.at === null ? -1 : x.at, ay = y.at === null ? -1 : y.at;
      if (ay !== ax) return ay - ax;                      // 最近的在前
      if (x.owner !== y.owner) return x.owner < y.owner ? -1 : 1;
      return x.ref < y.ref ? -1 : 1;
    });

    const shown = matched.slice(0, cap).map(function (r) {
      const lineKey = r.owner + ':' + r.ref;
      return {
        lineKey: lineKey,
        owner: r.owner,
        ref: r.ref,
        title: r.title,
        stage: r.stage,
        stageWord: words[lineKey] || r.stage,
        at: r.at,
        round: r.round,
        stamp: r.stamp,
        // ── 三格空白，全部是**有意的**，专锁反向判据钉住 ──
        from: null,
        fromKnown: false,
        by: 'unknown'
      };
    });

    const byOwner = {};
    shown.forEach(function (r) { byOwner[r.owner] = (byOwner[r.owner] || 0) + 1; });

    stat.builds++;
    stat.touched += shown.length;
    stat.blind = blind.length;
    stat.lastReason = (c.absent.length || blind.length) ? 'partial' : 'ok';

    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      window: { kind: kind, value: value },
      rows: shown,
      counts: {
        scanned: c.rows.length,
        touched: matched.length,
        shown: shown.length,
        byOwner: byOwner,
        blindOwners: blind.length,
        stampKinds: { withMs: c.rows.filter(function (r) { return r.at !== null; }).length,
          withRound: c.rows.filter(function (r) { return r.round !== null; }).length }
      },
      blind: blind,
      absent: c.absent,
      gaps: [
        { code: 'no-from', why: '四源都没有「上一阶段」字段 —— 能报「现在在哪」，报不出「从哪来」' },
        { code: 'no-by', why: '四源都没有「谁动的」字段 —— 每行 by 一律 unknown，不按调用方猜' }
      ],
      cap: cap,
      truncated: matched.length > shown.length,
      hidden: Math.max(0, matched.length - shown.length),
      hint: '本模块只回答「这一轮谁被动过、现在在哪」。from/by 四源没记，不补'
    };
  }

  WA.threadChurn = {
    VERSION: VERSION,
    SCOPE: { owners: owners, excluded: Object.assign({}, EXCLUDED) },
    build: build,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-churn.js', { kind: 'engine', ver: VERSION });
  }
})();
