/**
 * WorldAxis engines/thread-health.js (v2.654.0) — EXV40-17 线账健康
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   线轴（`thread-index`）已经把五源归一成一张只读行表，玩家面与作者面各读一份。
 *   但**没有任何一处回答「这张表自己有没有病」**：
 *     · 两条线撞成同一个 `lineKey`（owner 内部 id 重复，或两个源用了同一个 id）；
 *     · 一条线连编号都没有（`ref` 空 ⇒ lineKey 退化成 `owner:?`，多条直接撞死）；
 *     · 一条线的 `stage` 不在**它自己那本账**的词表里（词写歪了 / owner 换了词表）；
 *     · 线多到一眼看不完（截断），而没人说「你只看了多少」；
 *     · 某个源根本没接上（缺席），却被当成「那个源没有线」。
 *   这五件事**都不是「线的内容」**，全是账面的毛病 —— 所以单开一口来判。
 *
 * ── 本模块只做一件事 ───────────────────────────────────────────────
 *   `scan()` 读一次 `threadIndex.build()`，把上列**五类缺陷**逐条点出来：
 *     `dup-line` / `no-ref` / `stage-out` / `cap-hit` / `source-absent`
 *   另给 `unjudged[]`（哪几本账本口**不替它判**阶段）。**只读，不落盘。**
 *
 * ── 七条否定式边界（本模块存在的全部理由）──────────────────────────
 *   ① **零写、零直读**：不碰 store、不落盘、不改 owner 字段；连 store 都不直接读 ——
 *      只读 `threadIndex.build()` 这一层归一结果。谁是真源由索引那一层负责。
 *   ② **不造第二份阶段词表**：`stage` 判据只用索引已给出的**可判信号**
 *      `stageWord === stage`（词表里没这个词 ⇒ 回落原文）。本模块**不带任何
 *      中文阶段名、不带任何 owner 的阶段枚举**。词表归 owner，永远。
 *   ③ **判不出就报「没判」**：某本账一行都认不出阶段词（如暗流 `current`，
 *      索引对它就是原样回落），则整本进 `unjudged[]`，**不逐行报假缺陷**。
 *      宁可少报一条，不冤枉一个 owner。
 *   ④ **不折算分数**：不产「健康分」「健康度」。分数会掩盖是哪一类在烂。
 *   ⑤ **不修**：本模块只点名，不改、不删、不合并、不补 id —— 修是 owner 的事。
 *   ⑥ **有界**：逐条缺陷最多报 `FAULT_CAP` 条，超出如实报 `dropped`。
 *   ⑦ **缺席逐条点名**：`source-absent` 一条一行，写明是哪个源、为什么 ——
 *      「合不上」与「那个源没有线」在画面上必须分开。
 *
 * ── 与邻居的分工（别重复造）────────────────────────────────────────
 *   · `thread-index`  ：把五源摊成一张表（**行是什么**）
 *   · `thread-health` ：判这张表自己有没有病（**表对不对**）← 本模块
 *   · `thread-export` ：把这张表抄出去（**表给谁看**）
 *   · `thread-anchor` ：跨源同源判定（**两条线是不是一件事**）
 *   健康判据**不依赖**锚：锚要判「同源」，健康只判「账面自相矛盾」。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 200;        // 扫几行（与索引上限一致，索引本来就只给这么多）
  const FAULT_CAP = 40;   // 逐条缺陷最多报几条
  const CODES = ['dup-line', 'no-ref', 'stage-out', 'cap-hit', 'source-absent'];

  const stat = { scans: 0, scanned: 0, faults: 0, dropped: 0, lastReason: '', byCode: {} };

  function clean(v, n) {
    if (typeof v !== 'string') return '';
    return v.slice(0, n || 120);
  }
  function num(v) {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }
  function zeroCounts() {
    return { dupLine: 0, noRef: 0, stageOut: 0, capHit: 0, absent: 0 };
  }
  function nowAt() {
    try {
      const t = Number(WA.clock && WA.clock.now('threadHealth'));
      return Number.isFinite(t) ? t : 0;
    } catch (e) { return 0; }
  }
  function bump(code) { stat.byCode[code] = (stat.byCode[code] || 0) + 1; }

  /** 判不了就拒收：`faults: []` 不是「没病」，是「没判」—— 调用方必须分开念。 */
  function refuse(code, why) {
    stat.lastReason = code;
    bump(code);
    return {
      ok: false,
      reason: code,
      why: why,
      scanned: 0,
      indexTotal: 0,
      counts: zeroCounts(),
      total: 0,
      faults: [],
      dropped: 0,
      unjudged: [],
      absent: [],
      cap: CAP,
      clean: false,
      truncated: false,
      hidden: 0
    };
  }

  /**
   * 判一张线轴表有没有病。只读 `threadIndex.build()`。
   *
   *   opt.cap — 这一眼最多扫几行（默认与索引上限同为 200）
   *
   * 返回 `ok:true` 时 `clean` 才可信；`ok:false` 表示**没判**（不是没病）。
   */
  function scan(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || CAP)));

    const ix = WA.threadIndex;
    if (!ix || typeof ix.build !== 'function') {
      return refuse('index-absent',
        '线轴索引未装载（engines/thread-index.js）—— 这不是「线都健康」，是这一面判不了');
    }

    let b = null;
    try { b = ix.build({ cap: CAP }); }
    catch (e) { return refuse('index-throw', '线轴索引抛错：' + clean(errOf(e), 160)); }
    if (!b || b.ok !== true) {
      const code = clean(b && b.reason, 40) || 'index-unavailable';
      return refuse(code, '线轴索引没给出账（' + code + '）—— 没判，不是没病');
    }

    const given = Array.isArray(b.lines) ? b.lines : [];
    const rows = given.slice(0, cap);
    const counts = zeroCounts();
    const faults = [];
    let dropped = 0;

    function push(f) {
      if (faults.length < FAULT_CAP) faults.push(f);
      else dropped++;
    }

    // ── 先判「这本账认不认得出阶段词」：任一行 stageWord !== stage ⇒ 认得出 ──
    //   这是索引层已经给出的可判信号，本模块不需要知道词表是谁的、长什么样。
    const judgeable = {};
    rows.forEach(function (r) {
      const ow = String((r && r.owner) || '');
      if (!(ow in judgeable)) judgeable[ow] = false;
      const st = String(r.stage == null ? '' : r.stage);
      const sw = String(r.stageWord == null ? '' : r.stageWord);
      if (st !== sw) judgeable[ow] = true;
    });

    // ── 逐行判三类（dup-line / no-ref / stage-out） ──
    const seen = {};
    rows.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      const ow = String(r.owner || '');
      const key = String(r.lineKey || '');

      if (seen[key]) {
        seen[key] += 1;
        counts.dupLine++;
        push({ code: 'dup-line', lineKey: clean(key, 80), owner: ow,
          detail: '同一 lineKey 第 ' + seen[key] + ' 次出现（不合并：两条线就是两条线）' });
      } else {
        seen[key] = 1;
      }

      const ref = String(r.ref == null ? '' : r.ref);
      if (!ref) {
        counts.noRef++;
        push({ code: 'no-ref', lineKey: clean(key, 80), owner: ow,
          detail: '这条线没有编号，只能认成 ' + clean(key, 40) + '（owner 没给 id）' });
      }

      if (judgeable[ow]) {
        const st = String(r.stage == null ? '' : r.stage);
        const sw = String(r.stageWord == null ? '' : r.stageWord);
        if (!st) {
          counts.stageOut++;
          push({ code: 'stage-out', sub: 'empty', lineKey: clean(key, 80), owner: ow,
            detail: '这条线没有阶段（不是词表外，是没填）' });
        } else if (sw === st) {
          counts.stageOut++;
          push({ code: 'stage-out', sub: 'unlisted', lineKey: clean(key, 80), owner: ow,
            detail: '阶段「' + clean(st, 40) + '」不在 ' + ow + ' 自己的词表里（索引只能回落原文）' });
        }
      }
    });

    // ── 两条总账（cap-hit / source-absent） ──
    const hiddenRows = Math.max(num(b.hidden), given.length - rows.length);
    if (b.truncated === true || given.length > rows.length) {
      counts.capHit++;
      push({ code: 'cap-hit', owner: '',
        detail: '这一眼只看了 ' + rows.length + ' 条，另有 ' + hiddenRows + ' 条没看（截断不是总数）' });
    }

    const absent = (Array.isArray(b.absent) ? b.absent : []).map(function (x) {
      return { source: clean(x && x.source, 40), why: clean(x && x.why, 120) };
    });
    absent.forEach(function (x) {
      counts.absent++;
      push({ code: 'source-absent', owner: x.source,
        detail: '源「' + x.source + '」合不上：' + (x.why || '未给理由') + '（这不是「那个源没有线」）' });
    });

    // ── unjudged：一行都认不出阶段词的账本，本口不替它判 ──
    const owners = Array.isArray(ix.OWNERS) ? ix.OWNERS : [];
    const rank = {};
    owners.forEach(function (k, i) { rank[k] = i; });
    const unjudged = [];
    rows.forEach(function (r) {
      const ow = String((r && r.owner) || '');
      if (!ow) return;
      if (judgeable[ow] === false && unjudged.indexOf(ow) < 0) unjudged.push(ow);
    });
    unjudged.sort(function (a, c) {
      const ra = rank[a] == null ? 9 : rank[a];
      const rc = rank[c] == null ? 9 : rank[c];
      return ra - rc;
    });

    const total = counts.dupLine + counts.noRef + counts.stageOut + counts.capHit + counts.absent;

    stat.scans++;
    stat.scanned = rows.length;
    stat.faults = total;
    stat.dropped += dropped;
    stat.lastReason = total ? 'faults' : (absent.length ? 'partial' : 'ok');
    CODES.forEach(function (code) { if (!stat.byCode[code]) stat.byCode[code] = 0; });

    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      scanned: rows.length,
      indexTotal: num(b.counts && b.counts.total),
      counts: counts,
      total: total,
      faults: faults,
      dropped: dropped,
      unjudged: unjudged,
      absent: absent,
      cap: cap,
      clean: total === 0,
      truncated: b.truncated === true || given.length > rows.length,
      hidden: hiddenRows
    };
  }

  WA.threadHealth = {
    VERSION: VERSION,
    CODES: CODES.slice(),
    CAP: CAP,
    FAULT_CAP: FAULT_CAP,
    scan: scan,
    stat: function () {
      return Object.assign({}, stat, { byCode: Object.assign({}, stat.byCode) });
    }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-health.js', { kind: 'engine', ver: VERSION });
  }
})();
