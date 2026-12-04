/** V9: opt-in five-stage scheduling. Stage writes remain owned by backstage.
 *
 *  v2.625.0（R305 SNS-3 / EX-1→EX-3）：**阶段推进必须留下玩家能发现的东西**。
 *    缺口现场：tick() 把 stage 从 A 推到 B，只在 `buildBlock()` 里给自己的推演提示
 *    写一行「仅阶段推进，具体事件尚待叙事确认」—— 玩家侧一个字都看不到（tracePost 零调用）。
 *    于是「世界在动」与「世界没动」在正文里长得一样。
 *    本批只推进**可见**暗流（known/direct/public）才留痕：hidden/private 的推进不得
 *    被玩家发现，留痕就等于剧透。同一轮同一暗流只留一次（tracedRound 幂等）。
 *  v2.626.0（R306 债②）：v2.625.0 那版留痕有两个当场就露出来的洞。
 *    ① **只认「这一轮」**：判据是 `advanceLast.round === round`，于是同一轮里第二跳不留痕；
 *    ② **只认调度器自己**：`c.stage` 被别人改（undercurrent-calendar 的两个显式写口
 *       alignWithFestival / triggerByMessage 就是绕开调度器直接写 stage 的）之后，
 *       记账位置 `advanceLast` 还停在旧值，而判据又要求 round 相等 —— 那笔推进**永远留不下痕**。
 *    改法不是加个 if，是换判据：留痕的触发条件从「本轮谁被推过」改成
 *    **「在同一把梯子上，位置比上次记的更靠前」**——
 *      · 位置由 calendar 的窗口表判定（`etaDays` 越小越接近撞上），不在这里硬编码顺序；
 *      · 于是调度器推进与外部直改走的是同一条判据，谁动的一视同仁；
 *      · 来路不同的两笔在痕迹的 `source` 上分开写（`storyline-advance` /
 *        `storyline-advance:external`），读的人仍然分得清是「世界按节拍走」还是「有人提前引爆」；
 *      · 后退、或只换了个同档拼写（latent ↔ 潜伏），**不留痕**，但要把记账位置跟上 ——
 *        否则每一轮都会把同一笔重新判一次。
 *    hidden 照旧不留痕，且**连记账位置一起跟上**：这样它日后变成可见时，不会把陈年旧账
 *    一次性倒进正文（那是另一种剧透）。
 *  Never copy hidden titles, summaries or public_trace into this general prompt source.
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const REG = {key:'worldaxis_storyline_advance_settings_v1',module:'storylineAdvance',def:{enabled: true,turnsPerStage:3},bounds:{turnsPerStage:[1,30]}};
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([REG]);
  function settings(){return WA.settingsBus.normalize(REG,Object.assign({},REG.def,WA.settingsBus.read(REG)));}
  const stats={runs:0,moved:0,skipped:0,failed:0,traced:0,adopted:0};
  const VISIBLE = ['known','direct','public'];
  function traceKey(a, b) { return String(a) + '>' + String(b); }
  /**
   * 阶段 → 「离撞上还有多远」（越小越近）。
   *   单一真源是 `WA.undercurrentCalendar.STAGE_WINDOWS`：它登记了五段正式名、
   *   三段旧口径（含 latent/active 两个英文拼写）与一堆自由文本别名，是这份仓里
   *   唯一给「阶段词」定过档位的表。本模块**不再另立一套顺序**，只借它的档位比大小。
   *   拿不到表就返回 null —— 判不出「是不是推进」时宁可不留痕，也不瞎报。
   */
  function closeness(stage) {
    try {
      const T = WA.undercurrentCalendar && WA.undercurrentCalendar.STAGE_WINDOWS;
      if (!T) return null;
      const raw = String(stage == null ? '' : stage).trim();
      if (!raw) return null;
      if (T[raw] && typeof T[raw].etaDays === 'number') return T[raw].etaDays;
      const low = raw.toLowerCase();
      const keys = Object.keys(T);
      for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === low && typeof T[keys[i]].etaDays === 'number') return T[keys[i]].etaDays;
      }
      return null;
    } catch (e) { return null; }
  }
  /** 从 from 走到 to 是不是「往前推了一步」：位置数字变小才算，同档或后退都不算。 */
  function movedForward(from, to) {
    const a = closeness(from), b = closeness(to);
    return a != null && b != null && b < a;
  }
  function emitTraces(round) {
    const RP = WA.tracePost;
    if (!RP || typeof RP.post !== 'function') return 0;
    let rows = [];
    try { rows = (WA.store.get().currents || []).filter(function (c) { return c && c.autoAdvance === true; }); }
    catch (e) { return 0; }
    if (!rows.length) return 0;
    const plan = [];
    rows.forEach(function (c) {
      const last = c.advanceLast;
      if (!last || typeof last !== 'object' || !last.to) return;   // 没有记账位置就没有比法
      const here = String(c.stage == null ? '' : c.stage);
      if (here && here !== String(last.to) && movedForward(last.to, here)) {
        // 外部直改：stage 已经比记账位置更靠前 —— 有人绕过了调度器（不论是不是本轮）。
        //   这一支必须**排在调度推进之前**：同一轮里先被调度推过、又被外部改过的暗流，
        //   记账位置停在调度那一跳，外部那一跳会被当成「没有变化」而永远留不下痕。
        plan.push({ c: c, key: traceKey(last.to, here), from: last.to, to: here, by: 'external' });
        return;
      }
      if (last.round === round) {
        // 本轮调度推进：按「这一跳」去重，不再按「这一轮」—— 同轮第二跳也该有自己那条。
        const key = traceKey(last.from, last.to);
        if (last.tracedKey !== key && movedForward(last.from, last.to)) {
          plan.push({ c: c, key: key, from: last.from, to: last.to, by: 'scheduler' });
        }
        return;
      }
      if (here && here !== String(last.to)) {
        // 后退 / 同档换拼写：不留痕，但记账位置要跟上，否则每轮都会重判同一笔。
        plan.push({ c: c, key: traceKey(last.to, here), adopt: true });
      }
    });
    if (!plan.length) return 0;
    let n = 0;
    // 先写痕迹（tracePost 自己有写路径，不能嵌在本模块的事务里），再单独回收幂等标记。
    plan.forEach(function (p) {
      if (p.adopt || VISIBLE.indexOf(p.c.visibility) < 0) return;   // 隐藏暗流推进不得被玩家发现
      try {
        RP.post({ what: String(p.c.title || '').slice(0, 40) + '：' + p.from + '→' + p.to,
          kind: '暗流', place: '', life: 6,
          source: p.by === 'external' ? 'storyline-advance:external' : 'storyline-advance' });
        n++;
      } catch (e) { /* 留痕失败不伪造 */ }
    });
    try {
      WA.store.transact(function (d) {
        plan.forEach(function (p) {
          const t = (d.currents || []).find(function (x) { return x && x.id === p.c.id; });
          if (!t) return;
          if (p.by === 'external') t.advanceLast = { from: p.from, to: p.to, round: round, by: 'external' };
          if (p.adopt) t.advanceLast = { from: p.from, to: p.to, round: t.advanceLast && t.advanceLast.round, by: 'adopt' };
          if (!t.advanceLast) return;
          t.advanceLast.tracedKey = p.key;
        });
        return true;
      }, 'storyline-advance:trace');
      if (n === 0) stats.adopted += plan.length;
    } catch (e) { /* 标记失败下轮重试（痕迹已写，至多重复一条，不会漏） */ }
    return n;
  }
  function tick(){
    const c=settings();if(!c.enabled)return {ok:false,reason:'disabled'};
    stats.runs++;
    if(!WA.backstage || !WA.backstage.advanceManagedCurrents){stats.failed++;return {ok:false,reason:'owner-missing'};}
    const round=WA.evolution.roundOf();
    const r=WA.backstage.advanceManagedCurrents({round:round,turnsPerStage:c.turnsPerStage});
    if(r&&r.ok){stats.moved+=r.moved;stats.skipped+=r.skipped;}else stats.failed++;
    // 留痕**每一轮都跑**（不只在 r.moved>0 时）：外部直改的那一笔不会让 moved 动，但它必须留痕。
    const t=emitTraces(round);stats.traced+=t;
    if(r&&typeof r==='object')r.traced=t;
    return r;
  }
  function buildBlock(){
    if(!settings().enabled)return '';
    const round=WA.evolution.roundOf(),rows=(WA.store.get().currents||[]).filter(c=>c&&c.autoAdvance===true&&c.advanceLast&&c.advanceLast.round===round&&VISIBLE.indexOf(c.visibility)>=0&&String(c.advanceLast.from)!==String(c.advanceLast.to));
    const lines=rows.map(c=>'- '+String(c.title).slice(0,100)+'：'+c.advanceLast.from+'→'+c.advanceLast.to+'（仅阶段推进，具体事件尚待叙事确认）');
    // Never copy hidden titles, summaries or public_trace into this general prompt source.
    return lines.length?'[暗流阶段推进]\n'+lines.join('\n'):'';
  }
  WA.storylineAdvance={getSettings:settings,setSettings:p=>WA.settingsBus.saveOrThrow(REG,WA.settingsBus.normalize(REG,Object.assign({},settings(),p||{}))),tick,buildBlock,stat:()=>Object.assign({},stats)};
  if(WA.registerModule)WA.registerModule('engines/storyline-advance.js',{kind:'engine',ver:'2.626.0'});
})();