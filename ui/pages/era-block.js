/**
 * WorldAxis ui/pages/era-block.js (v2.651.0) — OPV38-16 纪元与换档（时间轴页）
 *
 * ── 它治什么（缺口）────────────────────────────────────────────────
 *   `engines/era-read.js` 已经把四处「时代」合成一句话（现在哪个纪元 / 换档还剩几天 /
 *   这地方换过几个阶段 / 哪条路断了），但本文件之前**时间轴页上没有这一行** ——
 *   玩家能看到三种时间，看不到「现在是第几纪元、变了什么、下次何时」。
 *
 * ── 本块纪律 ───────────────────────────────────────────────────────
 *   ① **零业务逻辑**：读数全取 `WA.eraRead.read()`，本块不改口径、不补数据、
 *      不自己算纪元 —— 引擎说缺席就在页面上写「缺席」，不拿空表冒充「什么都没变」。
 *   ② **缺口必须点名**：`absent[]` 逐条渲染。这是本块存在的理由之一 ——
 *      「只核了你点名的 3 条通路」与「所有通路都通」在界面上长得必须不一样。
 *   ③ **输入即真源**：周期名 / 地区 / 通路列表由玩家填；不填就不猜
 *      （引擎的 read 也是这么定的，本块不替它编默认值）。
 *   ④ **零世界写**：全文件无 `store.transact`、无 `draft.` 写入、无 localStorage。
 *
 * ── v2.652.0（本轮）：补上「本台设置」入口 ─────────────────────────────
 *   缺口不是猜的，是门禁读数：`tests/o8-consumer-gate-v2187.js` 的 B1 报
 *   「未登记的无消费者导出数 = 6」，其中两枚就是 `eraRead.getSettings / setSettings`。
 *   形态与 `actPreflight.getSettings` 同族（`settings-registry-only`）：模块把设置键
 *   注册进了 settingsBus（可落盘、可程序化读写），**但产品面没有任何一处调用这两口**
 *   —— 于是 `maxChanged`（变更多少处就截断）与 `maxPaths`（数几条通路）这两条
 *   **内容取舍**由实现替玩家定死，玩家改不到。本仓对这类形态已判过很多次：
 *   「设置存在但改不到，等同不可用」。故本区把读口接到控件、写口接到按钮：
 *     · 只发动作：写盘走 `eraRead.setSettings`（引擎内唯一写路径，含 bounds 归一）；
 *     · 回显按真实结果：`ok:false` 就报失败，不假装已保存；
 *     · 区间取自登记表声明（`settingsBus.boundsOf`），界面能拖到的范围 == 引擎接受的契约。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VER = '2.651.0';
  let BOUND = false, LAST = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) {
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '&') return '&amp;';
      return String.fromCharCode(38) + 'quot;';
    });
  }
  function has() { return !!(WA.eraRead && typeof WA.eraRead.read === 'function'); }
  function canSet() { return !!(WA.eraRead && typeof WA.eraRead.getSettings === 'function'
    && typeof WA.eraRead.setSettings === 'function'); }
  /** 登记表声明的区间 → 控件 min/max（界面能拖到的范围 == 引擎接受的契约）。 */
  function boundsOf(key, k, fb) {
    try {
      if (WA.settingsBus && typeof WA.settingsBus.boundsOf === 'function') {
        const b = WA.settingsBus.boundsOf(key) || {};
        if (Array.isArray(b[k])) return b[k];
      }
    } catch (e) { /* 读不到区间就退回面板默认 —— 不假装「任意值都收」 */ }
    return fb;
  }
  const LS_KEY = 'worldaxis_eraread_settings_v1';
  /** 本台设置区。引擎缺席 / 读写口缺席时**不渲染假控件**，而是写明缺口。 */
  function settingsHtml() {
    if (!has()) return '';
    if (!canSet()) {
      return '<div class="wa-sec" style="font-weight:600">本台设置</div>'
        + '<div class="wa-dim" id="wa-era-set-absent">纪元引擎的读写口缺席'
        + '（getSettings / setSettings 未导出）—— 这不是「设置都合适」，是入口缺口</div>';
    }
    let cfg = null;
    try { cfg = WA.eraRead.getSettings(); } catch (e) { cfg = null; }
    if (!cfg) {
      return '<div class="wa-sec" style="font-weight:600">本台设置</div>'
        + '<div class="wa-dim" id="wa-era-set-absent">读设置失败（getSettings 抛错）'
        + ' —— 拿不到现值就不给控件，免得拖一下就写错数</div>';
    }
    const mc = boundsOf(LS_KEY, 'maxChanged', [2, 40]);
    const mp = boundsOf(LS_KEY, 'maxPaths', [1, 24]);
    return `<div class="wa-sec" style="font-weight:600">本台设置</div>
      <div class="wa-dim">这两条是<b>内容取舍</b>：变更多少处就截断、数几条通路 ——
        原先由实现替你定死（设置键注册了但没有入口）。保存走 <code>eraRead.setSettings</code>。</div>
      <label class="wa-node"><input type="checkbox" id="wa-era-set-enabled" aria-label="纪元与换档读数开关" ${cfg.enabled ? 'checked' : ''}/><span class="wa-node-label">本台读数开关（关掉后「读一次」会如实报没读）</span></label>
      <div class="wa-set-row"><span>变更最多显示 <b id="wa-era-set-maxchangedv">${esc(cfg.maxChanged)}</b> 处</span><input type="range" min="${mc[0]}" max="${mc[1]}" value="${esc(cfg.maxChanged)}" aria-label="变更最多显示几处" id="wa-era-set-maxchanged" class="wa-range"/></div>
      <div class="wa-set-row"><span>通路最多核 <b id="wa-era-set-maxpathsv">${esc(cfg.maxPaths)}</b> 条</span><input type="range" min="${mp[0]}" max="${mp[1]}" value="${esc(cfg.maxPaths)}" aria-label="通路最多核几条" id="wa-era-set-maxpaths" class="wa-range"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-era-set-save" title="保存本台设置（唯一写口 eraRead.setSettings；失败会如实报）">保存本台设置</button></div>
      <div id="wa-era-set-out" class="wa-out"></div>`;
  }

  function val(id) {
    try {
      const el = document.getElementById(id);
      return (el && typeof el.value === 'string') ? el.value.trim() : '';
    } catch (e) { return ''; }
  }

  function eraLine(r) {
    if (!r.era) return '纪元：<b>读不到</b>（era-shift 没给出 current —— 不是「第 0 纪元」）';
    return '现在是第「<b>' + esc(r.era.label) + '</b>」纪元'
      + (r.era.shifts === null ? '' : '（累计换过 ' + esc(r.era.shifts) + ' 次）');
  }
  function stageLine(r) {
    if (!r.stage) return '换档：<b>读不到</b>（没给周期名，或那个周期没建过）';
    return '换档：<b>' + esc(r.stage.label) + '</b>'
      + (r.stage.nextIn === null ? '' : '（还有 <b>' + esc(r.stage.nextIn) + '</b> 天）')
      + (r.stage.event ? ' · ' + esc(r.stage.event) : '');
  }

  function render() {
    if (!has()) {
      return '<div class="wa-dim" id="wa-era-absent">纪元与换档缺席（engines/era-read.js 未装载）'
        + ' —— 这不是「时间线只有一种时间」，是读数缺口</div>';
    }
    const r = LAST;
    const changed = (r && Array.isArray(r.changed)) ? r.changed : [];
    const rows = changed.map(function (c) {
      const wh = c.what === '通路'
        ? ('通路 ' + esc(c.id) + '：' + esc(c.from) + ' → ' + esc(c.to))
        : (esc(c.what) + (c.region ? '（' + esc(c.region) + '）' : '')
           + '：' + esc(c.from) + ' → ' + esc(c.to));
      return '<div class="wa-item">' + wh + (c.at === null ? '' : '<span class="wa-dim"> @' + esc(c.at) + '</span>')
        + '<div class="wa-dim">来源：' + esc(c.source) + '</div></div>';
    }).join('');
    const absent = ((r && r.absent) || []).map(function (x) {
      return '<div class="wa-dim">· ' + esc(x) + '</div>';
    }).join('');
    const absentCount = ((r && r.absent) || []).length;
    return `<div class="wa-sec">纪元与换档<span class="wa-dim">（现在是第几纪元 · 变了什么 · 下次何时）</span></div>
      <div class="wa-dim">本块只<b>合读</b>四台已在场的引擎（era-shift / era-cycle / phase-transition /
        geophysical-reshaping），零写、零新建状态。四处各有各的口径，本块只把它们摆在一行里 ——
        哪一段读不到就写「读不到」，不拿别处的数凑。</div>
      <div class="wa-row">${r ? eraLine(r) : '纪元：<span class="wa-dim">还没读过 —— 点「读一次」</span>'}</div>
      <div class="wa-row">${r ? stageLine(r) : '换档：<span class="wa-dim">还没读过</span>'}</div>
      <div class="wa-sec" style="font-weight:600">变了什么（${changed.length}）</div>
      <div class="wa-list">${rows || '<div class="wa-empty">没有变更读数（或还没读过）—— 这与「扫过没问题」不是一回事</div>'}</div>
      ${absent ? ('<div class="wa-sec" style="font-weight:600">读数缺口（' + absentCount + '）</div>' + absent) : ''}
      <div class="wa-row">
        <input id="wa-era-cycle" class="wa-input" placeholder="周期名（era-cycle.read 的入参，可空）" maxlength="40"/>
        <input id="wa-era-region" class="wa-input" placeholder="地区 id（phase-transition.history 的入参，可空）" maxlength="60"/>
        <input id="wa-era-paths" class="wa-input" placeholder="通路 id 列表（逗号分隔，可空）" maxlength="200"/>
      </div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-era-read" title="读一次：纪元 + 换档 + 变更 + 缺口（本按钮零世界写）">读一次</button>
        <button class="wa-btn wa-mini" id="wa-era-stat" title="只读：本台读取次数 / 拒读次数 / 各口故障计数">台账</button>
        <button class="wa-btn wa-mini" id="wa-era-reset" title="清零本台统计（不动任何世界数据）">清台账</button>
      </div>
      <div id="wa-era-out" class="wa-out"></div>
      ${settingsHtml()}`;
  }

  function readOnce(set) {
    if (!has()) { set('wa-era-out', '<div class="wa-log wa-log-err">纪元引擎未装载</div>'); return null; }
    const paths = val('wa-era-paths').split(/[,，\s]+/).filter(function (x) { return !!x; });
    const r = WA.eraRead.read({ cycle: val('wa-era-cycle'), region: val('wa-era-region'), paths: paths });
    if (!r || r.ok !== true) {
      LAST = null;
      set('wa-era-out', '<div class="wa-log wa-log-warn">读不到：'
        + esc((r && (r.hint || r.detail || r.reason)) || 'unknown')
        + '（关掉时是「没读」，不是「没有变化」）</div>');
      return r;
    }
    LAST = r;
    const src = (r.sources || []).join(' · ') || '（一个来源都没读到）';
    set('wa-era-out', '<div class="wa-log wa-log-ok">' + esc(r.text) + '</div>'
      + '<div class="wa-dim">来源：' + esc(src) + '</div>'
      + (r.nextAt === null ? '<div class="wa-dim">下次换档的绝对时刻：<b>null</b>'
        + ' —— owner 只给倒计时（天），本台不给它编一个时间戳</div>' : ''));
    return r;
  }

  function bind(env) {
    if (!env || typeof env.on !== 'function') return { ok: false, reason: 'no-env' };
    const set = (typeof env.set === 'function') ? env.set : function () {};
    env.on('#wa-era-read', function () { readOnce(set); });
    env.on('#wa-era-stat', function () {
      if (!has() || typeof WA.eraRead.stat !== 'function') { set('wa-era-out', '<div class="wa-log wa-log-err">纪元引擎未装载</div>'); return; }
      const s = WA.eraRead.stat() || {};
      const faults = Object.keys(s.faults || {}).map(function (k) { return k + '×' + s.faults[k]; }).join('、') || '无';
      set('wa-era-out', '<div class="wa-log wa-log-info">读取 ' + esc(s.reads || 0) + ' 次 / 拒读 '
        + esc(s.refusals || 0) + ' 次 / 最近 ' + esc(s.lastReason || '—') + '</div>'
        + '<div class="wa-dim">各口故障：' + esc(faults) + '（本台账只是计数，真源是四台 owner 自己的读数）</div>');
    });
    env.on('#wa-era-reset', function () {
      if (!has() || typeof WA.eraRead.reset !== 'function') { set('wa-era-out', '<div class="wa-log wa-log-err">纪元引擎未装载</div>'); return; }
      WA.eraRead.reset();
      LAST = null;
      set('wa-era-out', '<div class="wa-log wa-log-ok">本台统计已清零（世界数据一条没动）</div>');
    });
    // ── 本台设置 ───────────────────────────────────────────────────────
    //   滑块拖动只改屏上数字（不回写）——「保存」才是唯一写口，与 wa-wd-save 同规：
    //   拖动一下就把设置写盘会让「我只是想看看范围」变成「我改了设置」。
    const link = function (id, vid) {
      const el = typeof document !== 'undefined' && document.getElementById ? document.getElementById(id) : null;
      if (!el) return;
      el.oninput = function () {
        const v = document.getElementById(vid);
        if (v) v.textContent = el.value;
      };
    };
    link('wa-era-set-maxchanged', 'wa-era-set-maxchangedv');
    link('wa-era-set-maxpaths', 'wa-era-set-maxpathsv');
    env.on('#wa-era-set-save', function () {
      const say = function (html) { set('wa-era-set-out', html); };
      if (!canSet()) {
        say('<div class="wa-log wa-log-err">保存失败：纪元引擎的读写口缺席（getSettings / setSettings 未导出）</div>');
        return;
      }
      const g = function (id) {
        const el = typeof document !== 'undefined' && document.getElementById ? document.getElementById(id) : null;
        return el || null;
      };
      const en = g('wa-era-set-enabled');
      const mc = g('wa-era-set-maxchanged');
      const mp = g('wa-era-set-maxpaths');
      let r = null;
      try {
        r = WA.eraRead.setSettings({
          enabled: en ? !!en.checked : true,
          maxChanged: +((mc && mc.value) || 12) || 12,
          maxPaths: +((mp && mp.value) || 8) || 8
        });
      } catch (e) {
        say('<div class="wa-log wa-log-err">保存失败：setSettings 抛错（'
          + esc(String(e && e.message || e)) + '）—— 改动未生效</div>');
        return;
      }
      if (r && r.ok === false) {
        say('<div class="wa-log wa-log-err">保存失败：' + esc(r.reason || '未落盘') + '（改动未生效）</div>');
        return;
      }
      // 回显按**真实结果**：重新读一次设置，而不是把提交值当成已生效。
      let now = null;
      try { now = WA.eraRead.getSettings(); } catch (e2) { now = null; }
      if (!now) {
        say('<div class="wa-log wa-log-warn">已提交，但回读失败 —— 不敢说已生效</div>');
        return;
      }
      say('<div class="wa-log wa-log-ok">✓ 已保存（变更最多 ' + esc(now.maxChanged) + ' 处 · 通路最多核 '
        + esc(now.maxPaths) + ' 条' + (now.enabled ? '' : ' · 本台读数已关') + '）</div>'
        + '<div class="wa-dim">下一次「读一次」就按新上限截断（世界数据一条没动）。</div>');
    });
    BOUND = true;
    return { ok: true, bound: true };
  }

  WA.panelEraBlock = {
    render: render,
    bind: bind,
    /** 只读快照（给锁与诊断用；不含 DOM）。 */
    snapshot: function () {
      const r = LAST;
      return {
        has: has(), bound: BOUND, readYet: !!r,
        settings: canSet(),
        era: r && r.era ? { key: r.era.key, label: r.era.label } : null,
        stage: r && r.stage ? { name: r.stage.name, key: r.stage.key } : null,
        changed: r ? (r.changed || []).length : 0,
        nextIn: r ? r.nextIn : null,
        nextAt: r ? r.nextAt : null,
        absent: r ? (r.absent || []).length : 0,
        sources: r ? (r.sources || []).slice(0) : []
      };
    },
    ver: VER
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/era-block.js', { kind: 'ui', ver: VER });
  }
})();