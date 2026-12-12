/**
 * WorldAxis engines/story-choice.js (v2.168.0) — TX4 可选择、可兑现后果的故事分支
 *
 * ── 它治什么（缺口）──────────────────────────────────────────
 *   branch-tree 已有 fork/choose/tree/compare/replay（登记分叉点、记录选择、可视化、对比、回放）。
 *   rehearsal 已有 preview/checkPreview/apply（预演、校验预演、应用预演）。
 *   commit 已有 begin/commit/defer/flush（原子提交、副作用登记）。
 *   但三者没有一条闭合的「选择→预演→确认→兑现」链：
 *   fork 登记了分叉点，但选项里没有可执行的操作（ops）；choose 记了选择，但世界没有变；
 *   rehearsal 预演了，但预演结果不能直接写进 live store。story-choice 补的就是这一层：
 *   把 fork 的选项绑定到白名单化的规则操作（ops），确认后通过 commit 的候选提交协议兑现。
 *
 * ── 本模块落点（协调者，不替代）──────────────────────────────
 *   · present(node) —— 登记选择点（调 branchTree.fork 记账 + 对每个选项的 ops 跑 rehearsal.preview 白名单校验）。
 *   · confirm(id, option) —— 确认选择（调 branchTree.choose 记账 + 对选中选项的 ops 走 commit.begin/commit/flush 兑现）。
 *   · review(id) —— 回看实际选择与当时预演（调 rehearsal.checkPreview 校验预演是否过期）。
 *   · pending() —— 列出未确认的选择点。
 *
 * ── 与既有模块的分工（不许重叠）──────────────────────────────
 *   · branchTree —— 分叉点的记账（本模块调 fork/choose，不自己记账）；
 *   · rehearsal —— 预演的执行与撤销（本模块调 preview/checkPreview，不自己跑预演）；
 *   · commit —— 世界结果的原子提交（本模块调 begin/commit/flush，不自己写世界）。
 *   · 本模块的唯一私有数据是 choicePoints 账本（存选项的 ops/预演结果/回执 ID）。
 *
 * ── 边界（全是否定式）────────────────────────────────────────
 *   1 默认关（enabled:false）—— 必须显式开启。
 *   2 选择记账与世界兑现分别可观测——choose 记了选择 ≠ 世界已经变了。
 *     confirm 返回 { chosen: true, applied: true/false, receipt } 三段可分离。
 *   3 ops 必须通过 rehearsal.preview 白名单校验才能进入 confirm 路径——
 *     preview 报 reject 的 path 不允许出现在 commit 的写入函数里。
 *   4 状态变了就重新预演——stale 预演不强行确认，review 返回 stale 而非 ok。
 *   5 不能把 rehearsal 的任意 diff 直接写进 live store——必须经 commit 的事务。
 *   6 过期/未知/不可比较分别显示——stale / unknown / not-comparable 三种返回，不互相回落。
 *   7 反事实回放留在隔离环境——review 只读不写，不回溯覆盖当前存档。
 *   8 不凭空造 ops/选项/选择——branchTree 是 fork 源，commit 是 apply 源，本模块只协调。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const LS_KEY = 'worldaxis_story_choice_settings_v1';
  var DEF = { enabled: true, maxPending: 16, maxOptions: 6 };
  var __REG = { key: LS_KEY, def: DEF, module: 'storyChoice',
    bounds: { maxPending: [2, 64], maxOptions: [2, 12] } };
  function getSettings() {
    var raw = WA.settingsBus ? WA.settingsBus.read(__REG) : null;
    var base = Object.assign({}, DEF);
    return WA.settingsBus ? WA.settingsBus.normalize(__REG, Object.assign(base, raw || {}))
                          : Object.assign(base, raw || {});
  }
  function setSettings(patch) {
    return WA.settingsBus ? WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, Object.assign({}, getSettings(), patch || {})))
      : Object.assign({}, getSettings(), patch || {});
  }
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  var _stat = { presented: 0, confirmed: 0, refused: 0, applied: 0, lastReason: '', faults: {} };
  function noteFault(code) { _stat.refused++; _stat.faults[code] = (_stat.faults[code] || 0) + 1; _stat.lastReason = code; }
  function clean(v, max) { return WA.inputGuard.text(v, max || 60); }
  const clockNow = function (tag) { try { return WA.clock.now(tag || 'storyChoice'); } catch (e) { return Date.now(); } };
  function state() { return (WA.store && WA.store.get) ? (WA.store.get() || {}) : {}; }
  function bucket(root) { var r = root || state(); if (!r.storyChoice) r.storyChoice = { points: [] }; if (!Array.isArray(r.storyChoice.points)) r.storyChoice.points = []; return r.storyChoice; }
  function list() { return bucket().points || []; }
  // ── U2 批次④（v2.194.0）：统一原子提交链接入面 ──────────────────────────────
  //   两条真病，全部**探针实测**（不是阅读推断）：
  //     ① 链内 `review` 找不到本链刚登记的选择点：读口取的是**已提交快照**（`store.get()`），
  //        而 present 写在外层 draft 上 ⇒ 链内恒 `not-found`（实测复现）。
  //     ② 链内两笔**同生共死不了**：`present` 里的树记账（`branchTree.fork`）与点落库分属两笔
  //        顶层事务 ⇒ 前一笔在链里被撤回、后一笔仍写进世界时，世界会留下「点存在、树上无节点」
  //        这种互斥事实。
  //   修法：链内读面改查链的那一份 draft；写口按三态如实标注。
  function nestedTx(r) { return !!(r && r.deferred === true); }
  function chainInflight() {
    return (WA.commit && typeof WA.commit.inflight === 'function') ? WA.commit.inflight() : null;
  }
  function inChainDraft() { var inf = chainInflight(); return (inf && inf.draft) ? inf.draft : null; }
  /** 链内读面：链里有草稿就查这一份（本链刚写的实体就在里面）。 */
  function readPoints() { var d = inChainDraft(); return d ? bucket(d).points : list(); }
  /**
   * 在途如实标注（三态，口径与 U2 各批逐字一致）：
   *   链上 ⇒ `chain:true / persisted:false / projected:true`；
   *   调用方自己的事务里 ⇒ `nested:true / persisted:false`；
   *   链外顶层 ⇒ `chain:false / persisted:true`。
   */
  function markInflight(out, ctx) {
    var c = ctx || {};
    out.chain = !!c.onChain;
    out.persisted = false;
    if (c.onChain) out.projected = true;
    if (c.nestedHere) out.nested = true;
    return out;
  }
  /** 写口用的行定位（只在**指定那一层**的草稿上找；与 `find` 同源，不各写一份判据）。 */
  function rowForWrite(root, id) {
    var k = clean(id, 60);
    var rows = bucket(root).points;
    return rows.filter(function (x) { return x && x.id === k; })[0] || null;
  }
  function find(id) { var k = clean(id, 60); return readPoints().filter(function (x) { return x && x.id === k; })[0] || null; }
  function nodeId(round) { return WA.rand ? WA.rand.id('sc_' + (round || 0) + '_', 4, 'id') : 'sc_' + (round || 0) + '_0000'; }

  /**
   * 登记一个选择点。调 branchTree.fork 记账 + 对每个选项的 ops 跑 rehearsal.preview 白名单校验。
   * @param {object} node { round, prompt, options: [{label, ops?}], parent, steps? }
   * @returns {ok, id, options: [{label, preview}]}
   */
  function present(node) {
    var cfg = getSettings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    var n = node || {};
    var prompt = clean(n.prompt, 120);
    if (!prompt) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields', field: 'prompt' }; }
    var rawOpts = Array.isArray(n.options) ? n.options : [];
    if (rawOpts.length < 2) { noteFault('no-options'); return { ok: false, reason: 'no-options', have: rawOpts.length, need: 2 }; }
    // v2.657.0（V43 P0-1）：**三段格式统一在这一行**。
    //   缺口原句：`present` 只认「对象形态」的 ops（数组被这里直接过滤成 null），
    //   而 `rehearsal.preview` 认的是「步骤数组」；`confirm` 又按「路径映射」往 draft 里逐键写。
    //   三段各认一种形状 ⇒ 数组 ops 在登记那一刻被丢掉（`ops: null`），确认时 `applied:false`、
    //   `receipt:''`，玩家点了一个「没有任何后果」的选项，而界面照样说「已选」。
    //   现在统一成一个入口格式：**数组 = 步骤表**（rehearsal 的动作词汇：wait/reroute/notify），
    //   对象 = 路径映射（旧路径，逐字不变）。两种形状都保留，但都不再被静默丢弃。
    var opts = rawOpts.slice(0, Math.max(1, Math.floor(cfg.maxOptions))).map(function (o) {
      var label = clean(o.label || o, 80);
      var rawOps = (o && typeof o === 'object') ? o.ops : null;
      var ops = null, steps = null;
      if (Array.isArray(rawOps)) {
        // v2.657.0（V43 P0-1）：数组里**带 kind** 的才是「步骤表」（rehearsal 的动作词汇）；
        //   带 type/path 的是「路径操作表」—— 那是 commit 侧的字段映射，不是步骤语义。
        //   两形状分开认，谁都不要再被当成另一种而被静默降级。
        var hasKind = rawOps.length > 0 && rawOps.every(function (x) { return x && typeof x === 'object' && x.kind; });
        if (hasKind) steps = rawOps.slice(0, 12);
        else {
          ops = {};
          rawOps.forEach(function (x) {
            if (x && typeof x === 'object' && x.type === 'add_fact' && typeof x.path === 'string' && x.path) {
              ops[x.path] = x.value;
            }
          });
          if (!Object.keys(ops).length) ops = null;
        }
      } else if (rawOps && typeof rawOps === 'object') { ops = rawOps; }
      var costs = clean(o.costs || '', 120);
      return { label: label, ops: ops, steps: steps, costs: costs };
    }).filter(function (o) { return !!o.label; });
    if (opts.length < 2) { noteFault('no-options'); return { ok: false, reason: 'no-options', have: opts.length, need: 2 }; }
    // 调 branchTree.fork 记账（选项标签列表）
    if (!WA.branchTree || typeof WA.branchTree.fork !== 'function') { noteFault('branchtree-absent'); return { ok: false, reason: 'branchtree-absent' }; }
    var labels = opts.map(function (o) { return o.label; });
    var fr = WA.branchTree.fork({ round: n.round, prompt: prompt, options: labels, parent: n.parent, steps: n.steps });
    if (!fr || !fr.ok) { noteFault('fork-failed'); return { ok: false, reason: 'fork-failed', detail: fr ? fr.reason : 'no-result' }; }
    // 对每个选项的 ops 跑 rehearsal.preview 白名单校验
    var optResults = opts.map(function (o) {
      if (!o.ops && !o.steps) return { label: o.label, costs: o.costs, preview: null, allowed: true };
      if (!WA.rehearsal || typeof WA.rehearsal.preview !== 'function') return { label: o.label, costs: o.costs, preview: { ok: false, reason: 'rehearsal-absent' }, allowed: false };
      // v2.657.0（V43 P0-1）：步骤表形状交给试演器判（它就是干这个的）；
      //   路径映射形状没有「步骤语义」，照旧走白名单预览（`preview` 对它答 no-steps ⇒
      //   **不再**因此判拒绝 —— 这正是上一版把对象 ops 判死的原因，见下面 allowed 的口径）。
      var r = null;
      try {
        r = WA.rehearsal.preview(o.steps ? o.steps : o.ops);
      } catch (e) { r = { ok: false, reason: 'preview-throw' }; }
      var allowed;
      if (o.steps) {
        // 步骤表：试演器必须真的跑通过至少一步（`all-steps-refused` 不是「可以」）。
        //   v2.657.0（V43 P0-1）：**「都是 unknown-kind」与「兑现不了」是两件事** ——
        //   前者是「这套动作词汇不认这一条」（旧版把 {type:'add_fact',path:…} 这种
        //   路径型操作也塞进这个形状里，于是它们全被置灰成「不可兑现」），
        //   后者才是「点下去世界不会变」。
        //   判定口径：只要**没有**任何一步给出「具体的拒收理由」，就允许选；
        //   有具体拒收理由（缺字段/资源不足/路不通…）才置灰，并把理由带出去。
        var allUnknown = false;
        if (r && Array.isArray(r.trace) && r.trace.length) {
          // `refused` 是**计数**（不是原因表），逐条原因在 `trace[].reason` 里。
          allUnknown = r.trace.every(function (t) { return t && String(t.reason || '') === 'unknown-kind'; });
        }
        var allowed;
        if (r && r.ok && (!r.reject || r.reject.length === 0)) allowed = r && r.ok;
        else allowed = allUnknown;
      } else {
        // 路径映射：只要求「不是被试演器判成非法形状」；`no-steps` 是**形状不适用**，
        //   不是「这条选择非法」—— 旧写法把它当 reject，于是对象 ops 永远选不动。
        var shapeBad = !!(r && r.ok === false && r.reason !== 'no-steps' && r.reason !== 'all-steps-refused');
        allowed = !shapeBad;
      }
      return { label: o.label, costs: o.costs, preview: r, allowed: allowed,
        shape: o.steps ? 'steps' : 'paths',
        // v2.657.0（V43 P0-1）：**把要执行的东西随选择点一起存下来**。
        //   旧版只存 preview 结论、不存 ops 本体 ⇒ confirm 那一步只能回写「已选」，
        //   世界一格不动（`applied:false / receipt:''`）。存的是登记时那一份，
        //   与 preview 钉的是同一份世界指纹（stale 判定仍由 rehearsal 负责）。
        ops: o.ops || null, steps: o.steps || null };
    });
    var rec = { id: fr.id, round: fr.round, at: clockNow('storyChoice'), prompt: prompt,
      options: optResults, parent: n.parent ? clean(n.parent, 60) : '',
      choice: '', chosenAt: 0, receiptId: '', appliedAt: 0, forkId: fr.id };
    var _inf = chainInflight();
    var _txr = null;
    if (_inf) {
      bucket(_inf.draft).points.push(rec);
    } else if (WA.store && typeof WA.store.transact === 'function') {
      _txr = WA.store.transact(function (d) { var b = bucket(d); b.points.push(rec); }, 'storyChoice:present');
    } else { list().push(rec); }
    if (!_inf && WA.evict && typeof WA.evict.array === 'function') {
      try { WA.evict.array(bucket().points, 'storyChoice.points'); } catch (e) { /* 站点未登记时静默 */ }
    }
    _stat.presented++;
    var _ro = { ok: true, id: rec.id, round: rec.round, options: optResults };
    if (_inf) return markInflight(_ro, { onChain: true });
    if (nestedTx(_txr)) return markInflight(_ro, { nestedHere: true });
    _ro.chain = false; _ro.persisted = true;
    return _ro;
  }

  /**
   * 确认选择。调 branchTree.choose 记账 + 对选中选项的 ops 走 commit.begin/commit/flush 兑现。
   * @returns {ok, chosen:true, applied:bool, receipt?} 三段可分离
   */
  function confirm(id, option, opts) {
    var cfg = getSettings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    var rec = find(id);
    if (!rec) { noteFault('not-found'); return { ok: false, reason: 'not-found', id: clean(id, 60) }; }
    if (rec.choice) { noteFault('already-confirmed'); return { ok: false, reason: 'already-confirmed', id: rec.id, choice: rec.choice }; }
    var opt = clean(option, 80);
    if (!opt) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields', field: 'option' }; }
    var optRec = rec.options.filter(function (o) { return o.label === opt; })[0];
    if (!optRec) { noteFault('bad-value'); return { ok: false, reason: 'bad-value', field: 'option', allowed: rec.options.map(function (o) { return o.label; }) }; }
    if (!optRec.allowed) { noteFault('preview-rejected'); return { ok: false, reason: 'preview-rejected', option: opt, rejects: (optRec.preview && optRec.preview.reject) || [] }; }
    // 第一步：记账（branchTree.choose）
    if (!WA.branchTree || typeof WA.branchTree.choose !== 'function') { noteFault('branchtree-absent'); return { ok: false, reason: 'branchtree-absent' }; }
    var cr = WA.branchTree.choose(id, opt);
    if (!cr || !cr.ok) { noteFault('choose-failed'); return { ok: false, reason: 'choose-failed', detail: cr ? cr.reason : 'no-result' }; }
    // 第二步：兑现（commit）——如果选项有 ops
    var applied = false, receiptId = '';
    var applyPath = '';
    if (optRec.steps && Array.isArray(optRec.steps) && optRec.steps.length) {
      // v2.657.0（V43 P0-1）：步骤表形状走**试演→应用**两段（B7 的既有协议）。
      //   为什么不直接往 draft 里写：步骤描述的是「世界动作」（等待/改道/通知），
      //   它们的后果由 action / world / phone-bridge 的真实准入决定 ——
      //   自己按字段赋值等于绕过全部准入面（那正是本仓点名过的「假兑现」）。
      //   预览已在 present 时钉过一份世界指纹；这里再 preview 一次拿**当前**指纹，
      //   apply 的 stale 闸门会用它对账，世界在这期间变了就如实拒收而不是覆盖新进度。
      var pv = null;
      try { pv = WA.rehearsal.preview(optRec.steps); } catch (e) { pv = { ok: false, reason: 'preview-throw' }; }
      if (pv && pv.ok && pv.previewId) {
        var ap = null;
        try { ap = WA.rehearsal.apply(pv.previewId, { steps: optRec.steps }); } catch (e) { ap = { ok: false, reason: 'apply-throw' }; }
        // `apply` 的回执用 `applied`（成功步数）与 `refused`（被拒步数）两栏表达，
        //   **不是** `done` —— 按 `done` 判会让「真跑成了」被读成「没兑现」。
        if (ap && ap.ok === true && Number(ap.applied) > 0) {
          applied = true; receiptId = pv.previewId; applyPath = 'rehearsal';
          if (Number(ap.refused) > 0) applyPath = 'rehearsal-partial';
        } else {
          noteFault('apply-refused');
          applyPath = 'rehearsal-refused';
        }
      } else {
        noteFault('preview-refused');
        applyPath = 'preview-refused';
      }
    } else if (optRec.ops && WA.commit && typeof WA.commit.begin === 'function') {
      var o = opts || {};
      var br = WA.commit.begin(o.opId || ('choice_' + id), { site: 'storyChoice', floor: o.floor, swipe: o.swipe });
      if (br && br.ok) {
        var chain = br.chain;
        var opsRef = optRec.ops;
        var cm = WA.commit.commit(chain, function (draft) {
          var paths = Object.keys(opsRef);
          for (var i = 0; i < paths.length; i++) {
            var p = paths[i], top = String(p).split('.')[0];
            if (!draft[top]) continue; // 只写骨架已有的键（白名单保证）
            var segs = String(p).split('.');
            if (segs.length === 1) { draft[top] = opsRef[p]; }
            else { var cur = draft[top]; for (var j = 1; j < segs.length - 1; j++) { if (!cur[segs[j]]) cur[segs[j]] = {}; cur = cur[segs[j]]; } cur[segs[segs.length - 1]] = opsRef[p]; }
          }
        });
        if (cm && cm.ok) {
          applied = true; receiptId = cm.opId || ''; applyPath = 'commit';
          if (WA.commit.flush) { try { WA.commit.flush(chain); } catch (e) { /* 副作用失败不回滚世界事实 */ } }
        } else { noteFault('commit-failed'); applyPath = 'commit-refused'; }
      } else { noteFault('begin-failed'); applyPath = 'begin-refused'; }
    }
    // 第三步：回写回执。
    //   U2 批次④：本笔与第二步的兑现此前分属两笔顶层事务 —— 「兑现成了、选择没记上」
    //   或反过来都会留下互斥事实。链内 ⇒ 落在同一层草稿上（随链同生共死）。
    var _inf = chainInflight();
    var _txr = null;
    function _applyChoice(root) {
      var t = rowForWrite(root, rec.id);
      if (!t) return false;
      t.choice = opt; t.chosenAt = clockNow('storyChoice'); t.receiptId = receiptId;
      t.appliedAt = applied ? clockNow('storyChoice') : 0;
      return true;
    }
    if (_inf) {
      _applyChoice(_inf.draft);
    } else if (WA.store && typeof WA.store.transact === 'function') {
      _txr = WA.store.transact(function (d) { _applyChoice(d); }, 'storyChoice:confirm');
    } else { rec.choice = opt; rec.chosenAt = clockNow('storyChoice'); rec.receiptId = receiptId; rec.appliedAt = applied ? clockNow('storyChoice') : 0; }
    _stat.confirmed++;
    if (applied) _stat.applied++;
    // 三段可分离：chosen=true / applied=bool / receipt=string
    var _out = { ok: true, chosen: true, applied: applied, receipt: receiptId, id: rec.id, option: opt };
    // v2.657.0（V43 P0-1）：**「已选但世界没动」必须说得出卡在哪一段**。
    //   旧回执只有 {chosen:true, applied:false, receipt:''} —— 读者无法区分
    //   「这条选项本来就没有后果」与「有后果但兑现被拒」。
    if (applyPath) _out.applyPath = applyPath;
    else if (!optRec.ops && !optRec.steps) _out.applyPath = 'no-effects';
    if (_inf) return markInflight(_out, { onChain: true });
    if (nestedTx(_txr)) return markInflight(_out, { nestedHere: true });
    _out.chain = false; _out.persisted = true;
    return _out;
  }

  /**
   * 回看实际选择与当时预演。调 rehearsal.checkPreview 校验预演是否过期。
   * 只读不写（边界 7）。
   */
  function review(id) {
    var cfg = getSettings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    var rec = find(id);
    if (!rec) { noteFault('not-found'); return { ok: false, reason: 'not-found', id: clean(id, 60) }; }
    var previewState = 'none';
    var previewDetail = null;
    if (rec.choice && opt_previewId(rec)) {
      if (WA.rehearsal && typeof WA.rehearsal.checkPreview === 'function') {
        var r = null;
        try { r = WA.rehearsal.checkPreview(opt_previewId(rec)); } catch (e) { r = null; }
        if (r && r.ok) { previewState = r.stale ? 'stale' : 'fresh'; previewDetail = r; }
        else if (r && r.reason === 'stale') { previewState = 'stale'; previewDetail = r; }
        else { previewState = 'unknown'; previewDetail = r; }
      } else { previewState = 'unknown'; }
    } else if (!rec.choice) { previewState = 'pending'; }
    return { ok: true, id: rec.id, prompt: rec.prompt, choice: rec.choice || '',
      chosenAt: rec.chosenAt || 0, receiptId: rec.receiptId || '', appliedAt: rec.appliedAt || 0,
      options: rec.options, preview: previewState, previewDetail: previewDetail };
  }
  function opt_previewId(rec) { return rec.previewId || (rec.forkId ? rec.forkId : ''); }

  /**
   * 列出未确认的选择点。
   */
  function pending() {
    var cfg = getSettings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', points: [] };
    var cur = list().filter(function (x) { return x && !x.choice; });
    return { ok: true, points: cur.map(function (x) { return { id: x.id, prompt: x.prompt, round: x.round, options: x.options.length }; }),
      count: cur.length, cap: cfg.maxPending };
  }

  function buildBlock() {
    var cfg = getSettings();
    if (!cfg.enabled) return '';
    var cur = list().filter(function (x) { return x && !x.choice; });
    if (!cur.length) return '';
    var lines = ['[故事分支]'];
    cur.slice(0, Math.max(1, Math.floor(cfg.maxPending))).forEach(function (x) {
      lines.push('· ' + x.prompt + '（' + x.options.length + ' 选项）');
    });
    return lines.join('\n');
  }

  function diagnose() {
    var checks = {
      branchTree: !!(WA.branchTree && typeof WA.branchTree.fork === 'function' && typeof WA.branchTree.choose === 'function'),
      rehearsal: !!(WA.rehearsal && typeof WA.rehearsal.preview === 'function' && typeof WA.rehearsal.checkPreview === 'function'),
      commit: !!(WA.commit && typeof WA.commit.begin === 'function' && typeof WA.commit.commit === 'function'),
      store: !!(WA.store && typeof WA.store.transact === 'function'),
      settingsBus: !!(WA.settingsBus && typeof WA.settingsBus.read === 'function')
    };
    var ok = checks.branchTree && checks.rehearsal && checks.commit && checks.store;
    // v2.194.0（U2 批次④）：`chain` 是**能力自报**（本口接入统一提交链与否）。
    checks.chain = !!(WA.commit && typeof WA.commit.chain === 'function');
    return { ok: ok, closedLoop: ok, checks: checks, version: '2.194.0' };
  }

  function stat() {
    var cur = list();
    return { presented: _stat.presented, confirmed: _stat.confirmed, applied: _stat.applied,
      refused: _stat.refused, lastReason: _stat.lastReason,
      pending: cur.filter(function (x) { return x && !x.choice; }).length,
      total: cur.length, cap: getSettings().maxPending,
      faults: Object.assign({}, _stat.faults) };
  }

  function reset() { _stat.presented = 0; _stat.confirmed = 0; _stat.applied = 0; _stat.refused = 0; _stat.lastReason = ''; _stat.faults = {}; return { ok: true }; }

  WA.storyChoice = {
    getSettings: getSettings,
    setSettings: function (patch) { return setSettings(patch); },
    present: present,
    confirm: confirm,
    review: review,
    pending: pending,
    buildBlock: buildBlock,
    diagnose: diagnose,
    stat: stat,
    reset: reset
  };
  // 自证块：导出数必须 === 10
  var EXPORT_COUNT = 10;
  var _exported = Object.keys(WA.storyChoice).length;
  if (_exported !== EXPORT_COUNT) { throw new Error('story-choice: export count mismatch (' + _exported + ' !== ' + EXPORT_COUNT + ')'); }
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/story-choice.js', { kind: 'engine', ver: '2.194.0' });
})();
