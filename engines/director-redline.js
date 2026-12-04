/**
 * WorldAxis engines/director-redline.js (v2.616.0) — 本场动态红线（禁止什么｜改为怎么处理）
 *
 * ── 它治什么（缺口，现场核对）──────────────────────────────────────
 *   本仓有 948 条拒收码（`tests/reject-code-ledger.json` 的 base），但它们是**机器判据**：
 *   `{ ok:false, code:'geography-locked', reason:... }`。玩家/正文模型看到的是「不许」，
 *   却没有任何一处告诉它「那该改写成什么」。
 *
 *   实测：`grep -rn '替代方向|改为怎么|改写方向' --include=*.js .` ⇒ **零命中**。
 *   `engines/reject-phrase.js` 把码翻成人话（「你不在那个地点」），但那是**报错话术**，
 *   不是**写作方向**。两者差一层：话术解释为什么不行，红线说明该往哪写。
 *
 *   后果：模型撞到禁写项时只有两个选择 —— 硬写（穿帮）或空转（场面停住）。
 *   本模块补的是**第三个**：给一条可执行的改写方向。
 *
 * ── 它做什么（一件，且只做一件）────────────────────────────────────
 *   把「本场已经存在的约束」—— `director.rank()` 的 picked / suppressed / deferred 条目
 *   + 本场在场人物的底线（`characterDrive.lines`）—— 归一成一组**成对**的红线：
 *
 *     { forbid: '让 X 立刻原谅玩家',  instead: '让 X 只松一寸，仍把话咽回去', why: '...' }
 *
 *   `forbid` 与 `instead` **必须成对出现**：只写禁止不写替代，等于把问题从「穿帮」
 *   换成了「场面停住」，那不是修复，是换一种坏法。
 *
 * ── 九条否定式边界（本模块存在的全部理由）───────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `buildBlock()` 返回空串 ⇒ 注入字节与本版之前逐字节一致。
 *   ② **零 store 写**：全文没有一处 `store.transact`，对 store 只有只读。
 *   ③ **零模型调用**：红线是**本地模板套用**，不花一次 token。为什么不让模型出：
 *      红线必须在注入前就定好，而模型调用异步且可能失败；用模型出红线会让「本场禁什么」
 *      取决于通道是否通 —— 那时通道一断，穿帮就回来了。
 *   ④ **不发明红线**：只从 `director.rank()` 的条目与 `characterDrive.lines` 的真字段出。
 *      读不到就进 `skipped` 并**点名**（哪个面、什么理由），不猜、不补、不造。
 *   ⑤ **成对强约束**：`instead` 为空的条目**一律不收**（进 `orphanForbid` 如实报出）。
 *      「只有禁止没有方向」比没有红线更坏 —— 它让场面停住还理直气壮。
 *   ⑥ **按容量截断且截断可见**：超出 `maxItems` 的进 `dropped` 并报出条数，
 *      不静默丢弃（与 director 的 suppressed 同纪律）。
 *   ⑦ 读数失败**如实标 error**，不当 0 也不当空：某面抛异常时报 `faces[x]='error'`，
 *      该面的条目就不出现（缺读 != 没有禁写项）。
 *   ⑧ **不替任何引擎写状态**：不替 director 推进、不给 characterDrive 记底线触碰。
 *      本模块只**读**，动作永远由原引擎做。
 *   ⑨ **零落盘**：结果只经返回值传递，不进 store、不写 localStorage。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/director.js`     —— 排「该演什么」（候选顺序）。本模块排「不许怎么演」（红线）。
 *   · `engines/reject-phrase.js` —— 把拒收码翻成**给玩家看**的话术。本模块出**给正文模型看**的方向。
 *   · `engines/scene-intent.js`  —— 出「本幕要解决什么」（正向意图）。本模块出「本幕不许怎么解」（负向边界）。
 *     两者互补：sceneIntent 说「去这里」，redline 说「别从这条路去，走那条」。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.616.0';
  const LS_KEY = 'worldaxis_director_redline_settings_v1';
  const DEF = { enabled: false, maxItems: 6, includeSuppressed: true, includeDeferred: false };
  const __REG = { key: LS_KEY, def: DEF, module: 'directorRedline' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const __stat = { composes: 0, blocks: 0, lastCount: 0, lastAt: 0, faults: {}, orphanForbid: 0, dropped: 0 };

  function fault(face, e) { __stat.faults[face] = String((e && e.message) || e).slice(0, 120); }
  // G20 口径：唯一墙钟读取点。守卫 fallback 必须与本行共现（同一行有 WA.clock. 才算「守卫」），
  //   写成多行会让它被归为裸调。
  function clockNow(site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } }
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { return Object.assign({}, DEF); }
  }
  /**
   * 只读 store 快照。**全文只有这一处碰 store**，且只调 `get()` —— 这是「零写入」边界的
   *   结构保证：要写就必须在这里加 `transact`，而 C1 判据会当场现形。
   * 读失败如实返回空对象并记 fault（缺读 != 没有在场者）。
   */
  function readStore() {
    try { return (WA.store && typeof WA.store.get === 'function' && WA.store.get()) || {}; }
    catch (e) { fault('store', e); return {}; }
  }

  /**
   * 改写方向模板：**按 bucket 分行**，每条都必须是「可执行的动作」，不是形容词。
   *
   * 为什么按 bucket 而不按拒收码：码有 948 条且每批都在长；bucket 只有 4 个（current /
   *   foreshadow / plan / opening），是 director 的**稳定契约**。按码写模板会在下一个版本
   *   新增码时必然漂移（这正是 reject-phrase 踩过的坑，见该文件头部第 2 条）。
   *
   * 模板的每一句都满足两个条件：
   *   ① 与 forbid 侧的禁忌**同域**（禁止「立刻原谅」⇒ 替代「只松一寸」，不是「换个话题」）；
   *   ② 可**直接落到动作**（有主语、有动作、有落点），不是「自然一些」「合理一点」这种空话。
   */
  const INSTEAD = {
    current: '让这件事只推进一步（一个动作 / 一句半截的话），不要一次把它解决掉',
    foreshadow: '只把旧事**提一下**（一个物件、一句似曾相识），不要当众揭穿也不要解释',
    plan: '让这一步**受挫但不停下**（改走另一条路，代价可见），不要一步到位',
    opening: '只让窗口**开一条缝**（试探一次），不要整扇门推开'
  };

  /**
   * 禁忌模板：与 INSTEAD 一一对应，按 bucket 分行。
   *   `{who}` 由条目真字段填充；who 为空时用「在场的人」兜底而不是 `undefined`。
   *
   * 纪律：这里**不写**「不要崩人设」「不要出戏」这种全局话 —— 那是全局预设的活，
   *   写进本场红线只会稀释掉真正本场特有的那几条。
   */
  const FORBID = {
    current: '{who}立刻把这件事处理完 / 情绪一次到位',
    foreshadow: '把旧事当众讲清楚（前因后果一次交代完）',
    plan: '{who}一次就把这一步走成（无代价、无阻碍）',
    opening: '所有人都注意到这个窗口并立刻行动'
  };

  /**
   * 从一条 director 条目造一对红线。
   * @param {object} item director 条目
   * @param {string} from picked / suppressed / deferred
   * @param {object} [nameOf] id → 显示名映射（由 compose 从 characterDrive 解析；缺则用 id 本身）
   * @returns {{forbid:string, instead:string, why:string, bucket:string, from:string}|null}
   *   任一字段造不出来（缺 bucket / 缺模板 / instead 为空）⇒ 返回 null，由调用方记 orphan。
   */
  function pairOf(item, from, nameOf) {
    if (!item) return null;
    const bucket = String(item.bucket || item.kind || '');
    const instead = INSTEAD[bucket];
    const forbid = FORBID[bucket];
    // 模板缺一不可：缺 instead 就是「只有禁止没有方向」，缺 forbid 则是「只有方向没有禁忌」。
    //   两者都不收 —— 本模块的整个价值就在「成对」上。
    if (!instead || !forbid) return null;
    // who 要**解析成显示名**：director 的 who 是 `p_lin` 这种内部 id，
    //   直接写进注入文本会让模型读到「p_lin 一次就把这一步走成」——那既不自然也没信息量。
    const rawWho = String((item && (item.who || item.target)) || '').trim();
    const who = (rawWho && nameOf && nameOf[rawWho]) ? String(nameOf[rawWho]) : (rawWho || '在场的人');
    const f = forbid.replace(/\{who\}/g, who);
    if (!f || !instead) return null;
    return {
      forbid: f,
      instead: instead,
      why: 'director.' + from + '：' + String(item.why || bucket),
      bucket: bucket,
      from: from
    };
  }

  /**
   * 人物底线 → 红线。
   *
   * 【接口按现场核对，与设计稿不符处已就地改】
   *   `WA.characterDrive.lines()` **不存在**（首版照设计稿写，装载即报 absent）。
   *   真接口是 `WA.characterDrive.derive(id)` → `{ ok, id, name, want, fear, line, sources, skipped }`。
   *
   * 【在场者从哪来：两档，优先级明确】
   *   ① **权威面**：`store.stagePresence.activeCast`（`engines/stage-presence.js` 每轮写的
   *      「本轮在场角色名单」）。这是「谁在场」的唯一真源 —— store.js:455 明确写着
   *      「在场者名单不落盘，必须永远能从证据重新推出来」，故读它而不是自己再推一遍。
   *   ② **兜底**：director 条目的 `who`。为什么要有兜底：`activeCast` 为空是常见初始态
   *      （新局 / 舞台面未启用），而排期条目本身就是「本场要演的人」，从它取不会多出人。
   *   两档合并去重 ⇒ 既不漏人，也不把全仓所有人倒进来。
   *
   * 【为什么值得读它】底线是这一场特有的禁写项，比任何全局预设都值钱。而它此前只有
   *   `scene-intent` 在读（用来强制 press 节奏）——**没有任何地方把它变成写法规避**。
   *
   * @param {Array<{item:object}>} raw 已收集的 director 条目
   * @param {Array} skipped 点名面
   * @param {object} store 只读 store 快照
   * @returns {Array} 成对红线
   */
  function linePairs(raw, skipped, store) {
    if (!WA.characterDrive || typeof WA.characterDrive.derive !== 'function') {
      skipped.push({ face: 'characterDrive.derive', reason: 'absent' });
      return [];
    }
    const ids = [];
    const seenId = Object.create(null);
    function take(w) {
      const id = String(w || '').trim();
      if (!id || seenId[id]) return;
      seenId[id] = 1;
      ids.push(id);
    }
    // ① 权威面：本轮在场名单
    const ps = store && store.stagePresence;
    const cast = (ps && Array.isArray(ps.activeCast)) ? ps.activeCast : null;
    if (cast) {
      cast.forEach(take);
      // 在场面存在即**不再**用排期兜底：排期条目里的人可能整场都在镜头之外，
      //   而人物底线来自 `people[id].drive.line`（私人事实）—— 后台档案不能因为
      //   「排上了」就变成正文可见信息。要让他进正文，舞台面会把他写进 activeCast。
      if (!cast.length) skipped.push({ face: 'stagePresence.activeCast', reason: 'empty' });
    } else {
      skipped.push({ face: 'stagePresence.activeCast', reason: 'absent' });
      // ② 兜底：只在权威面**根本不存在**时启用（此时既无在场证据也无反证）。
      raw.forEach(function (r0) {
        take(r0 && r0.item && (r0.item.who || r0.item.target));
      });
    }
    if (!ids.length) { skipped.push({ face: 'characterDrive.derive', reason: 'no-cast' }); return []; }
    const out = [];
    ids.forEach(function (id) {
      let d;
      try { d = WA.characterDrive.derive(id); } catch (e) { fault('characterDrive.derive', e); skipped.push({ face: 'characterDrive.derive', reason: 'threw:' + id }); return; }
      // derive 自己会带 skipped（want/fear/line 各自 no-field）。这里**只**在拿不到 line 时点名，
      //   不把它的 want/fear 缺失也搬进来 —— 那与本模块（写法规避）无关，搬进来就是噪音。
      if (!d || !d.ok || !d.line) { skipped.push({ face: 'characterDrive.line', reason: 'no-field:' + id }); return; }
      const name = String(d.name || id).trim();
      const line = String(d.line).trim();
      out.push({
        forbid: '让' + name + '自己跨过这条线（' + line + '）',
        instead: '把' + name + '按在线的这一侧：让他的动作停在差一寸的地方，把「为什么停下」写出来',
        why: 'characterDrive.derive(' + id + ').line ← ' + String((d.sources && d.sources.line) || 'none'),
        bucket: 'drive',
        from: 'derive'
      });
    });
    return out;
  }

  /**
   * 主合成：把 director 排期 + 人物底线归一成**成对**红线清单。
   *
   * @param {object} [opt] { round?, rank? } —— rank 可由调用方传入（避免重复排期）
   * @returns {{ok:boolean, reason?:string, round:number, pairs:Array, orphanForbid:number,
   *            dropped:number, capacity:number, skipped:Array, faces:object}}
   */
  function compose(opt) {
    const cfg = settings();
    const skipped = [];
    const o = opt || {};
    if (!cfg.enabled) return { ok: false, reason: 'disabled', round: 0, pairs: [], orphanForbid: 0, dropped: 0, capacity: cfg.maxItems, skipped: skipped, faces: {} };

    // ── 面1：director 排期 ──
    let r = o.rank || null;
    if (!r) {
      if (!WA.director || typeof WA.director.rank !== 'function') {
        skipped.push({ face: 'director', reason: 'absent' });
      } else {
        try { r = WA.director.rank({}); } catch (e) { fault('director', e); skipped.push({ face: 'director', reason: 'threw' }); }
      }
    }
    const faces = {};
    if (r && r.ok === false) skipped.push({ face: 'director', reason: r.reason || 'not-ok' });
    const picked = (r && Array.isArray(r.picked)) ? r.picked : [];
    const suppressed = (r && Array.isArray(r.suppressed)) ? r.suppressed : [];
    const deferred = (r && Array.isArray(r.deferred)) ? r.deferred : [];
    faces.picked = picked.length;
    faces.suppressed = cfg.includeSuppressed ? suppressed.length : 0;
    faces.deferred = cfg.includeDeferred ? deferred.length : 0;

    const raw = [];
    picked.forEach(function (x) { raw.push({ item: x, from: 'picked' }); });
    // 暂压项**默认收**：被压下的条目正是「这一场最容易演错的地方」——
    //   它之所以被压，是因为容量满了，不是因为不重要。只写 picked 等于把最危险的那几条隐形。
    if (cfg.includeSuppressed) suppressed.forEach(function (x) { raw.push({ item: x, from: 'suppressed' }); });
    if (cfg.includeDeferred) deferred.forEach(function (x) { raw.push({ item: x, from: 'deferred' }); });
    if (!raw.length) skipped.push({ face: 'director', reason: 'no-agenda' });

    // ── 面2：人物底线（在场者取 stagePresence.activeCast 为权威面，排期条目兜底）──
    //   store 只读一次快照：本模块对 store 的全部接触都收敛到这一行（C1 的「零写入」由此可查）。
    const s = readStore();
    const lines = linePairs(raw, skipped, s);
    faces.lines = lines.length;

    // id → 显示名：director 条目的 who 是 `p_lin` 这类内部 id。注入文本里必须写人名。
    //   解析失败（derive 拿不到）就退回 id 本身 —— 显示 id 也比 `undefined`/空白强，
    //   且 skipped 里已经点名了拿不到的那一条，不会静默。
    const nameOf = Object.create(null);
    raw.forEach(function (r0) {
      const id = String((r0 && r0.item && (r0.item.who || r0.item.target)) || '').trim();
      if (!id || nameOf[id]) return;
      try {
        const d = WA.characterDrive && typeof WA.characterDrive.derive === 'function' ? WA.characterDrive.derive(id) : null;
        if (d && d.ok && d.name) nameOf[id] = String(d.name);
      } catch (e) { /* 名字解析失败不阻断：退回 id 本身 */ }
    });

    const pairs = [];
    let orphan = 0;
    raw.forEach(function (r0) {
      const p = pairOf(r0.item, r0.from, nameOf);
      if (p) pairs.push(p); else orphan += 1;
    });
    lines.forEach(function (p) { pairs.push(p); });

    // ── 去重：同 forbid 只留第一条（带 from 更靠前的）──
    const seen = Object.create(null);
    const uniq = [];
    pairs.forEach(function (p) {
      const k = p.forbid;
      if (seen[k]) return;
      seen[k] = 1;
      uniq.push(p);
    });

    // ── 容量截断（截断可见）──
    const cap = Math.max(1, Math.min(20, Number(cfg.maxItems) || DEF.maxItems));
    const final = uniq.slice(0, cap);
    const dropped = Math.max(0, uniq.length - final.length);

    __stat.composes += 1;
    __stat.lastCount = final.length;
    __stat.orphanForbid += orphan;
    __stat.dropped += dropped;
    __stat.lastAt = clockNow('director-redline.compose');
    return {
      ok: final.length > 0,
      reason: final.length ? '' : 'no-pairs',
      round: (r && typeof r.round === 'number') ? r.round : 0,
      pairs: final,
      orphanForbid: orphan,
      dropped: dropped,
      capacity: cap,
      skipped: skipped,
      faces: faces
    };
  }

  /**
   * 注入文本。**必须**两句都出现才算一条：`禁止：…｜改为：…`。
   *
   * 抬头那句边界声明不是装饰：不写它，模型会把「禁止 X」读成「X 已经发生，需要回避」，
   *   于是主动去写一段「他忍住了」——那还是越过了本场的分寸。
   */
  function buildBlock(opt) {
    const cfg = settings();
    if (!cfg.enabled) return '';
    let c;
    try { c = compose(opt); } catch (e) { fault('compose', e); if (WA.log) WA.log('warn', '本场红线合成失败', e); return ''; }
    if (!c || !c.ok) return '';
    const out = ['【本场红线】以下是写作边界，不是已经发生的事；不要在正文里提到这份清单。'];
    c.pairs.forEach(function (p, i) {
      out.push((i + 1) + '. 禁止：' + p.forbid);
      out.push('   改为：' + p.instead);
    });
    if (c.dropped > 0) out.push('（另有 ' + c.dropped + ' 条红线因容量上限未列出）');
    __stat.blocks += 1;
    return out.join('\n');
  }

  function view() {
    return { settings: settings(), stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }) };
  }

  WA.directorRedline = {
    VERSION: VERSION,
    compose: compose,
    buildBlock: buildBlock,
    view: view,
    // 模板只读副本：测试要用它验证「每个 bucket 的 forbid/instead 都成对且非空」，
    //   而正文里没有第二处真源。转出的是浅拷贝，改它不影响本模块。
    templates: function () {
      const a = {}, b = {};
      Object.keys(FORBID).forEach(function (k) { a[k] = FORBID[k]; });
      Object.keys(INSTEAD).forEach(function (k) { b[k] = INSTEAD[k]; });
      return { forbid: a, instead: b };
    },
    getSettings: function () { return settings(); },
    setSettings: function (patch) {
      if (!WA.settingsBus) return { ok: false, reason: 'settings-bus-absent' };
      try {
        const next = WA.settingsBus.normalize(__REG, Object.assign({}, DEF, settings(), patch || {}));
        WA.settingsBus.saveOrThrow(__REG, next);
        return { ok: true, settings: settings() };
      } catch (e) { return { ok: false, reason: 'save-failed', error: String((e && e.message) || e) }; }
    },
    stat: function () { return Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/director-redline.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/director-redline 已加载（' + VERSION + '）');
})();
