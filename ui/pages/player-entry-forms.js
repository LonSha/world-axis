/**
 * WorldAxis ui/pages/player-entry-forms.js (v2.624.0) — 玩家面簿子的逐本写入控件
 *
 * 它治什么（实测出来的缺口）：V35/V36 共 31 本簿子的数据面 / 持久面 / 展示面全部真到位，
 * 但产品面对写口的调用点为 0、引擎也不订阅任何聊天事件 ⇒ 玩家只能看「0 条 / 缺源」，没有入口自己录。
 *
 * 为什么是每本一行：用户要求「做单独的控件，想删哪个都非常简单」。故本文件对具体簿子零知识：
 *   1. 每本簿子在自己引擎文件尾部 slot({ ns, label, ph, add }) 自报一行；
 *   2. 删本 = 删该引擎文件 + index.js 里它那一行 ⇒ 控件自动消失，本文件不用改一个字；
 *   3. 本文件不写死任何 ns 名单（名单就是现场注册了什么）。
 *
 * 纪律：只走引擎自己的 add()（不校验字段、不代答）；空文本不提交；不碰 store / settings / 时钟。
 * 与只读块的关系：overview-blocks 的 V36 / V35 块保持零控件零写口，写入控件在另一个段里，各自可独立删除。
 *
 * ── v2.623.0 补录二（两件事，都是实测出来的缺口）────────────────────────
 *   ① **写完当场可见**：此前回执只写「重开一次概览页可见」—— 把「刷新」这件本该机器做的事推给玩家。
 *      现在写成功后调 `WA.ui.goPage('overview')`（**切页的单一入口**，同页调用也会重绘正文），
 *      于是上面「玩家面」块的**读数**当场重建（V35/V36 两块只列条数与一句人话、不逐条列正文，
 *      所以这里只说「读数刷新」，不说「内容上屏」—— 夸张的说法被本文件的验收咬过一次）。
 *      顺带恢复本块的展开态与输入焦点。
 *      回执据实两分：重绘成功写「已就地重绘：本页读数当场刷新」，重绘不可用（无头 / 面板没挂）才写「重开一次可见」。
 *      **不自己写 renderBody**：那会把切页三件事（syncTabs / renderBody / persist）在第二处再抄一份。
 *   ② **多格行**：有的簿子的 add 不只吃 text（有的一本要 who + about + text 三格 —— 例如「谁知道
 *      主角的哪一面」那种账），
 *      由**该簿子自己**用 `fields: [{ key, ph }, …]` 声明要几格；控件照声明渲染、照 key 收值、原样交给 add()。
 *      控件仍然对具体簿子零知识：它只知道「这个 ns 声明了哪几个 key」，不知道 key 的语义。
 *      单格行沿用 `text`（与 31 台既有簿子的 add({text}) 完全同形，一个字都没动）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.624.0';

  const SLOTS = [];
  const BYNS = {};

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /** 字段声明归一：非法 / 空 / 重名一律丢弃；一个都没活下来 ⇒ 退回单格 text（既有 31 台的形状）。 */
  function fieldsOf(d) {
    const list = Array.isArray(d && d.fields) ? d.fields : null;
    if (list && list.length) {
      const out = [];
      list.forEach(function (f) {
        const key = String((f && f.key) || '');
        if (!key) return;
        if (out.some(function (x) { return x.key === key; })) return;
        out.push({ key: key, ph: String((f && f.ph) || '') });
      });
      if (out.length) return out;
    }
    return [{ key: 'text', ph: String((d && d.ph) || '要记下的事') }];
  }

  /** 一本簿子登记一行控件；任何失败都返回 false，不抛（装载期抛会连累整台引擎）。 */
  function slot(d) {
    try {
      if (!d || typeof d !== 'object') return false;
      const ns = String(d.ns || '');
      if (!ns || typeof d.add !== 'function') return false;
      if (BYNS[ns]) return false;
      const rec = { ns: ns, label: String(d.label || ns), ph: String(d.ph || '要记下的事'),
        fields: fieldsOf(d), add: d.add };
      SLOTS.push(rec); BYNS[ns] = rec;
      reflow();
      return true;
    } catch (e) { return false; }
  }

  function fieldHtml(s, f) {
    return `<input class='wa-entry-i' type='text' data-entry-ns='` + esc(s.ns) + `'`
      + ` data-entry-field='` + esc(f.key) + `' placeholder='` + esc(f.ph) + `'>`;
  }

  function rowHtml(s) {
    return `<div class='wa-entry-row' data-entry-row='` + esc(s.ns) + `'>`
      + `<span class='wa-entry-l'>` + esc(s.label) + `</span>`
      + s.fields.map(function (f) { return fieldHtml(s, f); }).join('')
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
      + `<div class='wa-hint'>这本簿子只属于你：内容在世界侧<b>没有副本</b>。每一行是独立写入口，只调该簿子自己的 <b>add()</b>；引擎拒了就原样回显理由（不代答）。<br>只读台（褪色 / 对冲 / 结账 / 台面 / 台面索引）没有写入操作，所以没有控件 —— 它们算的是别的簿子的账。</div>`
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

  /** 全局 document 上做一次查询；宿主 / 无头环境里 document 可能只是个桩，任何异常都当「查不到」。 */
  function docQuery(sel) {
    try {
      if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null;
      return document.querySelector(sel);
    } catch (e) { return null; }
  }

  /** 写成功后**就地重绘整页**：走 WA.ui.goPage（切页单一入口），不自己抄 renderBody 那三件事。
   *  返回 { ok, out, inp } —— out / inp 是**重绘后**的新节点（旧节点已经不在树上了）。
   *  ok 只表示「重绘真的发生了」（goPage 回 ok）；节点查不到不算重绘失败（桩 document / 无头环境）。 */
  function refreshInPlace(ns) {
    if (!WA.ui || typeof WA.ui.goPage !== 'function') return { ok: false, out: null, inp: null };
    // 只在「本来是概览页」时重绘：这个块本来就只长在概览页上，越界切页会把玩家带走。
    if (typeof WA.ui.currentPage === 'function' && WA.ui.currentPage() !== 'overview') {
      return { ok: false, out: null, inp: null };
    }
    const d0 = docQuery('[data-player-entries]');
    const open0 = !!(d0 && d0.open === true);
    let r = null;
    try { r = WA.ui.goPage('overview'); } catch (e) { return { ok: false, out: null, inp: null }; }
    if (!r || r.ok !== true) return { ok: false, out: null, inp: null };
    const d1 = docQuery('[data-player-entries]');
    if (d1) { try { d1.open = open0; } catch (e) { /* 展开态恢复失败不影响内容已重绘 */ } }
    const out = docQuery(`[data-entry-out='` + ns + `']`);
    const inp = docQuery(`[data-entry-ns='` + ns + `'][data-entry-field]`);
    if (inp && typeof inp.focus === 'function') { try { inp.focus(); } catch (e) {} }
    return { ok: true, out: out, inp: inp };
  }

  /** 点一下「记下」：收本行的值 → 原样交给该簿子自己的 add() → 按回执据实说话。 */
  function commit(btn) {
    const ns = (btn && btn.dataset) ? btn.dataset.entryAdd : '';
    const s = ns ? BYNS[ns] : null;
    if (!s) return;
    const row = (btn.parentNode && btn.parentNode.querySelectorAll) ? btn.parentNode : null;
    const out = row ? row.querySelector(`[data-entry-out='` + ns + `']`) : null;
    const say = function (t) { if (out) out.textContent = t; };
    const inputs = row ? row.querySelectorAll('[data-entry-field]') : [];
    const vals = {};
    let filled = 0;
    inputs.forEach(function (inp) {
      const k = inp.dataset ? inp.dataset.entryField : '';
      const v = String(inp.value == null ? '' : inp.value).trim();
      if (k) vals[k] = v;
      if (v) filled += 1;
    });
    if (!filled) {
      // 单格：沿用既有的同一句话（31 台既有行的验收逐字咬过它）；多格：说清是「全空」而不是「空文本」。
      say(s.fields.length > 1 ? '全空：不提交（引擎会拒 missing-*）' : '空文本：不提交（引擎会拒 empty-text）');
      return;
    }
    let r = null;
    try { r = s.add(vals); } catch (e) { say('写入抛错：' + (e && e.message ? e.message : String(e))); return; }
    if (r && r.ok === true) {
      const dupNote = (r.dup === true) ? '（这条本来就在，没重复写）' : '';
      const fresh = refreshInPlace(ns);
      const target = (fresh.ok && fresh.out) ? fresh.out : out;
      // 措辞按**实测**写：重绘之后变的是「本页读数」（V35/V36 块只列条数与一句人话，不逐条列正文）。
      //   不写「上面能看到这一条」—— 那是把「读数刷新」说成「内容上屏」，实测不成立。
      if (target) {
        target.textContent = fresh.ok
          ? '已记下 ✅ 已就地重绘：本页读数当场刷新' + dupNote
          : '已记下 ✅（此刻重绘不可用：重开一次概览页可见）' + dupNote;
      }
    } else {
      // 引擎回执原样：先 reason（拒收码），没有再退到 hint（人话）。不代答、不美化。
      say('拒收：' + ((r && (r.reason || r.hint)) || 'unknown') + '（回执原样，不代答）');
    }
  }

  /** 绑点击：每个按钮只调它自己那本，重复绑定幂等。 */
  function bind(root) {
    const doc = (root && root.querySelectorAll) ? root : (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.querySelectorAll !== 'function') return 0;
    let bound = 0;
    doc.querySelectorAll('[data-entry-add]').forEach(function (btn) {
      if (typeof btn.onclick === 'function') return;
      const ns = btn.dataset ? btn.dataset.entryAdd : null;
      if (!ns || !BYNS[ns]) return;
      btn.onclick = function () { commit(btn); };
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
  //   reflow / refreshInPlace / commit 都是内部函数（对外没有第二个调用方），不再对外——
  //   对外暴露一个「只有自己会用」的口，正是「过度导出」这个词的字面意思。
  WA.playerEntryForms = {
    slot: slot, render: render, bind: bind,
    VERSION: VERSION
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/player-entry-forms.js', { kind: 'ui', ver: VERSION });
  }
})();
