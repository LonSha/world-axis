/**
 * WorldAxis core/rx-trend.js (v2.620.0) — V32 趋势底座（读 ring，不读正文）
 *
 * ── 它治什么（缺口，先看现场）──────────────────────────────────────
 *   V31 的 18 台每台都维护 ring（view().ring，最近 8 条），里面已经带着
 *   band / reading / round。但全仓**零消费方**：
 *     grep -rn ring --include=*.js engines/ core/ ui/ render/ | grep -v rx-kit
 *   找不到一处读它。
 *
 *   于是 V31 只能回答「这一轮写得怎么样」，回答不了三个真问题：
 *     · 句长连续五轮 watch，是在变好还是变坏？
 *     · 上一轮 alarm 了，这一轮回 ok，是真的改好了还是只是这段短？
 *     · 18 台里哪几台在**反复**同一档（缠着的病）？
 *
 *   本模块只做一件事：把已经存在的 ring 读成**趋势读数**。
 *   它不重新量正文、不读 store、不写盘、不调模型。
 *
 * ── 为什么不做持久化（与 rx-kit 同一条推理）──────────────────────
 *   ring 是进程级内存，重启即清零 —— 这是 rx-kit 头注释里**刻意的**选择。
 *   本模块也**不**替它落盘：一旦把趋势写进存档，「读者看不到的派生量」
 *   就成了世界状态，而 V31/V32 整条线的意义是**不改变世界**。
 *   跨会话的趋势是另一个问题（需要显式快照与容量登记），本版不做。
 *
 * ── 输入契约（只认这三个字段，其余一律不读）────────────────────
 *   ring 条目形状（rx-kit.js 第 138 行）：{ band, reading, round }
 *     · band：ok / watch / alarm（rx-kit 已归一，本模块不再自算档位）
 *     · reading：该台自己的读数对象，**本模块只看白名单里的数值字段**
 *     · round：轮号，可为 null（无轮号时不影响，斜率用样本序）
 *
 * ── 四个读数（每个都是纯函数，同输入同输出）────────────────────
 *   ① trend(core)      —— 档位序列的趋势：improving / worsening / steady / volatile / unknown
 *   ② streak(core)     —— 当前档位连续了多少条（缠着的病）
 *   ③ slope(core, f)   —— 白名单数值字段的线性斜率（每条多少单位）
 *   ④ board(units)     —— 18 台一张表：哪几台在恶化、哪几台缠同一个档
 *
 * ── 边界（否定式，每条都有判据咬）────────────────────────────────
 *   · 样本不足（< MIN_SAMPLES）一律 unknown，**不拿两条读数当趋势**。
 *   · 只读白名单字段；未知字段返回 no-field，不猜、不把字符串当数。
 *   · 档位只认三值；出现别的（含 undefined）计入 stat.faults。
 *   · 零写盘：不声明 STORE_KEY。view().storeWrites 恒 0。
 *   · 不掷骰、不读时钟判定、不读 store、零模型调用。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';
  const STORE_KEY = null;   // 明确没有：本模块不写存档

  // 三档词表与序：与 rx-kit.BANDS **同源**（读它，不另立一份）。
  //   rx-kit 缺席时退回字面量：本模块不能因为底座顺序变化就整台哑掉。
  function bands() {
    if (WA.rxKit && Array.isArray(WA.rxKit.BANDS) && WA.rxKit.BANDS.length === 3) return WA.rxKit.BANDS;
    return ['ok', 'watch', 'alarm'];
  }
  function rankOf(band) {
    const B = bands();
    const i = B.indexOf(String(band));
    return i < 0 ? -1 : i;
  }

  /** 趋势判据用的最小样本数。少于它一律 unknown —— 两条读数能连成任何「趋势」。 */
  const MIN_SAMPLES = 3;

  const stat = { reads: 0, refused: 0, lastReason: '', faults: {} };
  function fault(face, e) { stat.faults[face] = String((e && e.message) || e).slice(0, 120); }

  function refuse(reason, extra) {
    stat.refused += 1;
    stat.lastReason = reason;
    return Object.assign({ ok: false, reason: reason }, extra || {});
  }

  /** 只认数组里带三值 band 的条目；其余一律丢掉（不猜它的形状）。 */
  function cleanRing(ring) {
    if (!Array.isArray(ring)) return null;
    const out = [];
    for (let i = 0; i < ring.length; i += 1) {
      const r = ring[i];
      if (!r || typeof r !== 'object') continue;
      const band = String(r.band == null ? '' : r.band);
      if (band === 'ok' || band === 'watch' || band === 'alarm') {
        out.push({
          band: band,
          reading: r.reading || null,
          round: (typeof r.round === 'number' && isFinite(r.round)) ? r.round : null
        });
      } else {
        fault('band', '非三值档位：' + band.slice(0, 20));
      }
    }
    return out;
  }

  /**
   * ① 档位趋势。
   *   只拿**首尾**比是错的：ok,alarm,ok 的首尾相同却是一次跌落。
   *   故用「相邻差分之和」的符号 —— 它同时吃掉回升与跌落。
   * @returns {{ok:true, trend, from, to, delta, up, down, flat, samples}}
   */
  function trend(core) {
    const ring = cleanRing(core);
    if (ring === null) return refuse('bad-ring');
    stat.reads += 1;
    if (ring.length < MIN_SAMPLES) {
      return refuse('insufficient-samples', { samples: ring.length, need: MIN_SAMPLES });
    }
    const B = bands();
    let delta = 0, up = 0, down = 0, flat = 0;
    for (let i = 1; i < ring.length; i += 1) {
      const d = rankOf(ring[i].band) - rankOf(ring[i - 1].band);
      delta += d;
      if (d > 0) up += 1; else if (d < 0) down += 1; else flat += 1;
    }
    // volatile = 既在好转又在恶化，且两边都不少于 2 次（互相抵不掉的来回抖）。
    //   阈值 2：一次单峰起伏（ok→alarm→ok）不算抖，那是事件不是波动。
    // 【v2.620.0 实测真缺陷】初版只认「净 delta 的正负」：ok→alarm→ok 的 delta
    //   正好抵消为 0 ⇒ 判 steady。而那条序列中间出过一次 alarm —— 那是**冲高回落**，
    //   不是稳态，把它报成 steady 等于把最该看的那一轮抹掉（与 V31 那三处同族：
    //   判据读的量和事实关心的量不是同一个）。
    //   现口径：delta===0 时再分三种 ——
    //     · 一次都没动（up+down===0）             ⇒ steady（真的平）
    //     · 上来又下去（首档 === 末档 且 中间有峰） ⇒ volatile（冲高回落）
    //     · 停在别处（首档 ≠ 末档，净变 0 靠平账） ⇒ 按末档相对首档判不出方向，仍报 volatile
    //   单峰（up=1,down=1）**故意**算 volatile 而不算 steady：它是一次真实起伏。
    let v = 'steady';
    if (Math.min(up, down) >= 2) v = 'volatile';
    else if (delta < 0) v = 'improving';   // rank 小 = 好（ok = 0）
    else if (delta > 0) v = 'worsening';
    else if (up + down > 0) v = 'volatile';   // 净变化为 0 但动过 ⇒ 不是稳态
    return {
      ok: true, trend: v, samples: ring.length,
      from: ring[0].band, to: ring[ring.length - 1].band, delta: delta,
      up: up, down: down, flat: flat, bands: B.slice()
    };
  }

  /**
   * ② 当前档位连续了多少条（从最新往前数，遇到不同档就停）。
   *   这是「缠着的病」：连续 5 轮 watch 与孤立 1 轮 watch 是两件事。
   */
  function streak(core) {
    const ring = cleanRing(core);
    if (ring === null) return refuse('bad-ring');
    stat.reads += 1;
    if (!ring.length) return refuse('insufficient-samples', { samples: 0, need: 1 });
    const lastBand = ring[ring.length - 1].band;
    let n = 0;
    for (let i = ring.length - 1; i >= 0; i -= 1) {
      if (ring[i].band !== lastBand) break;
      n += 1;
    }
    return { ok: true, band: lastBand, length: n, samples: ring.length, sticky: n >= 3 };
  }

  // 白名单：只允许这些数值字段进斜率。
  //   为什么白名单而不是「所有 number 字段」：reading 里混着 longChars 这类**配置回显**，
  //   对它算斜率毫无意义（那是设置项，不是逐轮变化的量）。
  const SLOPE_FIELDS = {
    sentences: 1, overLong: 1, overRatio: 1, meanChars: 1, p90: 1, maxChars: 1,
    maxPara: 1, paraMean: 1, ratio: 1, extraChars: 1, chained: 1, worstCommas: 1,
    runLongest: 1, perSentence: 1, hits: 1, maxPerSentence: 1, cover: 1, first: 1,
    third: 1, perParagraph: 1, readings: 1, total: 1, repeated: 1, perKChars: 1, chars: 1
  };

  /**
   * ③ 白名单数值字段的线性斜率（最小二乘，x = 样本序，y = 字段值）。
   *   x 用样本序而不是 round：ring 是定长 8 的环形，round 可能为 null。
   */
  function slope(core, field) {
    const ring = cleanRing(core);
    if (ring === null) return refuse('bad-ring');
    stat.reads += 1;
    const f = String(field == null ? '' : field);
    if (!SLOPE_FIELDS[f]) return refuse('no-field', { field: f });
    const xs = [], ys = [];
    for (let i = 0; i < ring.length; i += 1) {
      const d = ring[i].reading;
      if (!d || typeof d[f] !== 'number' || !isFinite(d[f])) continue;
      xs.push(xs.length); ys.push(d[f]);
    }
    if (xs.length < MIN_SAMPLES) {
      return refuse('insufficient-samples', { samples: xs.length, need: MIN_SAMPLES, field: f });
    }
    const n = xs.length;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i += 1) {
      sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i];
    }
    const den = n * sxx - sx * sx;
    if (!den) return refuse('degenerate', { field: f });
    const m = (n * sxy - sx * sy) / den;
    return {
      ok: true, field: f, slope: Math.round(m * 1e6) / 1e6,
      first: ys[0], last: ys[n - 1], samples: n
    };
  }

  /**
   * ④ 18 台一张表：只报「值得看一眼」的，不报全量。
   *   入参 units = [{ ns, label?, ring }]；缺席的台不报（不凭空造一行）。
   */
  function board(units) {
    if (!Array.isArray(units)) return refuse('bad-units');
    stat.reads += 1;
    const rows = [];
    const skipped = [];
    for (let i = 0; i < units.length; i += 1) {
      const u = units[i] || {};
      const ns = String(u.ns == null ? '' : u.ns);
      if (!ns) { skipped.push('?'); continue; }
      const ring = cleanRing(u.ring);
      if (!ring || ring.length < MIN_SAMPLES) { skipped.push(ns); continue; }
      const t = trend(ring), s = streak(ring);
      if (t.ok !== true || s.ok !== true) { skipped.push(ns); continue; }
      // 只报两种：在恶化（trend == worsening）或缠着非 ok 档（sticky 且末档非 ok）。
      const bad = (t.trend === 'worsening') || (s.sticky && s.band !== 'ok');
      if (!bad) continue;
      rows.push({
        ns: ns, label: u.label || ns, trend: t.trend,
        band: s.band, streak: s.length, delta: t.delta
      });
    }
    rows.sort(function (a, b) {
      // 先按「缠得久」，再按恶化幅度：连续 5 轮 watch 比一次下滑更需要改。
      return (b.streak - a.streak) || (b.delta - a.delta) || (a.ns < b.ns ? -1 : 1);
    });
    return {
      ok: true, rows: rows, skipped: skipped,
      counts: { flagged: rows.length, skipped: skipped.length }
    };
  }

  function view() {
    return {
      version: VERSION, storeWrites: 0,
      minSamples: MIN_SAMPLES, slopeFields: Object.keys(SLOPE_FIELDS),
      stat: Object.assign({}, stat, { faults: Object.assign({}, stat.faults) })
    };
  }

  WA.rxTrend = {
    VERSION: VERSION,
    MIN_SAMPLES: MIN_SAMPLES,
    trend: trend, streak: streak, slope: slope, board: board, view: view,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('core/rx-trend.js', { kind: 'core', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] core/rx-trend 已加载（' + VERSION + '）');
  }
})();
