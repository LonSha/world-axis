/**
 * WorldAxis engines/epistemic-mask.js (v2.656.0) — 文本级知情遮罩（按句 · 可断言）
 *
 * ── 治的缺口（现场实测）────────────────────────────────────────────────
 *  注入链有三处「谁可以知道」的裁决面（`noesis.knows` / 四道屏障 / 本仓 V40 起的分帧），
 *  但它们**都只作用在条目级**：整条 fact / 世界书条目要么进、要么不进。而实测的泄露形态
 *  是**条目内部的一句**：一条「张家口风」条目里同时写着公开的集市日期与只有甲知道的
 *  密信内容，条目级裁决只能二选一 —— 放进来等于把密信给了所有人，砍掉等于集市也不存在。
 *  于是需要一个**文本级**的中间档：按句判定，把这一句换成 `〔未获知〕`，其余原样保留。
 *
 * ── 八条否定式边界（缺一条这一层就白做）────────────────────────────────
 *  ① **默认关闭**：`enabled:false`。改了注入文本就是改了模型看到的世界；一项会改文的
 *     能力不许默认生效 —— 用户没读文档就升级，等于替他决定了叙事口径。
 *  ② **unknown 放行、hidden 才遮**：判据三态（visible / hidden / unknown）。`unknown`
 *     （图里没登记 / 六源都没账 / 没有视角）**必须放行**：本仓反复治的就是「拿没数据冒充
 *     否决」，遮罩要是把「不知道」当「不许知道」，会把整篇正文遮成一片`〔未获知〕`。
 *     只有**明确 hidden** 才换字。
 *  ③ **并列最高分只要有一个不是 hidden 就放行**：锚词打分是启发式，不是裁决；启发式
 *     允许在「疑似」上保守，不允在「明确可见」上误伤。
 *  ④ **无候选原样**：一句里没有任何锚词命中 ⇒ 这句与任何事实无关，原样保留（不猜）。
 *  ⑤ **锚词至少两字**：单字锚（「剑」「城」）在一篇中文里几乎句句命中，整天遮罩等于
 *     把整篇都遮掉。设置里写 1 也按 2 执行（`anchorMin` 的下界是硬约束，不是提示）。
 *  ⑥ **标签外壳逐字保留**：`<world_axis_state>` / `<npc>` 这类标签**不参与切句与换字**。
 *     标签是宿主与面板的解析锚点，遮掉一个开标签会让整段渲染塌掉；所以先按标签切段，
 *     只对标签之间的纯文本做句级判定，最后逐字拼回。
 *  ⑦ **逐字可断言**：拼回结果必须能证明「除了被换掉的那几句，其余与原文逐字相同」。
 *     校验方式是**重建无遮罩串并与原串全等比较**（不是比长度：等长改写会漏过长度校验）。
 *     校验不过 ⇒ 返回**原文**并 `ok:false` —— 宁可这一轮不遮，不可交出一份改坏了的注入。
 *  ⑧ **不写任何账**：只读 `memory.facts`（经 `factsFromMemory`）/ `noesis` / 图；不落盘、
 *     不改条目、不改 memory、不写历史。遮罩是**读侧投影**，不是写入。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────────
 *   · 单边裁决仍是 `noesis.knows`（本模块默认裁决链的第二段），本模块不复制它。
 *   · 推断闭包与「为什么不可见」走 `epistemicGraph.visible`（显式传 `graphState` 时启用，
 *     或 `graphRuntime:true` 让它按 `fromNoesis` 现搭一份图）。图里没边 ⇒ unknown ⇒ 放行。
 *   · 句界走 `sentenceSplit.split`（引号感知）。模块缺席时如实降级（`degraded:true`），
 *     不假装有引号感知。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.656.0';

  const LS_KEY = 'worldaxis_epistemic_mask_settings_v1';
  const MASK_TOKEN = '〔未获知〕';
  const DEF = Object.freeze({
    enabled: false,        // 边界 ①：默认关闭
    token: MASK_TOKEN,
    anchorMin: 2,          // 边界 ⑤：下界硬约束 2
    closeBreaks: true,     // 遮罩要「尽量小的可判定片段」，故默认在真闭合引号处也断
    maxChars: 60000,       // 超长直接拒（不截断：截断会改文本）
    protectTags: true      // 边界 ⑥
  });
  const __REG = { key: LS_KEY, def: DEF, module: 'epistemicMask',
    bounds: { anchorMin: [2, 6], maxChars: [1000, 400000] } };
  // 与全仓同规格：**concat 不是「有表才 push」** —— 后者会让后加载的模块悄悄漏登记
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  function clampNum(v, lo, hi, dflt) {
    const n = Number(v);
    if (!isFinite(n)) return dflt;
    return Math.max(lo, Math.min(hi, n));
  }
  function settings() {
    let raw = DEF;
    try { if (WA.settingsBus && typeof WA.settingsBus.read === 'function') raw = WA.settingsBus.read(__REG); } catch (e) { raw = DEF; }
    const merged = Object.assign({}, DEF, raw || {});
    let norm = merged;
    try {
      if (WA.settingsBus && typeof WA.settingsBus.normalize === 'function') norm = WA.settingsBus.normalize(__REG, merged);
    } catch (e) { norm = merged; }
    norm.enabled = norm.enabled === true;
    norm.token = typeof norm.token === 'string' && norm.token ? norm.token : MASK_TOKEN;
    norm.anchorMin = clampNum(norm.anchorMin, 2, 6, DEF.anchorMin);   // 边界 ⑤：1 也按 2
    norm.maxChars = clampNum(norm.maxChars, 1000, 400000, DEF.maxChars);
    norm.closeBreaks = norm.closeBreaks === true;
    norm.protectTags = norm.protectTags !== false;
    return norm;
  }
  function saveSettings(patch) {
    const next = settings();
    Object.keys(patch || {}).forEach(function (k) { if (patch[k] !== undefined && k in DEF) next[k] = patch[k]; });
    next.anchorMin = clampNum(next.anchorMin, 2, 6, DEF.anchorMin);
    next.maxChars = clampNum(next.maxChars, 1000, 400000, DEF.maxChars);
    if (!WA.settingsBus || typeof WA.settingsBus.saveOrThrow !== 'function') {
      return { ok: false, reason: 'no-settings-bus', settings: next };
    }
    try {
      const saved = WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, next));
      return { ok: true, settings: settings(), saved: saved === true || saved === undefined };
    } catch (e) {
      return { ok: false, reason: 'save-threw', detail: String((e && e.message) || e || ''), settings: settings() };
    }
  }
  function enabled() { return settings().enabled === true; }

  function arr(v) { return Array.isArray(v) ? v : []; }
  function str(v) { return String(v === null || v === undefined ? '' : v); }
  function note(code, reason) { __stat.byCode[code] = (__stat.byCode[code] || 0) + 1; __stat.lastReason = reason; }

  const __stat = {
    calls: 0, pieces: 0, maskedSentences: 0, keptSentences: 0, ambiguousAllowed: 0,
    unknownPassed: 0, maskedItems: 0, disabled: 0, noFacts: 0, noActor: 0, tooLong: 0,
    verbatimBroken: 0, degraded: 0, byCode: {}, faults: {}, lastReason: '', lastAt: 0
  };

  /**
   * 运行期事实面：`memory.facts[]`（唯一写口是 `memory.upsertFact`）。
   * 只读、只取 active，`keywords` 用 `key`（本仓事实没有附件那种 keywords 字段）。
   * 读不到 ⇒ 空列表（不是「所有人都不知道」，见边界 ②）。
   */
  function factsFromMemory() {
    let st = null;
    try { if (WA.store && typeof WA.store.get === 'function') st = WA.store.get(); } catch (e) { st = null; }
    const raw = (st && st.memory && Array.isArray(st.memory.facts)) ? st.memory.facts : [];
    const out = [];
    raw.forEach(function (f) {
      if (!f || f.active === false) return;
      const key = str(f.key);
      if (!key) return;
      out.push({ id: key, keywords: [key], content: str(f.value), entities: [] });
    });
    return out;
  }
  /** 注入面的运行期选项。视角缺席时 `actorId:''` —— 不放行冒充、也不否决冒充（边界 ②）。 */
  function optionsFromRuntime(viewer) {
    return { actorId: str(viewer), facts: factsFromMemory() };
  }

  /** 锚词打分（边界 ③/④：启发式，不是裁决）。 */
  function score(fact, piece, cfg) {
    const kws = arr(fact.keywords).map(str).filter(Boolean);
    const anchor = kws.length ? kws[0] : '';
    let s = 0;
    if (anchor && anchor.length >= cfg.anchorMin) {
      if (piece.indexOf(anchor) >= 0) s += 3;
      else if (piece.indexOf(anchor.slice(0, cfg.anchorMin)) >= 0) s += 1;
    }
    kws.slice(1).forEach(function (k) { if (k && piece.indexOf(k) >= 0) s += 2; });
    arr(fact.entities).map(str).forEach(function (e) { if (e && piece.indexOf(e) >= 0) s += 2; });
    return s;
  }

  /**
   * 单条事实的裁决（三态）。次序：显式 decide → 图（显式 state / graphRuntime）→
   * `noesis.knows` → 显式 `useAnti`+`env` 的四道屏障 → unknown（放行）。
   * 每一步都兜异常：判据抛错时**退到 unknown**（放行），不把「判据坏了」变成「一律遮掉」。
   */
  function judge(ctx, fact) {
    const fid = str(fact.id);
    const o = ctx.opts;
    if (typeof o.decide === 'function') {
      let r = null;
      try { r = o.decide(fact, ctx.actorId); } catch (e) {
        __stat.faults['decider-threw'] = (__stat.faults['decider-threw'] || 0) + 1;
        return { state: 'unknown', by: 'decide', code: 'decider-threw' };
      }
      if (r === true) return { state: 'visible', by: 'decide', code: 'decide-visible' };
      if (r === false) return { state: 'hidden', by: 'decide', code: 'decide-hidden' };
      if (r && typeof r === 'object') {
        if (r.visible === true) return { state: 'visible', by: 'decide', code: str(r.code) || 'decide-visible' };
        if (r.visible === false) return { state: 'hidden', by: 'decide', code: str(r.code) || 'decide-hidden' };
      }
      return { state: 'unknown', by: 'decide', code: 'decide-unknown' };
    }
    if (ctx.vis) {
      if (ctx.vis.ids.indexOf(fid) >= 0) return { state: 'visible', by: 'graph', code: 'graph-visible' };
      const code = ctx.vis.reasons[fid];
      if (!code) return { state: 'unknown', by: 'graph', code: 'graph-no-grant' };  // 边界 ②⑤
      return { state: 'hidden', by: 'graph', code: 'graph-' + code };
    }
    if (WA.noesis && typeof WA.noesis.knows === 'function' && ctx.actorIds.length) {
      let anyTrue = false, anyUnknown = false, hiddenCode = '';
      for (let i = 0; i < ctx.actorIds.length; i++) {
        let r = null;
        try { r = WA.noesis.knows(ctx.actorIds[i], fid); } catch (e) {
          __stat.faults['noesis-threw'] = (__stat.faults['noesis-threw'] || 0) + 1;
          anyUnknown = true; continue;
        }
        if (!r || r.ok !== true) { anyUnknown = true; continue; }
        if (r.known === true) { anyTrue = true; break; }
        if (r.known === null) anyUnknown = true;
        else if (!hiddenCode) hiddenCode = 'noesis-' + str(r.reason || 'denied');
      }
      if (anyTrue) return { state: 'visible', by: 'noesis', code: 'noesis-known' };
      if (anyUnknown || !hiddenCode) return { state: 'unknown', by: 'noesis', code: 'noesis-not-registered' };
      return { state: 'hidden', by: 'noesis', code: hiddenCode };
    }
    if (o.useAnti === true && o.env && WA.antiOmniscience && typeof WA.antiOmniscience.canCharacterKnow === 'function') {
      const who = ctx.actorIds[0] || '';
      const actor = { name: who, place: o.env.place || '', floor: o.env.floor };
      let r = null;
      try { r = WA.antiOmniscience.canCharacterKnow(actor, fact, o.env); } catch (e) {
        __stat.faults['anti-threw'] = (__stat.faults['anti-threw'] || 0) + 1; r = null;
      }
      if (r && r.canKnow === true) return { state: 'visible', by: 'anti', code: 'anti-authorized' };
      if (r && r.canKnow === false) return { state: 'hidden', by: 'anti', code: 'anti-' + str(r.code || 'denied') };
    }
    return { state: 'unknown', by: 'none', code: 'no-decider' };
  }

  /** 按标签切段（边界 ⑥）。标签段逐字保留、不参与切句。 */
  function tagSegments(text, protect) {
    if (!protect) return [{ tag: false, text: text, start: 0 }];
    const segs = [];
    const re = /<[^<>\n]{0,200}>/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) segs.push({ tag: false, text: text.slice(last, m.index), start: last });
      segs.push({ tag: true, text: m[0], start: m.index });
      last = m.index + m[0].length;
    }
    if (last < text.length) segs.push({ tag: false, text: text.slice(last), start: last });
    return segs;
  }

  /**
   * 切句（含降级）。`split` 返回 `ok:false`（单片数超上限）时**取已切部分 + rest**，
   * 不丢尾文 —— 丢了尾文等于放过一整段（正是边界 ⑦ 要抓的形态）。
   */
  function splitBody(body, cfg, diag) {
    if (WA.sentenceSplit && typeof WA.sentenceSplit.split === 'function') {
      const r = WA.sentenceSplit.split(body, { closeBreaks: cfg.closeBreaks === true });
      if (r.ok !== false) return r.pieces.map(function (p) { return { text: p.text, start: p.start }; });
      diag.degraded = true;
      const out = r.pieces.map(function (p) { return { text: p.text, start: p.start }; });
      if (typeof r.rest === 'string' && r.rest) out.push({ text: r.rest, start: body.length - r.rest.length });
      return out;
    }
    // 模块缺席 ⇒ 如实降级（不假装有引号感知），并在 stat 记 degraded
    diag.degraded = true;
    const out = [];
    let start = 0;
    for (let i = 0; i < body.length; i++) {
      if ('。！？；…\n'.indexOf(body[i]) >= 0) {
        let j = i + 1;
        if (body[i] !== '\n') while (j < body.length && '。！？；…'.indexOf(body[j]) >= 0) j += 1;
        out.push({ text: body.slice(start, j), start: start });
        start = j;
        i = j - 1;
      }
    }
    if (start < body.length) out.push({ text: body.slice(start, body.length), start: start });
    return out;
  }

  function prepFacts(opts) {
    if (opts.facts !== undefined && opts.facts !== null) return arr(opts.facts);
    return factsFromMemory();
  }
  function normIds(o) {
    const out = [];
    const push = function (v) { const s = str(v); if (s && out.indexOf(s) < 0) out.push(s); };
    arr(o.actorIds).forEach(push);
    push(o.actorId);
    return out;
  }

  /**
   * 遮罩一段文本。返回 `{ ok, reason?, text, masked[], kept[], pieces, verbatim, degraded }`。
   *   · `masked`: [{start,end,text,token,factId,codes}] —— start/end 是**原串**下标，可回填。
   *   · `text`: 遮罩后的文本；`ok:false` 且 `reason:'verbatim-broken'` 时**等于原文**。
   * @param {String} text
   * @param {Object} [opts] force/facts/actorId/actorIds/decide/graphState/graphRuntime/useAnti/env/maxChars
   */
  function mask(text, opts) {
    const o = opts || {};
    const cfg = settings();
    const src = str(text);
    __stat.calls += 1;
    const empty = { ok: true, reason: null, text: src, masked: [], kept: [], pieces: 0, verbatim: true, degraded: false };
    if (o.force !== true && cfg.enabled !== true) {
      __stat.disabled += 1; __stat.lastReason = 'disabled';
      return { ok: false, reason: 'disabled', text: src, masked: [], kept: [], pieces: 0, verbatim: true, degraded: false };
    }
    if (!src) return empty;
    const maxChars = (o.maxChars === undefined) ? cfg.maxChars : clampNum(o.maxChars, 1000, 400000, cfg.maxChars);
    if (src.length > maxChars) {
      __stat.tooLong += 1; __stat.lastReason = 'too-long';
      return { ok: false, reason: 'too-long', text: src, masked: [], kept: [], pieces: 0, verbatim: true, degraded: false, chars: src.length };
    }
    const facts = prepFacts(o).filter(function (f) { return f && str(f.id); });
    if (!facts.length) {
      __stat.noFacts += 1; __stat.lastReason = 'no-facts';
      return { ok: true, reason: 'no-facts', text: src, masked: [], kept: [], pieces: 0, verbatim: true, degraded: false };
    }
    const actorIds = normIds(o);
    if (!actorIds.length && typeof o.decide !== 'function') {
      __stat.noActor += 1; __stat.lastReason = 'no-actor';
      return { ok: true, reason: 'no-actor', text: src, masked: [], kept: [], pieces: 0, verbatim: true, degraded: false };
    }
    // 图可见性：显式 state 优先；否则 graphRuntime 现搭（一次 knows/fact 的代价，opt-in）
    const context = { opts: o, actorId: actorIds[0] || '', actorIds: actorIds, vis: null };
    const graph = WA.epistemicGraph;
    if (graph && typeof graph.visible === 'function') {
      if (o.graphState) {
        try { context.vis = graph.visible(o.graphState, actorIds); } catch (e) {
          __stat.faults['graph-threw'] = (__stat.faults['graph-threw'] || 0) + 1; context.vis = null;
        }
      } else if (o.graphRuntime === true && actorIds.length && typeof graph.fromNoesis === 'function') {
        try {
          const built = graph.fromNoesis(actorIds[0], facts);
          if (built && built.state) {
            context.vis = graph.visible(built.state, actorIds);
            context.graphDiag = built.diag;
          }
        } catch (e) {
          __stat.faults['graph-runtime-threw'] = (__stat.faults['graph-runtime-threw'] || 0) + 1;
          context.vis = null;
        }
      }
    }
    if (context.vis && context.vis.ok !== true) context.vis = null;   // 图坏了 ⇒ 退到下一段判据

    const diag = { degraded: false };
    const segs = tagSegments(src, cfg.protectTags === true);
    const out = [];
    const masked = [];
    const kept = [];
    let pieces = 0;
    const verdicts = new Map();
    const verdictOf = function (fact) {
      const id = str(fact.id);
      if (verdicts.has(id)) return verdicts.get(id);
      const v = judge(context, fact);
      verdicts.set(id, v);
      return v;
    };
    segs.forEach(function (seg) {
      if (seg.tag) { out.push(seg.text); return; }   // 边界 ⑥：外壳逐字保留
      const ps = splitBody(seg.text, cfg, diag);
      ps.forEach(function (p) {
        pieces += 1;
        if (!p.text) { out.push(p.text); return; }
        const cands = [];
        let best = 0;
        facts.forEach(function (f) {
          const s = score(f, p.text, cfg);
          if (s <= 0) return;
          if (s > best) { best = s; cands.length = 0; }
          if (s === best) cands.push(f);
        });
        if (!cands.length) { out.push(p.text); kept.push(p.text); __stat.keptSentences += 1; return; }  // 边界 ④
        const verdictList = cands.map(function (f) { return { f: f, v: verdictOf(f) }; });
        const anyPass = verdictList.some(function (x) { return x.v.state !== 'hidden'; });
        if (anyPass) {
          // 边界 ③：并列最高分里只要有一个不是 hidden 就放行（含 unknown）
          if (verdictList.some(function (x) { return x.v.state === 'unknown'; })) __stat.unknownPassed += 1;
          if (verdictList.length > 1) __stat.ambiguousAllowed += 1;
          out.push(p.text);
          kept.push(p.text);
          __stat.keptSentences += 1;
          return;
        }
        const codes = verdictList.map(function (x) { return x.v.code; });
        const hiddenState = verdictList[0].v;
        masked.push({
          start: seg.start + p.start, end: seg.start + p.start + p.text.length,
          text: p.text, token: cfg.token, factId: str(cands[0].id),
          codes: codes, by: hiddenState.by
        });
        codes.forEach(function (c) { note(c, c); });
        out.push(cfg.token);
        __stat.maskedSentences += 1;
      });
    });
    // 边界 ⑦：真逐字校验 —— 用「不换字的重建」与原串全等比较（比长度抓不到等长改写）
    const plain = segs.map(function (seg) {
      if (seg.tag) return seg.text;
      return splitBody(seg.text, cfg, { degraded: false }).map(function (p) { return p.text; }).join('');
    }).join('');
    const verbatim = plain === src;
    if (!verbatim) {
      __stat.verbatimBroken += 1; __stat.lastReason = 'verbatim-broken';
      return { ok: false, reason: 'verbatim-broken', text: src, masked: [], kept: [], pieces: pieces, verbatim: false, degraded: diag.degraded };
    }
    __stat.pieces += pieces;
    if (diag.degraded) __stat.degraded += 1;
    __stat.lastAt = 0;
    return {
      ok: true, reason: masked.length ? null : 'nothing-masked', text: out.join(''),
      masked: masked, kept: kept, pieces: pieces, verbatim: true, degraded: diag.degraded,
      graphDiag: context.graphDiag || null
    };
  }

  /**
   * 条目级应用：只对 `content` 是字符串的项动手，**只复制被改动的项**，绝不改入参数组。
   * `sources` 限定作用面（默认全部 `{source,content}` 项）。
   */
  function maskItems(items, opts) {
    const o = opts || {};
    const list = Array.isArray(items) ? items : [];
    const out = list.slice();
    const changed = [];
    const faults = [];
    let maskedSentences = 0;
    list.forEach(function (it, i) {
      if (!it || typeof it.content !== 'string' || !it.content) return;
      if (Array.isArray(o.sources) && o.sources.length && o.sources.indexOf(it.source) < 0) return;
      const r = mask(it.content, o);
      if (r.ok === true && r.masked.length) {
        out[i] = Object.assign({}, it, { content: r.text });
        maskedSentences += r.masked.length;
        changed.push({ index: i, source: str(it.source), masked: r.masked.length, pieceCount: r.masked.map(function (x) { return x.text; }) });
      } else if (r.ok === false) {
        faults.push({ index: i, source: str(it.source), reason: r.reason });
      }
    });
    __stat.maskedItems += changed.length;
    return { ok: true, items: out, changed: changed, faults: faults, maskedSentences: maskedSentences };
  }

  function probe(text, opts) {
    const r = mask(text, Object.assign({ force: true }, opts || {}));
    return {
      ok: r.ok, reason: r.reason || null, pieces: r.pieces,
      masked: r.masked.length, kept: r.kept.length,
      verbatim: r.verbatim === true, degraded: r.degraded === true,
      codes: r.masked.reduce(function (m, x) { x.codes.forEach(function (c) { m[c] = (m[c] || 0) + 1; }); return m; }, {})
    };
  }

  function stat() {
    return {
      calls: __stat.calls, pieces: __stat.pieces,
      maskedSentences: __stat.maskedSentences, keptSentences: __stat.keptSentences,
      maskedItems: __stat.maskedItems, ambiguousAllowed: __stat.ambiguousAllowed,
      unknownPassed: __stat.unknownPassed, disabled: __stat.disabled, noFacts: __stat.noFacts,
      noActor: __stat.noActor, tooLong: __stat.tooLong, verbatimBroken: __stat.verbatimBroken,
      degraded: __stat.degraded, byCode: Object.assign({}, __stat.byCode),
      faults: Object.assign({}, __stat.faults), lastReason: __stat.lastReason,
      enabled: settings().enabled
    };
  }
  function resetStat() {
    Object.keys(__stat).forEach(function (k) {
      if (typeof __stat[k] === 'number') __stat[k] = 0;
      else if (k === 'byCode' || k === 'faults') __stat[k] = {};
    });
    __stat.lastReason = ''; __stat.lastAt = 0;
    return { ok: true };
  }

  WA.epistemicMask = {
    VERSION: VERSION,
    MASK_TOKEN: MASK_TOKEN,
    DEF: Object.assign({}, DEF),
    getSettings: settings,
    setSettings: saveSettings,
    enabled: enabled,
    mask: mask,
    maskItems: maskItems,
    judge: judge,
    score: score,
    factsFromMemory: factsFromMemory,
    optionsFromRuntime: optionsFromRuntime,
    probe: probe,
    stat: stat,
    resetStat: resetStat
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/epistemic-mask.js', { kind: 'engine', ver: VERSION });
  }
})();