/**
 * WorldAxis engines/thread-conflict.js (v2.654.0) — EXV40-05 线冲突
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `memory-conflict` 裁决的是**同一件事的多份记忆说法**（调用方把 claims 送上来它才排）；
 *   `threads.converge` 报的是**同一桩案子里**线索互相打脸（案内净分）；
 *   `misbelief` 管某人信了个假命题。
 *   **跨案的矛盾说法**（A 案说人死了、B 案说他跑了）——没有任何一处看得见。
 *
 * ── 本模块只做一件事（而且只做机械可判的那一种）────────────────────
 *   同一 `subject`（对象）下**两桩不同的悬案**，一边全是支持线索、另一边全是反证线索
 *   ⇒ 报出一对冲突。**只认逐字相等的 subject**：不做语义相似、不做实体链接。
 *
 * ── 九条否定式边界（本模块存在的全部理由）──────────────────────────
 *   ① **零写**：不 store.transact、不改任何一案的字段。
 *   ② **不裁决**：只列「这两案证据反向」，**不说谁对**——裁决权在正文与玩家。
 *   ③ **不删不并**：两案各自原样留在账上（`threads.js` 已对案内线索立过同名禁令，
 *      本模块把同一条禁令延伸到**案与案之间**）。
 *   ④ **不做语义归一**：subject 先 **trim 首尾空白**，然后逐字相等 —— 不去中间空格、
 *      不做同音/包含/同义词匹配。trim 是排版卫生（手输多一个空格很常见），
 *      语义归一则是猜；猜错一次就会把两条不相干的线判成「打脸」。
 *   ⑤ **不做语义判断**：「支持 vs 反证」用 owner 自己的 polarity 字段，
 *      本模块不看 claim 文本内容。
 *   ⑥ **单边不算**：两案都只有支持线索、或都只有反证线索 ⇒ 不是冲突。
 *   ⑦ **缺席逐条点名**：`threads` 的容器不在就写清，不静默当「没有冲突」。
 *   ⑧ **有界**：pair cap 默认 60，超出报 `truncated/hidden`。
 *   ⑨ **零模型、零时钟外写**：`at` 只读 clock，取不到落 0。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 60;
  const MAX_CLAIMS_PER_SIDE = 2;
  const stat = { builds: 0, pairs: 0, absent: 0, lastReason: '', faults: {} };

  function num(v) { if (v === null || v === undefined || v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null; }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 90); }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try { const t = Number(WA.clock && WA.clock.now('threadConflict')); return Number.isFinite(t) && t > 0 ? t : 0; }
    catch (e) { return 0; }
  }
  function snap() {
    try { return (WA.store && WA.store.get) ? (WA.store.get() || {}) : null; }
    catch (e) { return null; }
  }

  /** 一案的极性盘点：支持/反证的条数与代表说法（各不超过两条）。 */
  function polarityOf(t) {
    const leads = Array.isArray(t && t.leads) ? t.leads : [];
    const sup = [], ref = [];
    leads.forEach(function (l) {
      if (!l) return;
      const pol = String(l.polarity || '');
      const claim = clean(l.claim, 60);
      if (!claim) return;
      if (pol === 'support') sup.push(claim);
      else if (pol === 'refute') ref.push(claim);
    });
    return {
      support: sup.length, refutes: ref.length,
      supportClaims: sup.slice(0, MAX_CLAIMS_PER_SIDE),
      refuteClaims: ref.slice(0, MAX_CLAIMS_PER_SIDE)
    };
  }

  function build(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || CAP)));
    const s = snap();
    const absent = [];
    if (!s) {
      fault('store-absent');
      return { ok: false, reason: 'store-absent', pairs: [], counts: {}, absent: [{ source: 'store', why: '读不到世界快照' }], cap: cap, truncated: false, hidden: 0 };
    }
    if (!Array.isArray(s.threads)) {
      absent.push({ source: 'threads', why: 'store.threads 不在（这局还没立过案）—— 这是「没立过案」，不是「没有冲突」' });
    }

    const cases = (Array.isArray(s.threads) ? s.threads : []).filter(function (t) {
      return t && typeof t === 'object' && clean(t.subject, 40);
    });
    const groups = {};
    cases.forEach(function (t) { (groups[clean(t.subject, 40)] = groups[clean(t.subject, 40)] || []).push(t); });

    const pairs = [];
    let subjects = 0, multi = 0;
    Object.keys(groups).sort().forEach(function (subject) {
      subjects++;
      const list = groups[subject];
      if (list.length < 2) return;
      multi++;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j];
          const pa = polarityOf(a), pb = polarityOf(b);
          const aPos = pa.support > 0, aNeg = pa.refutes > 0;
          const bPos = pb.support > 0, bNeg = pb.refutes > 0;
          // 单边不算冲突：必须有「一边偏支持、另一边偏反证」的交叉。
          const cross = (aPos && bNeg && !aNeg && !bPos) || (aNeg && bPos && !aPos && !bNeg);
          if (!cross) continue;
          pairs.push({
            subject: subject,
            a: { caseId: clean(a.id, 40), question: clean(a.question, 90), status: clean(a.status, 20), support: pa.support, refutes: pa.refutes, claims: pa.supportClaims.concat(pa.refuteClaims) },
            b: { caseId: clean(b.id, 40), question: clean(b.question, 90), status: clean(b.status, 20), support: pb.support, refutes: pb.refutes, claims: pb.supportClaims.concat(pb.refuteClaims) },
            why: '同一对象（' + subject + '）下两案的线索反向：一案只有支持、一案只有反证'
          });
        }
      }
    });

    pairs.sort(function (x, y) {
      if (x.subject !== y.subject) return x.subject < y.subject ? -1 : 1;
      return String(x.a.caseId + x.b.caseId) < String(y.a.caseId + y.b.caseId) ? -1 : 1;
    });
    const shown = pairs.slice(0, cap);

    stat.builds++;
    stat.pairs += shown.length;
    stat.absent = absent.length;
    stat.lastReason = absent.length ? 'partial' : 'ok';
    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      pairs: shown,
      counts: { subjects: subjects, multiCaseSubjects: multi, pairs: pairs.length, casesScanned: cases.length },
      absent: absent,
      cap: cap,
      truncated: pairs.length > shown.length,
      hidden: Math.max(0, pairs.length - shown.length),
      verdict: 'not-adjudicated'
    };
  }

  WA.threadConflict = {
    VERSION: VERSION,
    build: build,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-conflict.js', { kind: 'engine', ver: VERSION });
  }
})();