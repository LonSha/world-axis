/**
 * WorldAxis engines/tension-wakeup.js (v2.644.0) — 张力/停滞驱动的编排唤醒判定
 *
 * 【缝合来源】NDE-V5 的 evaluateBrainWakeup + checkCircuitBreaker：
 *   只取"什么条件下该唤醒后台编排、何时熔断"的纯判定纪律，不搬双模型 API/state 形状/UI。
 *
 * 【它治什么】WA 的 director-review 管"要不要放行某条排期"，但没有一个统一的
 *   "这一轮要不要叫醒后台编排重算沙盘"的判定面。现场 grep wakeup/circuit 引擎侧零命中。
 *   没有它，要么每轮都重算（烧钱+抖动），要么永远不重算（沙盘僵死）。
 *
 * 【唤醒信号（按优先级，命中即返回，理由可点名）】
 *   ① 引擎关闭 / 手动模式 / 开场白阶段 → 不唤醒（三种不同 reason）；
 *   ② 未初始化且正文不足 → 留白；已落定 → 开卷(initialize)；
 *   ③ 重大拓扑转折 / 紧急唤醒 → 立即 tick；
 *   ④ 可用引子耗尽 / 玩家连续换方向 / 咬定方向过保护期 → tick；
 *   ⑤ 发酵保护期内 → 不唤醒（除非前面命中）；
 *   ⑥ 正文复读停滞 / 新世界书词条 / 周期刷新 / 沙盘寿命到期 → tick；
 *   ⑦ 其余 → 不打扰。
 *
 * 【熔断】recentCallTimestamps 里落在一分钟窗口内的次数 >= 上限 → allowed:false。
 *   窗口边界用 now - ts < windowMs（严格小于），与 NDE 同源。
 *
 * 【边界】纯函数：不改入参、不读 WA.store/localStorage、不写盘、零模型调用；
 *   所有阈值外部传入或取保守默认；未知数值一律走"不唤醒"的保守侧，不猜。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.645.0';
  const WINDOW_MS = 60000;
  const FERMENTATION_LOCK = 3;
  const BLUEPRINT_MAX_LIFESPAN = 8;

  function num(v, dflt) {
    return (typeof v === 'number' && isFinite(v)) ? v : dflt;
  }
  function positive(v, dflt) {
    const n = num(v, dflt);
    return n > 0 ? n : dflt;
  }

  /**
   * @param {object} s 局面：{enabled, mode, initialized, floor, pendingTopologyChange,
   *   changeReason, urgent, urgentReason, usableSparks, turnsSince, topicShiftStreak,
   *   engagedTurns, proseLoopStreak, newWorldbookEntries, turnsSinceBrain}
   * @param {object} cfg {triggerMode:'auto'|'manual'|'paused', cooldownTurns, singleModel,
   *   isBlankOrMinimalCard, assistantTurnCount}
   * @returns {{shouldWake:boolean, kind:string, reason:string}}
   */
  function evaluate(s, cfg) {
    const c = s || {};
    const o = cfg || {};
    const mode = o.triggerMode === undefined ? 'auto' : o.triggerMode;
    if (c.enabled === false) return { shouldWake: false, kind: 'none', reason: '引擎已关闭' };
    if (mode !== 'auto') {
      return { shouldWake: false, kind: 'none', reason: mode === 'paused' ? '后台编排已暂停' : '当前为仅手动唤醒模式' };
    }
    const floor = num(c.floor, -1);
    if (floor < 2) return { shouldWake: false, kind: 'none', reason: '开场白阶段不自动唤醒（首轮正文落定后启动）' };
    if (!c.initialized) {
      if (o.isBlankOrMinimalCard && positive(o.assistantTurnCount, 1) < 2) {
        return { shouldWake: false, kind: 'none', reason: '空白/极简卡前 1~2 轮自然留白' };
      }
      return { shouldWake: true, kind: 'initialize', reason: '开局实况已落定，执行开卷编排' };
    }
    if (c.pendingTopologyChange === true) {
      return { shouldWake: true, kind: 'tick', reason: '重大拓扑转折：' + (String(c.changeReason || '').trim() || '场景/关系大转折') };
    }
    if (c.urgent === true) {
      return { shouldWake: true, kind: 'tick', reason: '紧急唤醒：' + (String(c.urgentReason || '').trim() || '局势重大偏航') };
    }
    const usable = Math.max(0, num(c.usableSparks, 0));
    const turns = Math.max(0, num(c.turnsSince, 0));
    if (usable === 0 && turns >= 1) {
      return { shouldWake: true, kind: 'tick', reason: '可用引子已全部兑现/耗尽，唤醒编排补给' };
    }
    const engaged = Math.max(0, num(c.engagedTurns, 0));
    const hasBite = engaged >= 2;
    const shift = Math.max(0, num(c.topicShiftStreak, 0));
    if (shift >= 2 && turns >= 2) {
      return { shouldWake: true, kind: 'tick', reason: '玩家连续 ' + shift + ' 轮推进新方向，动态接轨' };
    }
    if (hasBite && num(c.brainCalls, 9) <= 1 && turns >= 2) {
      return { shouldWake: true, kind: 'tick', reason: '玩家咬定开卷方向，打破保护期深挖' };
    }
    const single = Boolean(o.singleModel);
    if (!single && turns < FERMENTATION_LOCK) {
      return { shouldWake: false, kind: 'none', reason: '伏笔发酵保护期（' + turns + '/' + FERMENTATION_LOCK + ' 轮）' };
    }
    if (Math.max(0, num(c.proseLoopStreak, 0)) >= 2) {
      return { shouldWake: true, kind: 'tick', reason: '正文连续复读停滞，注入新变数' };
    }
    if (c.newWorldbookEntries === true && turns >= 2) {
      return { shouldWake: true, kind: 'tick', reason: '新激活的世界书词条，增量吸收' };
    }
    const periodic = Math.max(2, positive(o.cooldownTurns, 5));
    if (single) {
      if (turns >= periodic) return { shouldWake: true, kind: 'tick', reason: '单模型周期刷新（' + turns + '/' + periodic + ' 轮）' };
      return { shouldWake: false, kind: 'none', reason: '单模型模式等待下一次周期刷新' };
    }
    const lifespan = Math.max(periodic, BLUEPRINT_MAX_LIFESPAN);
    if (turns >= lifespan) return { shouldWake: true, kind: 'tick', reason: '沙盘达保底寿命（' + turns + '/' + lifespan + ' 轮）' };
    return { shouldWake: false, kind: 'none', reason: '当前戏势自然流动，暂不打扰' };
  }

  /** v2.644.0：时钟守卫（**单行式**，与 intel / life / coop / artifice-degradation 同款）。
   *  原先 `checkBreaker` 里 `num(now, Date.now())` 是裸调 —— 绕过 core/clock 的冻结，
   *  回放对不上时只能全库通读（v2.22.0 的静态判据正是为此设的）。
   *  站点名让「冻结之后时间还从哪漏」能定位到具体引擎。 */
  function clockNow(site) { try { return WA.clock.now(site || 'tension-wakeup'); } catch (e) { return Date.now(); } }

  /** 一分钟滑动窗口熔断。timestamps 不改动。 */
  function checkBreaker(recentTimestamps, limit, now) {
    const lim = Math.max(1, positive(limit, 6));
    const t = num(now, clockNow('tension-wakeup/breaker'));
    const arr = Array.isArray(recentTimestamps) ? recentTimestamps : [];
    let recent = 0;
    for (let i = 0; i < arr.length; i++) {
      const ts = num(arr[i], null);
      if (ts !== null && t - ts < WINDOW_MS) recent++;
    }
    if (recent >= lim) {
      return { allowed: false, reason: '熔断已触发：最近 1 分钟已调用 ' + recent + '/' + lim + ' 次' };
    }
    return { allowed: true, reason: 'ok' };
  }

  WA.tensionWakeup = {
    VERSION: VERSION,
    WINDOW_MS: WINDOW_MS,
    FERMENTATION_LOCK: FERMENTATION_LOCK,
    BLUEPRINT_MAX_LIFESPAN: BLUEPRINT_MAX_LIFESPAN,
    evaluate: evaluate,
    checkBreaker: checkBreaker
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/tension-wakeup.js', { kind: 'engine', ver: VERSION });
  }
})();