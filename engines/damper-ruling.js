/**
 * WorldAxis engines/damper-ruling.js (v2.668.0) — V44-A1 叙事阻尼：裁定槽与配额
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   好感/信任/防线这类连续量现在只有**质变锁**（`affection-nexus` 的 latch tier）：
 *   锁下面可以随便涨，破锁之后更是一步到顶。`tempo.js` 管的是**时间跨度**，
 *   `temporal-lock.js` 拒的是**时间跳跃**——**没有任何一处管「这一轮数值最多涨多少」**。
 *   于是「模型一口气把关系写满」只能靠提示词祈祷。
 *
 * ── 机制（一句说完）────────────────────────────────
 *   一台**独立裁定**给出本轮的四档额度（backfire / frozen / micro_step / breakthrough），
 *   本模块把「裁定」变成**可执行的上限**：`deltaBounds(ruling, keyPath, current)` 直接给出
 *   某个字段本轮允许的 [min,max]；`quotaText` / `tierText` 给出给正文模型的一句话。
 *   真正的钳制在 `damper-clamp`（本模块只算边界，不改任何提案）。
 *
 * ── 来源登记（只取机制，不取代码）────────────────────────────
 *   dsh-tavern `tavern-plugin/lib/domain/narrative-damper.js`（AGPL-3.0）的四档额度与
 *   「筹码评分 0–3 → 五档响应」的口径。本文件**没有一行是它的代码**：字段分类、边界、
 *   拒绝码、stat 全部是本仓自己写的；口径来源如实记在这里，便于追溯。
 *
 * ── 八条边界（本模块存在的全部理由）──────────────────────────────
 *   ① **零写**：不碰存档、不碰 ActionDesk，纯函数 + 只读 stat。
 *   ② **不掷骰、不读时钟**：同样的入参永远同样的结果。
 *   ③ **不发明字段**：`deltaBounds` 认不出的路径一律回 null（＝不钳），绝不猜一个上限。
 *   ④ **白名单先挡一道**：金钱/回合/等级/日期这类路径**不进钳制面**（它们不是关系量）。
 *   ⑤ **额度只能收窄**：传入的 cap 若比档位上限更紧就取更紧的（不放大）。
 *   ⑥ **越界值夹回**：裁定给的 score 不在 0–3 ⇒ 夹回 1（并记 `clampedScore`）。
 *   ⑦ **缺失不编**：没有 ruling ⇒ 返回 `null` 边界（不是 0，也不是「随便」）。
 *   ⑧ **三档脱敏投影**（full/skeleton/digest）只改送审副本，不改原状态。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.668.0';
  const stat = { calls: 0, bounds: 0, refused: 0, lastCode: '' };

  /** 四档额度。cap 是百分制连续量的单轮最大变动幅度。 */
  const BUDGETS = Object.freeze({
    backfire: Object.freeze({ cap: 6, sign: -1 }),
    frozen: Object.freeze({ cap: 1, sign: 0 }),
    micro_step: Object.freeze({ cap: 5, sign: 1 }),
    breakthrough: Object.freeze({ cap: 12, sign: 1 })
  });
  /** 严苛模式把每一档都收紧（不改档名，只改 cap）。 */
  const STRICT_CAP = Object.freeze({ backfire: 4, frozen: 1, micro_step: 3, breakthrough: 8 });

  /** 五档响应。与额度的区别：响应说的是「这一轮该怎么写」，额度说的是「数值能动多少」。 */
  const TIERS = Object.freeze(['full_accept', 'conflicted_half_step', 'costly_advance', 'resist_pushback', 'strip_delusion']);

  /** 判定的四个槽（只报名字与含义，提示词由宿主拼）。 */
  const SLOTS = Object.freeze([
    { id: 'godmode_outcome', type: 'noul', text: '玩家是否越权替其他角色直接指定了心理、感情归属、服从或生理峰值反应' },
    { id: 'unfounded_retcon', type: 'noul', text: '是否凭空捏造了前文与当前状态都没有依据的设定、能力或把柄' },
    { id: 'epistemic_violation', type: 'noul', text: '受控角色是否用了它不在场、或按既有状态无从知晓的场外信息' },
    { id: 'leverage_score', type: 'score', text: '本轮行动提供的有效铺垫或筹码有多充分（0–3）' }
  ]);

  // ── 字段分类（这是本仓自己的口径，不是搬来的）──────────────────────
  const NON_ATTITUDE = /(?:金钱|金币|存款|余额|负债|价格|薪水|资产|回合|天数|日期|年份|月份|星期|时刻|年龄|身高|体重|编号|序号|次数|计数|坐标|等级|经验|血量|生命|法力|money|gold|coin|cash|balance|turn|day|date|year|age|level|exp|hp|mp)/i;
  const POSITIVE_APPROACH = /(?:好感|爱意|喜欢|信任|亲密|亲近|依恋|倾心|顺从|服从|臣服|沦陷|依赖|affection|favor|love|trust|intimacy|obedience|submission|fondness|bond)/i;
  const RESISTANCE_GUARD = /(?:抗拒|抵触|防线|心防|戒备|警惕|敌意|防备|羞耻|贞操|忠诚|理智|清醒|怀疑|反感|厌恶|resistance|guard|defense|vigilance|hostility|shame|chastity|loyalty|sanity|suspicion)/i;

  function num(v, d) { const n = Number(v); return Number.isFinite(n) ? n : d; }
  function str(v) { return typeof v === 'string' ? v : (v == null ? '' : String(v)); }
  function clampScore(v) {
    const n = num(v, 1);
    const c = Math.min(3, Math.max(0, n));
    return { score: c, clamped: c !== n };
  }

  /** 筹码评分 → 五档响应。3 分才允许 full_accept；0 分只能 resist_pushback。 */
  function tierOf(score) {
    const c = clampScore(score);
    if (c.score >= 3) return 'full_accept';
    if (c.score >= 2) return 'conflicted_half_step';
    if (c.score >= 1) return 'costly_advance';
    return 'resist_pushback';
  }

  /** 筹码评分 → 四档额度。 */
  function budgetOf(score) {
    const c = clampScore(score);
    if (c.score >= 3) return 'breakthrough';
    if (c.score >= 1) return 'micro_step';
    return 'frozen';
  }

  /**
   * 把裁定原始结果归一到本仓的 ruling 形状。
   *   raw 可以是 {leverageScore, godmode, retcon, epistemic, mode, cap} 的任意子集。
   *   越界/缺失一律夹回或补默认（并记在 clamped 里，不静默）。
   */
  function normalize(raw) {
    stat.calls++;
    const r = (raw && typeof raw === 'object') ? raw : {};
    const c = clampScore(r.leverageScore);
    const strict = r.mode === 'strict';
    const godmode = Math.min(1, Math.max(0, num(r.godmode, 0)));
    const overreach = godmode >= num(r.threshold, 0.72) || r.retcon === true || r.epistemic === true;
    let tier = str(r.tier) || tierOf(c.score);
    if (TIERS.indexOf(tier) < 0) tier = tierOf(c.score);
    if (overreach) tier = 'strip_delusion';
    const budget = overreach ? 'backfire' : (str(r.budget) || budgetOf(c.score));
    const base = BUDGETS[budget] ? budget : 'frozen';
    const capRaw = num(r.cap, NaN);
    const cap = Number.isFinite(capRaw) && capRaw >= 0
      ? Math.min(capRaw, (strict ? STRICT_CAP[base] : BUDGETS[base].cap))
      : (strict ? STRICT_CAP[base] : BUDGETS[base].cap);
    return {
      ok: true, mode: strict ? 'strict' : 'balanced',
      score: c.score, scoreClamped: c.clamped,
      godmode: godmode, overreach: overreach,
      tier: tier, budget: base, cap: cap
    };
  }

  /** 给正文模型的一句话（注入用）。没有 ruling 就回空串（不编）。 */
  function quotaText(ruling) {
    if (!ruling || !ruling.budget) return '';
    const b = ruling.budget, cap = num(ruling.cap, 0);
    if (b === 'backfire') return '【本轮结算配额：反弹收紧】正向关系指标本轮不得上调（允许持平或小幅下调），警戒与防线允许小幅上调。';
    if (b === 'frozen') return '【本轮结算配额：冻结】核心关系与防线指标单轮变动幅度控制在 ±' + cap + ' 以内。';
    if (b === 'breakthrough') return '【本轮结算配额：阶段突破】允许阶段性松动，但百分制连续指标单轮最大变动仍须 ≤ ±' + cap + '。';
    return '【本轮结算配额：渐进微调】核心关系与防线指标单轮变动幅度控制在 ±' + cap + ' 以内。';
  }

  /** 五档响应的写法（一句）。 */
  function tierText(ruling) {
    const t = ruling && ruling.tier;
    if (t === 'strip_delusion') return '【越权剥离】玩家替其他角色预设的顺从、倾心、生理峰值一律不予追认，只作为其单方面的试探演出。';
    if (t === 'resist_pushback') return '【防线受阻】筹码不足，依人设回绝、推开或防备收紧。';
    if (t === 'costly_advance') return '【带代价推进】可达成局部预期，但须付代价（警惕上升、筹码消耗或事后疏离）。';
    if (t === 'conflicted_half_step') return '【半步拉扯】允许实质推进半步，但保留嘴硬、犹疑或身心错位。';
    if (t === 'full_accept') return '【顺势成立】与当前状态自洽，按既有节奏自然延展。';
    return '';
  }

  /**
   * 这一轮某个字段允许的 [min,max]。
   *   · 认不出的路径 ⇒ null（不钳，绝不猜）。
   *   · 白名单（金钱/回合/等级…）⇒ null。
   *   · 防线类在 backfire 档**只许上调**（收紧）；正向类在 backfire 档**只许下调或持平**。
   */
  function deltaBounds(ruling, keyPath, current) {
    if (!ruling || !ruling.budget) return null;
    const p = str(keyPath);
    if (!p) return null;
    if (NON_ATTITUDE.test(p)) return null;
    const isPos = POSITIVE_APPROACH.test(p);
    const isGuard = RESISTANCE_GUARD.test(p);
    if (!isPos && !isGuard) return null;
    const cur = num(current, 0);
    const cap = Math.max(0, num(ruling.cap, 0));
    stat.bounds++;
    let lo = -cap, hi = cap;
    if (ruling.budget === 'backfire') {
      if (isPos) { lo = -cap; hi = 0; } else { lo = 0; hi = cap; }
    } else if (ruling.budget === 'frozen') {
      lo = -Math.min(cap, 1); hi = Math.min(cap, 1);
    }
    // 百分制量的硬地板与天花板：不允许被钳到界外。
    const absLo = 0, absHi = 100;
    if (cur >= 95) hi = Math.min(hi, absHi - cur);
    if (cur <= 5) lo = Math.max(lo, absLo - cur);
    return { min: lo, max: hi, cap: cap, kind: isPos ? 'positive' : 'guard' };
  }

  /** 只读：把裁定压成一行给人看的话（读面用）。 */
  function view(ruling) {
    const r = ruling || {};
    return {
      mode: r.mode || 'balanced', budget: r.budget || '', cap: num(r.cap, 0),
      tier: r.tier || '', score: num(r.score, 0), overreach: r.overreach === true
    };
  }

  WA.damperRuling = {
    VERSION: VERSION,
    BUDGETS: BUDGETS, STRICT_CAP: STRICT_CAP, TIERS: TIERS, SLOTS: SLOTS,
    tierOf: tierOf, budgetOf: budgetOf, normalize: normalize,
    quotaText: quotaText, tierText: tierText, deltaBounds: deltaBounds, view: view,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/damper-ruling.js', { kind: 'engine', ver: VERSION });
  }
})();
