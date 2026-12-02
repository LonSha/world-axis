/**
 * WorldAxis ui/pages/player-entry-forms.js (v2.623.0) — 玩家面簿子的逐本写入控件
 *
 * 它治什么（实测出来的缺口）：V35/V36 共 31 本簿子的数据面 / 持久面 / 展示面全部真到位，
 * 但产品面对写口的调用点为 0、引擎也不订阅任何聊天事件 ⇒ 玩家只能看「0 条 / 缺源」，没有入口自己录。
 *
 * 为什么是每本一行：用户要求「做单独的控件，想删哪个都非常简单」。故本文件对具体簿子零知识：
 *   1. 每本簿子在自己引擎文件尾部 slot({ ns, label, ph, add }) 自报一行；
 *   2. 删某本 = 删该引擎文件 + index.js 里它那一行 ⇒ 控件自动消失，本文件不用改一个字；
 *   3. 本文件不写死任何 ns 名单（名单就是现场注册了什么）。
 *
 * 纪律：只走引擎自己的 add()（不校验字段、不代答）；空文本不提交；不碰 store / settings / 时钟。
 * 与只读块的关系：overview-blocks 的 V36 / V35 块保持零控件零写口，写入控件在另一个段里，各自可独立删除。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.623.0';

  const SLOTS = [];
  const BYNS = {};

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /** 一本簿子登记一行控件；任何失败都返回 false，不抛（装载期抛会连累整台引擎）。 */
  function slot(d) {
    try {
      if (!d || typeof d !== 'object') return false;
      const ns = String(d.ns || '');
      if (!ns || typeof d.add !== 'function') return false;
      if (BYNS[ns]) return false;
      const rec = { ns: ns, label: String(d.label || ns), ph: String(d.ph || '要记下的事'), add: d.add };
      SLOTS.push(rec); BYNS[ns] = rec;
      reflow();
      return true;
    } catch (e) { return false; }
  }

  function rowHtml(s) {
    return `<div class='wa-entry-row'>`
      + `<span class='wa-entry-l'>` + esc(s.label) + `</span>`
      + `<input class='wa-entry-i' type='text' data-entry-for='` + esc(s.ns) + `' placeholder='` + esc(s.ph) + `'>`
      + `<button class='wa-btn' data-entry-add='` + esc(s.ns) + `'>记下</button>`
      + `<span class='wa-entry-o wa-dim' data-entry-out='` + esc(s.ns) + `'></span>`
      + `</div>`;
  }

  function listHtml() {
    if (!SLOTS.length) return `<div class='wa-dim'>还没有任何簿子登记控件（引擎未装载时不报错，如实写这一句）</div>`;
    return SLOTS.map(rowHtml).join('');
  }

  /** 整块 HTML：折叠壳 + 每本一行；没登记时也渲染壳（如实写「没有」而不是空白）。 */
  function render() {
    return `<details class='wa-details' data-player-entries style='margin:8px 0;border:1px solid rgba(255,255,255,0.08);border-radius:4px;padding:4px 8px;'>`
      + `<summary style='cursor:pointer;opacity:0.75;font-size:12px;'>📓 玩家面：逐本记一条（` + SLOTS.length + ` 本）</summary>`
      + `<div style='padding-top:6px;' data-player-entry-body>` + listHtml() + `</div>`
      + `<div class='wa-hint'>这本簿子只属于你：内容在世界侧<b>没有副本</b>。每一行是独立写入口，只调该簿子自己的 <b>add()</b>；引擎拒了就原样回显理由（不代答）。<br>只读台（褪色 / 对冲 / 结账 / 台面 / 台面索引）没有写口，所以没有控件 —— 它们算的是别的簿子的账。</div>`
      + `</details>`;
  }

  /** 重渲染（登记发生在首帧之后，所以要自己刷一次）。 */
  function reflow(root) {
    const doc = (root && root.querySelector) ? root : (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.querySelector !== 'function') return false;
    const body = doc.querySelector('[data-player-entry-body]');
    if (!body) return false;
    body.innerHTML = listHtml();
    bind(doc);
    return true;
  }

  /** 绑点击：每个按钮只调它自己那本的 add()，重复绑定幂等。 */
  function bind(root) {
    const doc = (root && root.querySelectorAll) ? root : (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.querySelectorAll !== 'function') return 0;
    let bound = 0;
    doc.querySelectorAll('[data-entry-add]').forEach(function (btn) {
      if (typeof btn.onclick === 'function') return;
      const ns = btn.dataset ? btn.dataset.entryAdd : null;
      if (!ns || !BYNS[ns]) return;
      btn.onclick = function () {
        const s = BYNS[ns];
        const row = (btn.parentNode && btn.parentNode.querySelector) ? btn.parentNode : null;
        const inp = row ? row.querySelector(`[data-entry-for='` + ns + `']`) : null;
        const out = row ? row.querySelector(`[data-entry-out='` + ns + `']`) : null;
        const txt = inp ? String(inp.value == null ? '' : inp.value).trim() : '';
        const say = function (t) { if (out) out.textContent = t; };
        if (!txt) { say('空文本：不提交（引擎会拒 empty-text）'); return; }
        let r = null;
        try { r = s.add({ text: txt }); } catch (e) { say('写入抛错：' + (e && e.message ? e.message : String(e))); return; }
        if (r && r.ok === true) {
          if (inp) inp.value = '';
          say('已记下 ✅（重开一次概览页可见）');
        } else {
          say('拒收：' + ((r && r.reason) || 'unknown') + '（回执原样，不代答）');
        }
      };
      bound += 1;
    });
    return bound;
  }

  // 导出面只留**真有外部消费**的四个口（dead-export-gate 首次实测报「新增死导出 3 项」：
  //   reflow 自用、list / stat 零引用）。修法不是把它们登记成死面，而是收窄接口：
  //     · slot   ← 31 台引擎尾部自登记（每个文件 1 条真调用）
  //     · render ← ui/pages/overview-main.js 真调
  //     · bind   ← ui/panel.js 真调
  //     · VERSION← 版本面
  //   reflow 仍是内部函数（slot() 登记晚于首帧渲染，必须自己刷一次），但不再对外——
  //   对外暴露一个「只有自己会用」的口，正是「过度导出」这个词的字面意思。
  WA.playerEntryForms = {
    slot: slot, render: render, bind: bind,
    VERSION: VERSION
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/player-entry-forms.js', { kind: 'ui', ver: VERSION });
  }
})();
