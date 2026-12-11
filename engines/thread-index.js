/**
 * WorldAxis engines/thread-index.js (v2.654.0) — EXV40-02 线轴索引
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   线账有四本，各在各家，各有自己的 id 空间与阶段词：
 *     · `foreshadow`   — `memory.foreshadows`，状态 waiting/developing/triggered/recycled/dropped
 *     · `threads`      — 悬案，状态 open/stalled/resolved/abandoned（EXV40-01 起有 listView）
 *     · `eccentric`    — 市井怪谈，stage rumor_spark/entanglement/farce_climax/settled
 *     · `sprout`       — 支线萌芽，stage 候选/进行中/噪点（存在 `currents` 里，kind:'seed'）
 *     · `current`      — 暗流，stage 起线/延展/成形/收束/淡出，visibility 五档
 *   **没有任何一处把「同一件事在不同账里的对应」摊平过**：玩家面对五套词表，
 *   作者要回答「这一轮动了哪条线」也只能逐引擎翻。
 *
 * ── 本模块只做一件事 ───────────────────────────────────────────────
 *   把五源归一成一张**只读**的行表（`build()`），每行：
 *     `{ lineKey, owner, title, stage, stageWord, active, visibility, aware, evidence }`
 *   并给出按 owner / aware 的计数与缺席清单。**读时归一，不落盘。**
 *
 * ── 九条否定式边界（本模块存在的全部理由）──────────────────────────
 *   ① **零写**：不写 store、不落盘、不改任何 owner 的字段（owner 真源永远在各自引擎里）。
 *   ② **不合并**：一条线一行，`lineKey` 只用于标识，**不用于把两条并成一条**。
 *      跨源同源判定需要因果锚（EXV40-11），本模块不做。
 *   ③ **不裁决**：`aware` 只做**映射**（visibility 五档 → seen/trace/hidden/unknown），
 *      不判断「玩家该不该知道」；映射不出的报 unknown，不猜成正向。
 *   ④ **不排优先级**：只按 owner 分组与 active 排序；紧迫度归 `thread-deadline`。
 *   ⑤ **不补词表**：stageWord 取自各 owner 自己的映射；owner 没给就回落原文，
 *      不在这里新造第二份中文（第二份词表迟早与第一份漂移）。
 *   ⑥ **缺席逐条点名**：某源引擎没装载或读口缺，`absent[]` 写明是哪一条 ——
 *      「合不上」与「没有线」在画面上必须分开。
 *   ⑦ **有界**：总行数 cap（默认 200），超出如实报 `truncated/hidden`。
 *   ⑧ **零模型、零时钟外写**：`at` 只读 `WA.clock.now`，取不到就用 0（不落墙钟）。
 *   ⑨ **单次调用只读一次 store**：`build()` 内快照一次，避免同一屏两次读到不同世界。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 200;
  const OWNER_ORDER = ['foreshadow', 'threads', 'eccentric', 'sprout', 'current'];
  const FS_STAGE = { waiting: '埋下', developing: '发展中', triggered: '已触发', recycled: '已回收', dropped: '已弃' };
  const TH_STAGE = { open: '还在查', stalled: '悬置', resolved: '已结案', abandoned: '已放下' };
  const SP_STAGE = { '候选': '还没上钩', '进行中': '进行中', '噪点': '噪点' };
  const CURRENT_TERMINAL = ['已结束', 'closed', '已结案', '终局', 'recycled', 'dropped'];

  const stat = { builds: 0, lines: 0, absent: 0, lastReason: '', faults: {} };

  function clean(v, n) {
    if (typeof v !== 'string') return '';
    return v.slice(0, n || 120);
  }
  function num(v) {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try {
      const t = Number(WA.clock && WA.clock.now('threadIndex'));
      return Number.isFinite(t) ? t : 0;
    } catch (e) { return 0; }
  }

  /**
   * visibility → 玩家感知档。
   *   五档来源：world-seed 的 ['hidden','trace','known','direct','public']。
   *   trace 只有带 `public_trace` 才是「有迹可循」，否则等同看不见（不假装有迹）。
   */
  function awareOf(visibility, hasPublicTrace) {
    if (visibility === 'public' || visibility === 'known' || visibility === 'direct') return 'seen';
    if (visibility === 'trace') return hasPublicTrace ? 'trace' : 'hidden';
    if (visibility === 'hidden') return 'hidden';
    return 'unknown';
  }

  function rowOf(owner, ref, title, stage, stageWord, active, visibility, aware, evidence) {
    return {
      lineKey: owner + ':' + (ref || '?'),
      owner: owner,
      ref: String(ref || ''),
      title: clean(title, 90) || '（未命名）',
      stage: String(stage == null ? '' : stage),
      stageWord: String(stageWord == null ? (stage == null ? '' : stage) : stageWord),
      active: !!active,
      visibility: visibility == null ? 'unknown' : String(visibility),
      aware: aware || 'unknown',
      evidence: evidence || null
    };
  }

  function snap() {
    try { return (WA.store && WA.store.get) ? (WA.store.get() || {}) : null; }
    catch (e) { return null; }
  }

  function build(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || CAP)));
    const s = snap();
    if (!s) { fault('store-absent'); return { ok: false, reason: 'store-absent', lines: [], counts: {}, absent: [] }; }

    const lines = [];
    const absent = [];

    // ── foreshadow：memory.foreshadows（owner 无 list 导出，读真源） ──
    const fsList = (s.memory && Array.isArray(s.memory.foreshadows)) ? s.memory.foreshadows : null;
    if (fsList) {
      fsList.forEach(function (f, i) {
        if (!f || typeof f !== 'object') return;
        const st = String(f.status || 'waiting');
        const act = (st === 'waiting' || st === 'developing');
        lines.push(rowOf('foreshadow', f.id || ('f' + i), f.content || f.title,
          st, FS_STAGE[st] || st, act, 'known', 'seen', null));
      });
    } else {
      absent.push({ source: 'foreshadow', why: 'memory.foreshadows 缺席' });
    }

    // ── threads：listView()（EXV40-01） ──
    if (WA.threads && typeof WA.threads.listView === 'function') {
      let r = null;
      try { r = WA.threads.listView({ cap: 64 }); } catch (e) { r = null; fault('threads-read-failed'); }
      if (r && r.ok === true) {
        (r.rows || []).forEach(function (t) {
          const act = (t.status === 'open' || t.status === 'stalled');
          lines.push(rowOf('threads', t.id, t.question, t.status, TH_STAGE[t.status] || t.status,
            act, 'known', 'seen',
            { leadCount: num(t.leadCount), support: num(t.support), refutes: num(t.refutes), net: num(t.net) }));
        });
      } else {
        absent.push({ source: 'threads', why: (r && r.reason) || 'listView 未返回 ok' });
      }
    } else {
      absent.push({ source: 'threads', why: 'WA.threads.listView 缺席' });
    }

    // ── eccentric：市井怪谈 ──
    if (WA.eccentricThreads && typeof WA.eccentricThreads.listThreads === 'function') {
      let arr = null;
      try { arr = WA.eccentricThreads.listThreads(); } catch (e) { arr = null; fault('eccentric-read-failed'); }
      if (Array.isArray(arr)) {
        const SL = WA.eccentricThreads.STAGE_LABELS || {};
        arr.forEach(function (t, i) {
          if (!t || typeof t !== 'object') return;
          const st = String(t.stage || 'rumor_spark');
          lines.push(rowOf('eccentric', t.id || ('e' + i), t.title, st, SL[st] || st,
            st !== 'settled', 'trace', 'trace', { leadCount: Array.isArray(t.leads) ? t.leads.length : 0 }));
        });
      } else {
        absent.push({ source: 'eccentric', why: 'listThreads 抛错或非数组' });
      }
    } else {
      absent.push({ source: 'eccentric', why: 'WA.eccentricThreads.listThreads 缺席' });
    }

    // ── sprout：支线萌芽（存在 currents 里，kind:'seed'） ──
    const currents = Array.isArray(s.currents) ? s.currents : [];
    if (WA.threadSprout && typeof WA.threadSprout.view === 'function') {
      let v = null;
      try { v = WA.threadSprout.view(); } catch (e) { v = null; fault('sprout-read-failed'); }
      if (v && typeof v === 'object') {
        ['candidates', 'live', 'noise'].forEach(function (bucket) {
          (Array.isArray(v[bucket]) ? v[bucket] : []).forEach(function (t, i) {
            if (!t || typeof t !== 'object') return;
            const st = String(t.stage || (bucket === 'candidates' ? '候选' : bucket === 'live' ? '进行中' : '噪点'));
            lines.push(rowOf('sprout', t.id || (bucket + i), t.title || t.hook, st, SP_STAGE[st] || st,
              st !== '噪点', 'trace', 'trace',
              { cost: clean(t.cost, 60), ifIgnored: clean(t.ifIgnored, 60) }));
          });
        });
      } else {
        absent.push({ source: 'sprout', why: 'threadSprout.view 未返回对象' });
      }
    } else {
      absent.push({ source: 'sprout', why: 'WA.threadSprout.view 缺席' });
    }

    // ── current：暗流（**排除 seeds**，它们归 sprout，不许重复计两次） ──
    currents.forEach(function (c, i) {
      if (!c || typeof c !== 'object') return;
      if (c.kind === 'seed') return;
      const st = String(c.stage || '');
      const vis = c.visibility == null ? 'unknown' : String(c.visibility);
      const aware = awareOf(vis, !!c.public_trace);
      lines.push(rowOf('current', c.id || ('c' + i), c.title, st, st,
        CURRENT_TERMINAL.indexOf(st) < 0, vis, aware,
        { publicPlace: clean(c.publicPlace, 40) }));
    });

    // 排序：owner 顺序固定，同 owner 内 active 在前（保持各源原有先后 —— 不重排事实）
    const rank = {};
    OWNER_ORDER.forEach(function (k, i) { rank[k] = i; });
    const ordered = lines.slice().sort(function (a, b) {
      const ra = rank[a.owner] == null ? 9 : rank[a.owner];
      const rb = rank[b.owner] == null ? 9 : rank[b.owner];
      if (ra !== rb) return ra - rb;
      if (a.active !== b.active) return a.active ? -1 : 1;
      return 0;
    });

    const shown = ordered.slice(0, cap);
    const byOwner = {}, byAware = { seen: 0, trace: 0, hidden: 0, unknown: 0 };
    let active = 0;
    ordered.forEach(function (r) {
      byOwner[r.owner] = (byOwner[r.owner] || 0) + 1;
      byAware[r.aware] = (byAware[r.aware] || 0) + 1;
      if (r.active) active++;
    });

    stat.builds++;
    stat.lines += shown.length;
    stat.absent = absent.length;
    stat.lastReason = absent.length ? 'partial' : 'ok';
    if (absent.length) absent.forEach(function (a) { fault('absent:' + a.source); });

    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      lines: shown,
      counts: { total: ordered.length, active: active, byOwner: byOwner, byAware: byAware },
      absent: absent,
      cap: cap,
      truncated: ordered.length > shown.length,
      hidden: Math.max(0, ordered.length - shown.length)
    };
  }

  WA.threadIndex = {
    VERSION: VERSION,
    OWNERS: OWNER_ORDER.slice(),
    build: build,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-index.js', { kind: 'engine', ver: VERSION });
  }
})();