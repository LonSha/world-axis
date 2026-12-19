'use strict';
/**
 * ui/pages/panel-seg-logs.js — 面板·运行日志页渲染段体（v2.670.0 · A 方案第二阶段）
 *
 * 拆的是什么：ui/panel.js 里 renderLogs 的函数体搬到本文件，**逐字未改**（一个字符没动），
 *   面板侧只留一段转发（`// <<<OPV2670-LOGS ...>>>` 标记包住）。
 *   重组机制见 tests/panel-source.js：把标记块整段换回本文件的段体，于是引用面门禁 /
 *   死子面读数 / 文本锚点在重组面上逐字可见 —— 拆文件不该让任何判据的可见面变窄。
 *
 * 为什么拆：A 方案第二阶段（不引框架的组件化）。拆的是文件边界，不是行为：
 *   渲染结果逐字节相同，控件 id 一个没改，按钮行为仍由面板的 bindBody 统一处理。
 *
 * 依赖注入（为什么不是复制）：段体引用的 esc / __logErrOnly 是面板闭包里的东西。
 *   按本仓既有纪律（overview-blocks / tools-page 同款）：只把引用注入过去，**不复制实现**，
 *   否则两处实现会漂。段文件顶部的同名 `let` 是代理位，bind 时换成本体。
 *   __logErrOnly 是面板 own 的 let（会随设置切换变），故**每次渲染前重新注入**，
 *   不能在装载期取一次就存着。
 */
(function () {
  'use strict';
  const VERSION = '2.670.0';
  // 与 ui/pages/*.js 同款：本文件自带局部 WA（ui-gate-sync.fresh 的 vm 里没有全局 WA）。
  const WA = window.WorldAxis = window.WorldAxis || {};
  let __d = {};
  /** 面板侧每次渲染前注入依赖（动态值每次刷新）。 */
  function bind(d) { __d = d || {}; }
  // ── 代理位：与段体里的自由符号逐名对应。bind 之前是 null/false（调用即抛，不静默）。 ──
  let esc = null;
  let __logErrOnly = false;
  function __apply() {
    esc = __d.esc;
    __logErrOnly = __d.__logErrOnly === true;
  }
  // ══ 段体开始（原 ui/panel.js 3746–3757 行，逐字搬迁，一个字符未改）══
  function renderLogs() {
    const errCount = (WA.errorLog || []).length;
    const src = __logErrOnly && WA.errorLog ? WA.errorLog : WA.eventLog;
    const label = __logErrOnly ? `错误日志（最近${errCount}条，子环保留≤50）` : `运行日志（最近${WA.eventLog.length}条）`;
    return `<div data-omniscient><div class="wa-sec">${label}</div>
      <div class="wa-dim">本页为全知诊断面（世界时间线 / 内存审计 / 错误报告）—— 玩家视角下整页摘除，不入 DOM、亦不进剪贴板。</div>
      <button class="wa-btn wa-mini" id="wa-log-err">${__logErrOnly ? '显示全部' : `仅看错误${errCount ? '(' + errCount + ')' : ''}`}</button>
      <button class="wa-btn wa-mini" id="wa-log-copy" title="复制当前日志到剪贴板">复制</button>
      <button class="wa-btn wa-mini" id="wa-err-report">复制错误报告</button>
      <div class="wa-logbox">${src.slice(-80).reverse().map(l => `<div class="wa-log wa-log-${l.level}"><span class="wa-dim">${new Date(l.t).toLocaleTimeString()}</span> ${esc(l.msg)}</div>`).join('')}</div>
    </div>`;
  }
  // ══ 段体结束 ══
  function __wrapped() { __apply(); return renderLogs(); }
  WA.panelSegLogs = { VERSION: VERSION, bind: bind, renderLogs: __wrapped };
  if (typeof WA.registerModule === 'function') WA.registerModule('ui/pages/panel-seg-logs', VERSION);
})();
