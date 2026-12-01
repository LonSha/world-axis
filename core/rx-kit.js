/**
 * WorldAxis core/rx-kit.js (v2.619.0) — V31 正文度量引擎共用骨架
 *
 * ── 为什么要有这个文件（18 台引擎的共同部分）──────────────────────
 *   18 台引擎各自要做的只有一件事：**一个判断**（这句话多长、对白占几成、
 *   这个配角多久没出场）。其余七件事台台一样：
 *     ① 设置读取（settingsBus 注册 + normalize + 缺省）
 *     ② 拒绝码（disabled / no-text / no-shape / bad-cfg / error）
 *     ③ 调一次 rxScan.shape（切句切段只做一遍）
 *     ④ 档位收敛到统一三档（ok / watch / alarm）+ 可解释读数
 *     ⑤ 最近一次结果的内存留存（**不落盘**）
 *     ⑥ 面板只读视图（view）与计数（stat）
 *     ⑦ 装载登记（registerModule）
 *   抄十八遍的直接后果不是「代码多」，而是**十八份会各自漂移的拒绝码**：
 *   同一个「没正文」在一处叫 no-text、另一处叫 empty、第三处干脆返回 ok:true ——
 *   于是「读不到」被当成「没问题」。本文件把②④⑦钉死一次。
 *
 * ── 一条与 V30 不同的硬决定：本批引擎**不写存档**────────────────
 *   V30 的九台要记「哪条事实在哪个楼层被注入过」——那是世界状态，必须落盘、
 *   必须有上界与驱逐点。本批量的是**正文的形态**：句长、对白比、复读率。
 *   这些是**派生读数**，不是世界状态：
 *     · 同一段正文在任何时候重算都得到同一个数（rx-scan 是纯函数）；
 *     · 落盘只会带来 18 个新容器、18 条容量登记、18 个驱逐点，而换不来
 *       任何重算得不到的信息；
 *     · 更关键：一旦落盘，「读者看不到的东西」就会被写进世界存档，
 *       而本批引擎的全部意义是**不改变世界**。
 *   故：内存里只留最近一次（`last`）+ 一个进程级环形（`ring`，默认 8 条）。
 *   进程重启即清零 —— 这是**刻意的**，不是遗漏。
 *
 * ── 边界 ─────────────────────────────────────────────────────────
 *   · 不掷骰、不读**判定**时钟（只借测量壁钟给 stat 打时标，冻结也不改它）、不读 store、
 *     不写 store、零模型调用。
 *   · 引擎缺席 rxScan ⇒ 一律 `no-shape`（缺读 != 没问题）。
 *   · `enabled:false`（默认）时 analyze 立即返回 `disabled` 且**不做任何计算**。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  const VERSION = '2.620.0';   // v2.620.0：与 23 台同批跟位（它们是缺省回退方）
  const BANDS = ['ok', 'watch', 'alarm'];
  const RING_MAX = 8;

  function clip(v, n) { return typeof v === 'string' ? v.slice(0, n || 120) : ''; }

  /** 测量时钟：与全仓同型（WA.clock.wallNow 守卫 + 壁钟兜底）。stat 时标是「这台上一次何时跑过」，
   *  属测量时间而不是判定时间 —— 冻结态下仍读真墙钟，否则「刚才跑过」会变成假话。 */
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };

  /** 三档归一：只认 ok/watch/alarm，其余（含 unknown）如实溢出到 stat。 */
  function bandOf(v) {
    const s = String(v || '');
    return BANDS.indexOf(s) >= 0 ? s : 'unknown';
  }

  /**
   * 生成一台引擎的公开面。
   * @param {object} spec
   *   name   —— 'rx-sentence-length'（用于 registerModule 与日志）
   *   ns     —— 'rxSentenceLength'（WA 上的命名空间）
   *   def    —— 缺省设置（**必须**含 enabled:false）
   *   bounds —— 可选，settingsBus 的范围表
   *   version —— 可选；本台自己的版本。缺省回退到 rx-kit 的 VERSION。
   *            【v2.620.0 修的真缺陷】此前这里没有这个参数，`api.VERSION` 恒等于
   *            rx-kit 自己的 VERSION ⇒ V32 五台（文件里写的 2.620.0）对外**声称**
   *            自己是 2.619.0。是「声明与实现分家」最轻的一种：读数看着有，值不对。
   *            版本一致性门禁只扫 index.js / manifest / tests·tools 的白名单，扫不到这里。
   *   analyze(text, shape, cfg) —— 唯一判断体，返回
   *            { band:'ok'|'watch'|'alarm', reading:..., why?:... }
   *            或 { ok:false, reason:'<码>' }
   */
  function makeEngine(spec) {
    const s = spec || {};
    const name = String(s.name || 'rx-unknown');
    const ns = String(s.ns || 'rxUnknown');
    // 本台自己的版本（缺省回退 kit 版本）：让「文件里声明的版本」真在读数里可见。
    const VER = String(s.version || VERSION);
    const def = Object.assign({ enabled: false }, s.def || {});
    const LS_KEY = 'worldaxis_' + name.replace(/-/g, '_') + '_settings_v1';
    const REG = { key: LS_KEY, def: def, module: ns };
    if (s.bounds) REG.bounds = s.bounds;
    if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([REG]);

    const stat = {
      analyzed: 0, disabled: 0, refused: 0, errored: 0,
      lastReason: '', lastBand: '', lastAt: 0, bands: { ok: 0, watch: 0, alarm: 0 }, faults: {}
    };
    let last = null;
    const ring = [];

    function fault(face, e) { stat.faults[face] = String((e && e.message) || e).slice(0, 120); }

    function settings() {
      if (!WA.settingsBus) return Object.assign({}, def);
      try {
        return WA.settingsBus.normalize(REG, Object.assign({}, def, WA.settingsBus.read(REG) || {}));
      } catch (e) { fault('settings', e); return Object.assign({}, def); }
    }

    function refuse(reason, extra) {
      stat.refused += 1;
      stat.lastReason = reason;
      return Object.assign({ ok: false, reason: reason, ns: ns }, extra || {});
    }

    /**
     * @param {string} text  —— 正文（AI 刚发出的那一条）
     * @param {object} [opts] —— { round?, floor?, force? }
     *   force:true 允许在 disabled 时也算一次（**只给专测用**，产品路径不传）。
     */
    function analyze(text, opts) {
      const cfg = settings();
      const o = opts || {};
      if (!cfg.enabled && !o.force) {
        stat.disabled += 1;
        stat.lastReason = 'disabled';
        return { ok: false, reason: 'disabled', ns: ns };
      }
      const t = typeof text === 'string' ? text : '';
      if (!t.trim()) return refuse('no-text');
      if (!WA.rxScan || typeof WA.rxScan.shape !== 'function') return refuse('no-shape');
      let shape = null;
      try { shape = WA.rxScan.shape(t); } catch (e) { fault('shape', e); return refuse('shape-threw'); }
      if (!shape || shape.ok !== true) return refuse('shape-unreadable');
      if (shape.empty) return refuse('no-text');
      let out = null;
      try {
        out = s.analyze(t, shape, cfg);
      } catch (e) { fault('analyze', e); stat.errored += 1; return refuse('analyze-threw', { error: String((e && e.message) || e) }); }
      if (!out || out.ok === false) {
        return refuse(clip(out && out.reason, 40) || 'no-verdict');
      }
      const band = bandOf(out.band);
      const row = {
        ok: true,
        ns: ns,
        band: band,
        reading: out.reading === undefined ? null : out.reading,
        why: clip(out.why, 160),
        round: (typeof o.round === 'number' && isFinite(o.round)) ? o.round : null,
        floor: (typeof o.floor === 'number' && isFinite(o.floor)) ? o.floor : -1,
        at: clockWall()   // 纯测量时间（不参与任何判定，也不入档）
      };
      stat.analyzed += 1;
      stat.lastReason = 'ok';
      stat.lastBand = band;
      stat.lastAt = row.at;
      if (band !== 'unknown') stat.bands[band] += 1;
      last = row;
      const point = { band: band, reading: row.reading, round: row.round };
      if (typeof o.chatId === 'string') point.chatId = o.chatId;
      ring.push(point);
      while (ring.length > RING_MAX) ring.shift();
      return Object.assign({}, row);
    }

    /** 面板只读视图：不计算、不写盘、不改 last。 */
    function view() {
      const cfg = settings();
      return {
        ns: ns,
        version: VER,
        enabled: !!cfg.enabled,
        settings: cfg,
        band: last ? last.band : (cfg.enabled ? 'unknown' : 'disabled'),
        reading: last ? last.reading : null,
        why: last ? last.why : '',
        last: last ? Object.assign({}, last) : null,
        ring: ring.slice(),
        storeWrites: 0,
        stat: Object.assign({}, stat, { faults: Object.assign({}, stat.faults) })
      };
    }

    function setSettings(patch) {
      if (!WA.settingsBus) return { ok: false, reason: 'settings-bus-absent' };
      try {
        const next = WA.settingsBus.normalize(REG, Object.assign({}, def, settings(), patch || {}));
        WA.settingsBus.saveOrThrow(REG, next);
        return { ok: true, settings: settings() };
      } catch (e) { return { ok: false, reason: 'save-failed', error: String((e && e.message) || e) }; }
    }

    // 导出面按 O8 口径收紧：NS / BANDS 曾是**冗余副本**——
    //   ns 的真实读数口是 view().ns（面板与诊断都读它），BANDS 的真实读数口是
    //   WA.rxKit.BANDS（唯一词表，专锁也是读那一处）。台台再挂一份 = 18 个副本、
    //   18 个会各自漂移的口，且全仓零引用 ⇒ 删除而不是登记。
    const api = {
      VERSION: VER,
      analyze: analyze,
      view: view,
      getSettings: function () { return settings(); },
      setSettings: setSettings,
      reset: function () { last = null; ring.length = 0; return { ok: true }; },
      stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
    };
    return api;
  }

  // 导出面：makeEngine（18 台唯一构造入口）+ BANDS（诊断/专测要断言档位词表）。
  //   bandOf 是 makeEngine 内部的三档归一，外部零引用 ⇒ 不导出（函数体不动）。
  WA.rxKit = { VERSION: VERSION, BANDS: BANDS.slice(), makeEngine: makeEngine };
})();