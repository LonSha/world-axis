/**
 * WorldAxis ui/pages/people-page.js — 玩家面「人物」（v2.518.0 · UI-P1）
 *
 * 玩家先看到「这个人是谁、你们现在是什么感觉」，而不是 affinity/trust/bond
 * 三个内部数值。数值仍由旧人物页保留，开发者模式继续走 panel.js 的完整工作台。
 * 本模块渲染既有语义出口；介入委托 storyWindow，不直接写世界或新增导航页。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  function esc(s) {
    if (WA && WA.sanitize && typeof WA.sanitize.html === 'function') return WA.sanitize.html(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '"', "'": '&#39;' }[c];
    });
  }
  function safe(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }
  function store() { return safe(function () { return WA.store.get(); }, null); }
  function reading(value) {
    return typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  }
  function bandOf(value) {
    const n = reading(value);
    if (!isFinite(n)) return '';
    const bands = safe(function () {
      return WA.registry && typeof WA.registry.relationBands === 'function'
        ? WA.registry.relationBands() : [];
    }, []);
    for (let i = 0; i < bands.length; i++) {
      if (n >= Number(bands[i].min) && n <= Number(bands[i].max)) return bands[i].band || '';
    }
    return '';
  }
  function affinityText(value) {
    const band = bandOf(value);
    if (!band) return '';
    return ({
      '陌生人': '你们还在互相打量',
      '相识': '你们已经认得彼此',
      '普通朋友': '相处起来已经自然',
      '信任者': '他愿意把一部分真心交给你',
      '好友': '你们之间有了稳定的默契',
      '至交': '你们站在彼此这一边',
      '挚爱': '你们之间的牵挂很深',
      '灵魂羁绊': '你们的命运已经紧紧相连'
    })[band] || band;
  }
  function trustText(value) {
    const n = reading(value);
    if (!isFinite(n)) return '';
    if (n <= 20) return '仍在观察你';
    if (n <= 40) return '对你有所保留';
    if (n <= 60) return '愿意听你说完';
    if (n <= 80) return '大多时候相信你';
    return '把你当作可以托付的人';
  }
  function bondText(value) {
    const n = reading(value);
    if (!isFinite(n)) return '';
    if (n <= 20) return '你们的联系还很浅';
    if (n <= 45) return '你们之间已有一些牵连';
    if (n <= 70) return '你们的故事正在交织';
    return '你们很难再把彼此当作无关的人';
  }
  function relationLine(person) {
    const lines = [];
    const affinity = affinityText(person.affinity);
    const trust = trustText(person.trust);
    const bond = bondText(person.bond);
    if (affinity) lines.push(affinity);
    if (trust) lines.push(trust);
    if (bond) lines.push(bond);
    return lines.join('。') + (lines.length ? '。' : '');
  }
  // v2.518.0（EX-9）：人物页直接介入正文。
  //   三个入口都委托既有 owner（world 消息 / world 行程 / act 等待），
  //   窗口侧只负责「把玩家意图带进上下文」与「如实回报阶段」。
  //   不要求用户编辑 JSON，也不引入后台模拟器式输入框。
  function windowId() {
    return safe(function () {
      const cur = WA.storyWindow && typeof WA.storyWindow.current === 'function'
        ? WA.storyWindow.current() : null;
      return cur && cur.id ? cur.id : '';
    }, '');
  }
  /** 记一次「按下但没成立」的介入（与窗口侧同一本账，供审计「按了没反应」）。 */
  function noteAttempt(wid, info) {
    safe(function () { WA.storyWindow.respond(wid, info || {}); });
  }
  /** 统一的失败返回：留账 + 明确可重试（按钮不置灰，玩家可以再来一次）。 */
  function fail(wid, reason, choice) {
    noteAttempt(wid, { choice: choice, reason: reason, owner: 'peoplePage' });
    return { ok: false, reason: reason, retryable: true };
  }
  function act(name, person, clueId) {
    const wid = windowId();
    if (!wid) return { ok: false, reason: 'no-window' };
    const host = WA.mainWin || window;
    const player = safe(function () {
      const c = host.SillyTavern && host.SillyTavern.getContext();
      return c && c.name1 ? String(c.name1).trim() : '';
    }, '');
    if (!player) return fail(wid, 'player-unknown', name);
    const st = store() || {}, ps = st.people || {};
    const target = Object.keys(ps).map(function (k) { return ps[k]; })
      .filter(function (p) { return p && p.name === person; })[0];
    const ctx = { person: player, player: player, viewer: player,
      to: name === 'ask' ? person : ((target && (target.location || (target.life && target.life.place))) || ''),
      message: '关于' + person + '最近动向的询问' };
    if (clueId) {
      const visible = safe(function () { return WA.storyWindow.visibleTraces({ viewer: player, player: player }); }, []);
      // 页面渲染后线索可能已经变得不可见（窗口刷新、知情面变化、线索被旁人收走）。
      //   此处**以窗口的可见痕迹为准**重校一次，不允许「看得见的按钮提交看不见的线索」。
      if (!Array.isArray(visible) || !visible.some(function (t) { return t.kind === 'clue' && t.id === clueId; }))
        return fail(wid, 'clue-not-visible', name);
      const clue = safe(function () { return WA.investigation.view(clueId); }, null);
      if (!clue || clue.ok !== true) return fail(wid, 'clue-unavailable', name);
      ctx.clueId = clueId; ctx.target = clue.location || ''; ctx.note = '线索：' + clue.title;
      if (name === 'verify') {
        if (!clue.witness) return fail(wid, 'witness-unknown', name);
        ctx.from = player; ctx.to = clue.witness; ctx.message = '请核实：' + clue.title;
      }
    }
    const out = safe(function () { return WA.storyWindow.choose(wid, name, ctx); },
      { ok: false, reason: 'owner-threw' });
    // 窗口侧只在 owner 拒收时记一次（并标 retryable）。抛错这条路径窗口没记到，这里补上，
    //   否则「页面点了、什么也没发生」在两边都没有账。
    if (out && out.ok === false && out.retryable !== true) noteAttempt(wid, { choice: name, reason: out.reason || 'unknown', owner: 'peoplePage' });
    return out;
  }
  function contactPlaces() {
    return ((store()?.world || {}).places || []).map(function (p) { return p && p.name; }).filter(Boolean);
  }
  function contactForm(key, name) {
    const chat = safe(function () { return WA.store.chatId(); }, '');
    if (!chat || chat === 'wa_default' || name === '你') return '';
    const places = contactPlaces();
    const rows = safe(function () { return WA.appointment.view({ who: name }).appointments || []; }, []);
    const pending = rows.filter(function (r) { return r && r.withWhom === '你' && r.result === '未到'; });
    return '<details data-contact="' + esc(key) + '" data-chat="' + esc(chat) + '"><summary>联系' + esc(name) + '</summary>'
      + pending.map(function (r) { return '<p>' + esc(r.place) + '，第 ' + esc(r.from) + ' 至 ' + esc(r.to) + ' 轮</p>'; }).join('')
      + (places.length ? '<label>地点 <select>' + places.map(function (p) { return '<option>' + esc(p) + '</option>'; }).join('') + '</select></label><button type="button" class="wa-btn" data-contact-action="meet">记下当面说好的约</button>' : '')
      + '<label>口信 <input maxlength="140"></label><button type="button" class="wa-btn" data-contact-action="letter">托人带话</button><p role="status"></p>'
      // v2.626.0（R307 P1-4）：问一句 —— 本地查账，不叫模型；输入框放在口信后面，不抢它那支的 querySelector('input')。
      + '<label>问一句 <input data-ask-input maxlength="40" placeholder="他 / 她 / 某件事"></label>'
      + '<button type="button" class="wa-btn wa-mini" data-contact-action="ask-ledger" title="只回答账上已经记着的">查账</button>'
      + '<p data-ask-out role="note"></p></details>';
  }
  function bindContacts(root) {
    Array.from(root.querySelectorAll('[data-contact]')).forEach(function (box) {
      const key = box.dataset.contact, chat = box.dataset.chat;
      Array.from(box.querySelectorAll('[data-contact-action]')).forEach(function (b) {
        if (b.dataset.bound) return;
        b.dataset.bound = '1';
        b.addEventListener('click', function () {
          const status = box.querySelector('[role="status"]');
          if (b.disabled || chat !== WA.store.chatId() || chat === 'wa_default') return;
          const p = (store().people || {})[key];
          if (!p || !p.name || ['__proto__','constructor','prototype'].includes(p.name)) return;
          const who = p.name;
          try {
            // v2.626.0（R307 P1-4）：查账不写任何东西，所以不走状态栏、也不阻断后面那两支。
            if (b.dataset.contactAction === 'ask-ledger') {
              const qbox = box.querySelector('[data-ask-input]');
              const aout = box.querySelector('[data-ask-out]');
              const ans = askLedger(who, qbox ? qbox.value : '');
              if (aout) aout.textContent = ans;
              return;
            }
            if (b.dataset.contactAction === 'letter') {
              const input = box.querySelector('input'), text = input.value.trim();
              if (!text) { status.textContent = '口信还是空的。'; return; }
              const ack = WA.letterPost.send({ from: '你', to: who, content: text });
              const found = (store().chronicle || []).some(function (x) { return x && x.kind === 'letter' && x.id === ack.id && x.content === text && x.to === who; });
              status.textContent = ack.ok && found ? '口信在路上，尚未送到。可在手札「远方」查看。' : '尚未确认寄出。';
              if (found) input.value = '';
            } else {
              const place = box.querySelector('select').value;
              if (!contactPlaces().includes(place) || !WA.appointment.together('你', who)) { status.textContent = '尚未当面碰见，不能替对方答应。'; return; }
              const req = 'contact:' + WA.evolution.roundOf() + ':' + place;
              const ack = WA.appointment.make({ who: who, withWhom: '你', place: place, requestKey: req });
              status.textContent = ack.ok && !ack.deferred ? '约在' + place + '，第 ' + ack.window.join(' 至 ') + ' 轮。' : '约定尚未确认。';
              if (ack.ok && !ack.deferred) {
                b.disabled = true;
                const origin = WA.world.where(who).place;
                if (!ack.repeated && origin !== place && WA.travelDesk?.getSettings().enabled) {
                  const plan = WA.travelDesk.plan({ from: origin, to: place });
                  if (plan.ok) WA.travelDesk.commit('depart', { person: who, from: origin, to: place, stamp: plan.stamp });
                  status.textContent += WA.world.where(who).inTransit ? '对方已经动身。' : '尚未确认动身。';
                }
              }
            }
          } catch (e) { status.textContent = '暂时无法确认。'; }
        });
      });
    });
  }
  // V33 EX3：所在地 —— 与地图页「人在哪」、此刻页「今日行程」同一读口同一措辞（whereabouts.of）。
  function whereLine(name) {
    const w = safe(function () { return WA.whereabouts.of(name); }, null);
    if (!w || !w.ok) return '';
    return '<p class="wa-people-where" data-wa-where="' + esc(name) + '">' + esc(w.text)
      + (w.eta ? '，约 ' + esc(w.eta) + ' 到' : '') + (w.next ? ' · ' + esc(w.next) : '') + '</p>';
  }
  // V33 EX2：信任修复 —— 停火或收下赔偿之后，信任要靠守约挣回来。读 trustRepair.view()（快照），
  //   每条账给状态（在修复中 / 已恢复 / 又破了）和最近两条依据。关闭或无账时不渲染。
  function trustBlock(name) {
    if (!WA.trustRepair || typeof WA.trustRepair.view !== 'function') return '';
    if (!safe(function () { return WA.trustRepair.getSettings().enabled; }, false)) return '';
    const rows = safe(function () { return WA.trustRepair.view(name).rows || []; }, []);
    if (!rows.length) return '';
    return '<div class="wa-people-trust">' + rows.slice(0, 3).map(function (r) {
      const other = r.who === name ? r.target : r.who;
      const tail = (r.evidence || []).map(function (e) { return '<li>第 ' + esc(e.round) + ' 轮：' + esc(e.text) + '</li>'; }).join('');
      return '<p class="wa-people-trust-row is-' + esc(r.status) + '"><b>与' + esc(other) + '的信任：' + esc(r.statusText) + '</b>'
        + (r.status === 'repairing' ? '（守约 ' + Number(r.kept || 0) + '/' + Number(r.required || 0) + '）' : '') + '</p>'
        + (tail ? '<details><summary>查看信任依据</summary><ol class="wa-people-trust-why">' + tail + '</ol></details>' : '');
    }).join('') + '</div>';
  }
  /**
   * v2.626.0（R307 P0-2）：「他记着你什么」—— 记恨账第一次到玩家面。
   *   现场：`humanRealism.listGrudges` / `playerGrudge.list` / `appointment.view` 全都有账，
   *   但玩家只能等模型在正文里说一句「他记恨你」—— 账与人脸之间没有任何一条线。
   *   这一段就是那条线：只读，不替谁开脱、不写和解。账上没有的，这里也不会替世界编。
   */
  function grudgeBlock(name) {
    const lines = [];
    const mine = safe(function () { return WA.humanRealism.listGrudges(name); }, []);
    (Array.isArray(mine) ? mine : []).slice(0, 4).forEach(function (g) {
      if (!g) return;
      const other = g.who === name ? g.target : g.who;
      if (!other) return;
      const dir = g.who === name ? ('他记着 ' + other) : ('你记着 ' + other);
      lines.push(dir + '：' + (g.kind || '芥蒂') + (g.reason ? '（' + g.reason + '）' : ''));
    });
    const ap = safe(function () { return WA.appointment.view({ who: name }); }, null);
    if (ap && ap.ok === true) {
      (ap.appointments || []).forEach(function (r) {
        if (!r || String(r.withWhom || '') !== '你') return;
        if (r.result === '未到') lines.push('还欠他一场约：' + (r.place || '') + '（第 ' + r.from + '–' + r.to + ' 轮）');
        if (r.result === '失约') lines.push('有一场约没兑现：' + (r.place || '') + '（第 ' + r.from + ' 轮）');
      });
    }
    if (!lines.length) return '';
    return '<div class="wa-people-grudge">' + '<h4>账上记着的</h4>'
      + '<ul>' + lines.slice(0, 4).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'
      + '<p class="wa-now-note">这些是账上已经记着的；账上没有的，这里不会替世界编。</p></div>';
  }
  /**
   * v2.626.0（R307 P1-4）：问一句 —— **只回答账里已经记着的**。
   *   本仓没有任何「玩家向世界提问」的入口：想知道「他为什么这样对我」，只能等模型开口。
   *   而记恨账 / 约定账 / 玩家自己记的账都已有公开读口 —— 答案早就在，只是没人把它端出来。
   *   这里刻意**不调模型**：叫模型来回答「你知道吗」 = 让它替世界现编一份知识，
   *   正是 epistemic 那一族模块一路在挡的全知作弊。
   */
  function askLedger(who, query) {
    const q = String(query || '').trim();
    const hit = function (text) { return !q || String(text || '').indexOf(q) >= 0; };
    const out = [];
    const mine = safe(function () { return WA.humanRealism.listGrudges(who); }, []);
    (Array.isArray(mine) ? mine : []).forEach(function (g) {
      if (!g || !hit(g.reason)) return;
      const other = g.who === who ? g.target : g.who;
      if (!other) return;
      out.push((g.who === who ? '他记着你：' : '你记着他：') + (g.reason || g.kind || '芥蒂'));
    });
    const own = safe(function () { return WA.playerGrudge.list({ who: who }); }, null);
    if (own && own.ok === true) {
      (own.rows || []).forEach(function (r) {
        const t = r && (r.text || r.note || r.reason);
        if (!t || !hit(t)) return;
        out.push('你记下过：' + t);
      });
    }
    const ap = safe(function () { return WA.appointment.view({ who: who }); }, null);
    if (ap && ap.ok === true) {
      (ap.appointments || []).forEach(function (r) {
        if (!r || !hit(r.place)) return;
        if (r.result === '未到') out.push('还欠他一场约：' + (r.place || '') + '（第 ' + r.from + '–' + r.to + ' 轮）');
        if (r.result === '失约') out.push('有一场约没兑现：' + (r.place || '') + '（第 ' + r.from + ' 轮）');
      });
    }
    if (!out.length) return q ? ('账上没有关于「' + q + '」的记载。') : '账上还没有关于这个人的记载。';
    return out.slice(0, 3).join('；') + '。';
  }
  // V33 EX5：他知道什么 —— 与该人单人镜头下的注入正文同一份行文：
  //   场外消息读 antiOmniscience.perceivedLines，经手的信读 letterPost.buildBlock(name)。
  //   另列寄给他、还没到手的信（letterPost.pendingFor）；丢了 / 被截的信他本人不知道，
  //   标 data-omniscient，玩家视角下由 perspective.applyView 摘掉。
  function knowsBlock(name) {
    const lines = safe(function () { return WA.antiOmniscience.perceivedLines(name); }, []) || [];
    const letters = safe(function () { return WA.letterPost.buildBlock(name); }, '') || '';
    const mail = letters ? letters.split('\n').slice(1).map(function (l) { return l.replace(/^- /, ''); }).filter(Boolean) : [];
    const pend = safe(function () { return WA.letterPost.pendingFor(name); }, null);
    const pending = pend && pend.ok && Array.isArray(pend.rows) ? pend.rows : [];
    if (!lines.length && !mail.length && !pending.length) return '';
    const groups = new Map();
    const add = (key, html) => { if (!groups.has(key)) groups.set(key, []); groups.get(key).push(html); };
    lines.forEach(l => add(l.basis === 'inbox' ? '收信' : l.basis === 'witness' ? '目击' : l.basis === 'fact' ? '事实' : '判断', '<li data-basis="' + esc(l.basis) + '"><b>' + esc(l.label) + '</b>：' + esc(l.text) + '</li>'));
    mail.forEach(t => add('收信', '<li data-basis="letter">' + esc(t) + '</li>'));
    const known = Array.from(groups, ([label, entries]) => '<details><summary>' + label + '（' + entries.length + '）</summary><ul>' + entries.join('') + '</ul></details>').join('');
    const wait = pending.map(function (p) {
      return '<li class="is-' + esc(p.state) + '"' + (p.state === 'in-transit' ? '' : ' data-omniscient="letter"') + '>' + esc(p.text) + '</li>';
    }).join('');
    return '<details class="wa-people-knows" data-wa-knows="' + esc(name) + '"><summary>他知道什么</summary>'
      + (known ? '<div class="wa-people-knows-list">' + known + '</div>' : '<p class="is-quiet">还没有经他手的场外消息。</p>')
      + (wait ? '<p class="wa-people-knows-sub">还没到他手里的信</p><ul class="wa-people-knows-pending">' + wait + '</ul>' : '')
      + '</details>';
  }
  // v2.648.0（V37 · OPV37-05）：身体 —— 部位级、状态机当前档位、残留标记常驻。
  //   只念 injuryState.read 给的东西（partLabel / stateLabel / left / cap / scar）：
  //   页面不重算回合数、也不自备部位词表 —— 两套表就是两套账，早晚会分叉。
  //   三种情况必须分开说：引擎缺席（不渲染）/ 记录关着（如实说关着）/ 真没伤（说没伤）。
  function bodyBlock(name) {
    const r = safe(function () {
      return WA.injuryState && typeof WA.injuryState.read === 'function'
        ? WA.injuryState.read({ who: name }) : null;
    }, null);
    if (!r || r.ok !== true || !Array.isArray(r.rows)) return '';
    if (r.reason === 'disabled') {
      return '<p class="wa-people-body is-quiet">身体：伤情记录关着（不是「没有伤」）</p>';
    }
    if (!r.rows.length) return '<p class="wa-people-body is-quiet">身体：没有伤</p>';
    const parts = r.rows.map(function (row) {
      let line = '<b>' + esc(row.partLabel || row.part) + '</b> ' + esc(row.stateLabel || row.state);
      if (row.left != null && row.cap) line += '（剩 ' + row.left + '/' + row.cap + ' 回合）';
      if (row.scar) line += ' · 留疤';
      return line;
    });
    return '<p class="wa-people-body">身体：' + parts.join(' · ') + '</p>';
  }
  function personCard(person, key, index, recKey, nearby) {
    const p = person || {};
    const name = p.name || key || ('人物 ' + (index + 1));
    const rec = recKey || '';
    const recAttr = rec ? ' data-rec="' + esc(rec) + '"' : '';
    const tags = Array.isArray(p.tags) ? p.tags.filter(Boolean).slice(0, 5) : [];
    const tagHtml = tags.length
      ? '<div class="wa-people-tags">' + tags.map(function (tag) {
        return '<span class="wa-people-tag">' + esc(tag) + '</span>';
      }).join('') + '</div>' : '';
    const line = relationLine(p);
    const actHtml = '<div class="wa-people-acts">'
      + '<button class="wa-btn wa-mini" data-wa-sw-act="ask" data-wa-sw-person="' + esc(name) + '">询问</button>'
      + '<button class="wa-btn wa-mini" data-wa-sw-act="follow" data-wa-sw-person="' + esc(name) + '">跟随</button>'
      + '<button class="wa-btn wa-mini" data-wa-sw-act="wait" data-wa-sw-person="' + esc(name) + '">等待</button>'
      + '</div>';
    const contact = contactForm(key, name);
    return '<article class="wa-people-card"' + recAttr + '>'
      + '<div class="wa-people-card-head"><h3>' + esc(name) + '</h3>'
      + (tags.length ? '<span class="wa-people-tag-count">' + tags.length + ' 个印象</span>' : '') + '</div>'
      + (line ? '<p class="wa-people-relation">' + esc(line) + '</p>' : '<p class="wa-people-relation is-quiet">还没有足够的相处记录。</p>')
      + whereLine(name)
      + (nearby && nearby.some(n => n !== name) ? '<p data-omniscient="location">同地：' + nearby.filter(n => n !== name).map(esc).join('、') + '</p>' : '')
      + trustBlock(name)
      // v2.626.0（R307 P0-2）：记恨账 / 未兑现的约 —— 与上面信任账同一个人，同一张脸底下。
      + grudgeBlock(name)
      + knowsBlock(name)
      // v2.648.0（V37 · OPV37-05）：身体 —— 部位级伤情、状态机档位、疤（治好也留着）。
      + bodyBlock(name)
      // v2.654.0（V40 OPV40-07）：他牵涉哪几条线（只在真有账记了才出这一行）。
      + traceLineOf(name)
      + tagHtml
      + actHtml + contact
      + '</article>';
  }
  // ── v2.654.0（V40 · OPV40-07）：人物页「他牵涉哪几条线」 ────────────────
  //   反查归 `engines/thread-trace.js`，本页只做两件事：
  //     ① 先说清「账上到底有没有记这一栏」（一次说清，不逐卡重复）；
  //     ② 有记才逐卡列出。
  //   **绝不按名字去标题里找** —— 那是猜（与 v2.647.0 关系网焦点同口径：不按名字子串匹配）。
  //   为什么先问一次 catalog：四本账现在都没记「牵涉谁」，若二十张卡各写一遍「没记」，
  //   同一句缺口语被重复二十遍，玩家反而漏读那一句。
  let __traceCat = null;
  function traceCat() {
    if (__traceCat !== null) return __traceCat;
    if (!WA.threadTrace || typeof WA.threadTrace.catalog !== 'function') { __traceCat = false; return __traceCat; }
    __traceCat = safe(function () { return WA.threadTrace.catalog(); }, null) || false;
    return __traceCat;
  }
  function traceLineOf(who) {
    const cat = traceCat();
    if (!cat || cat.ok !== true) return '';
    if (!Array.isArray(cat.personOwners) || !cat.personOwners.length) return '';
    if (typeof WA.threadTrace.byPerson !== 'function') return '';
    const r = safe(function () { return WA.threadTrace.byPerson(who); }, null);
    if (!r || r.ok !== true || !Array.isArray(r.matched) || !r.matched.length) return '';
    const head = r.matched.slice(0, 3).map(function (x) { return esc(x.title || x.lineKey); }).join(' / ');
    return '<p class="wa-people-threads"><b>牵涉 ' + r.matched.length + ' 条线</b>：' + head
      + (r.matched.length > 3 ? ' …' : '') + '</p>';
  }
  function threadTraceBanner() {
    const cat = traceCat();
    if (cat === false) {
      return '<section class="wa-people-threads-sec" id="wa-v40-trace-absent"><h3>他牵涉哪几条线</h3>'
        + '<p>引擎缺席（engines/thread-trace.js）—— 这不是「他跟世界无关」，是这一面读不到。</p></section>';
    }
    if (!cat || cat.ok !== true) {
      return '<section class="wa-people-threads-sec" id="wa-v40-trace-unreadable"><h3>他牵涉哪几条线</h3>'
        + '<p>读不出：' + esc((cat && cat.reason) || 'unknown') + ' —— 这一面没判，不是「谁都不牵涉」。</p></section>';
    }
    if (!cat.personOwners.length) {
      return '<section class="wa-people-threads-sec" id="wa-v40-trace-no-key"><h3>他牵涉哪几条线</h3>'
        + '<p><b>四本账（伏笔 / 悬案 / 市井怪谈 / 支线）都没记「这条线牵涉谁」</b> —— 所以这一栏空着。</p>'
        + '<p class="wa-now-note">这不等于「他跟世界无关」：账上只是没记这一栏。本口也不按名字在标题里找 —— 那是猜。</p></section>';
    }
    return '<section class="wa-people-threads-sec" id="wa-v40-trace-present"><h3>他牵涉哪几条线</h3>'
      + '<p>这几本账记了「牵涉谁」：' + esc(cat.personOwners.join(' / ')) + '。逐张人物卡下方列出。</p></section>';
  }
  function renderClues() {
    const player = safe(function () {
      const host = WA.mainWin || window;
      const c = host.SillyTavern.getContext();
      return c && c.name1 ? String(c.name1).trim() : '';
    }, '');
    if (!player) return '';
    const traces = safe(function () { return WA.storyWindow.visibleTraces({ viewer: player, player: player }); }, []);
    const clues = (Array.isArray(traces) ? traces : []).filter(function (t) { return t.kind === 'clue'; });
    if (!clues.length) return '';
    return '<section class="wa-story-clues"><h3>当前线索</h3>' + clues.map(function (t) {
      return '<article><p>' + esc(t.summary) + '</p>' + ['find', 'verify', 'defer'].map(function (kind) {
        return '<button class="wa-btn" data-wa-sw-act="' + kind + '" data-wa-sw-clue="' + esc(t.id) + '">'
          + ({ find: '寻找', verify: '请人核实', defer: '暂不处理' })[kind] + '</button>';
      }).join('') + '</article>';
    }).join('') + '</section>';
  }
  function empty() {
    return '<section class="wa-people-empty">'
      + '<div class="wa-people-empty-mark" aria-hidden="true">○</div>'
      + '<h3>还没有遇见谁</h3>'
      + '<p>人物会在故事推进后出现在这里。</p>'
      + '</section>';
  }
  /** 结论卡（v2.539.9 · 六页内容重写 · 人物页）：这一页的 ask 是「这个人为什么这样对我」。 */
  //  病（现场）：首屏是 hero（「故事里的人」+一句泛泛文案）接一叠人物卡。每张卡里关系三档
  //    很细，但**页面从不回答「谁最不一样」「他在追什么」** —— 玩家要逐卡读、逐项比，
  //    才能自己拼出「为什么这样对我」。
  //  修法：四句。前三句只用本文件已读的 store.people（零新增读口）；第四句（v2.542.12）
  //    读 engines/character-drive.js 的 derive() —— 这页的 ask 就是「为什么这样对我」，
  //    引擎的 want / line 才是这个问题的真源，store 里只有 intent 一句。
  //    ① 在册几个人、其中几个留下了印象
  //    ② 离你最近的是谁 —— 按 affinity 取最大，档位措辞复用本文件的 affinityText（不另编）
  //    ③ 他在追什么 —— `people[].intent` 就是「人物在追什么」，口径见
  //       engines/intake-dispatch.js 第 28 行逐字：`people[].intent → life.addGoal(name,{text})`；
  //       眼下在做的是 `action`。两个字段都在 store 里，不需要再引一个引擎。
  //  ── 为什么不用 plan.chain()：它的 blockedBy 是**结构体**（{kind:'need'|'prereq',…}），
  //     要在页面上说出来就得再抄一遍 chainBlock 的映射 = 第二个措辞真源。
  //     intent/action 一句话说得清，就不去引它。
  //  边界（与本文件同规）：`intent` 为空写「还没写下他在追什么」（这是**事实**），
  //    绝不写成「读不到」；引擎缺席才是「读不到」。两种形态不许同形。
  function verdictBlock(people, keys) {
    const rows = keys.map(function (k) { return people[k]; })
      .filter(function (p) { return p && typeof p === 'object'; });
    if (!rows.length) return '';   // 空态由 empty() 独家负责，不给玩家两套「还没有遇见谁」
    const lines = [];
    const withTag = rows.filter(function (p) { return Array.isArray(p.tags) && p.tags.length; }).length;
    lines.push('在册 ' + rows.length + ' 人'
      + (withTag ? ('，其中 ' + withTag + ' 人已经留下了印象') : '，都还没有留下印象'));
    // ② 离你最近的那个：affinity 是数才参与比较，NaN/缺字段一律不掺进来（不拿 0 冒充读数）
    const rated = rows.filter(function (p) {
      return !!p.name && Number.isFinite(reading(p.affinity));
    }).map(function (p) { return { name: String(p.name), aff: Number(p.affinity) }; });
    rated.sort(function (a, b) { return b.aff - a.aff; });
    const main = rated[0] || null;
    lines.push(main
      ? ('离你最近的是「' + main.name + '」—— ' + (affinityText(main.aff) || ('关系读数 ' + main.aff)))
      : '还没有谁的亲疏读数成形（你们大概还没真正打过交道）');
    // ③ 他在追什么 + 眼下在做什么
    const who = main
      ? (rows.filter(function (p) { return String(p.name || '') === main.name; })[0] || null)
      : (rows[0] || null);
    if (!who) {
      lines.push('他在追什么：还没有可读的人物');
    } else {
      const nm = who.name || '这一位';
      const goal = (typeof who.intent === 'string' ? who.intent.trim() : '');
      const doing = (typeof who.action === 'string' ? who.action.trim() : '');
      lines.push(goal
        ? ('他在追什么：「' + nm + '」正在追「' + goal + '」' + (doing ? '，眼下在做「' + doing + '」' : ''))
        : ('他在追什么：还没写下「' + nm + '」在追什么'
          + (doing ? ('（眼下在做「' + doing + '」）') : '') + ' —— 这不是「他没有打算」'));
    }
    // ④ v2.542.12：他为什么这样对你 —— 直接读 engines/character-drive.js 的 derive()（L4）。
    //   本卡上一版写的是「不引第二个引擎」。这一版**推翻它**，理由是这页的 ask 逐字是
    //   「这个人为什么这样对我」，而 want / line 是**引擎自己的语义**（他要什么、哪条线不能越），
    //   store 里只有 intent 一句。用引擎字段、并沿用引擎的字段名与 skipped 名单，
    //   比在页面里再拼一次强：后者会造出第二个措辞真源（本仓点过名的形态）。
    //   边界（与本文件同规）：引擎缺席 ⇒「读数不可用」；引擎在场但某面推不出来 ⇒ 如实说那一面
    //   （fear 在画像里没有真字段，本版永远推不出来）；两种形态都不许塌成「他没有」。
    const whoId = (function () {
      if (!who) return null;
      const ks = Object.keys(people);
      for (let i = 0; i < ks.length; i += 1) { if (people[ks[i]] === who) return ks[i]; }
      return null;
    })();
    const cd = (typeof WA !== 'undefined' && WA.characterDrive) ? WA.characterDrive : null;
    if (!cd || typeof cd.derive !== 'function') {
      lines.push('他为什么这样对你：读数不可用（engines/character-drive.js 缺席）—— 这不是「他没有动机」');
    } else if (!whoId) {
      lines.push('他为什么这样对你：读数不可用（这一位没有可寻址的档案 id）—— 这不是「他没有动机」');
    } else {
      const d = safe(function () { return cd.derive(whoId, store()); }, null);
      if (!d || d.ok !== true) {
        lines.push('他为什么这样对你：读数不可用（derive 未返回可用结果）—— 这不是「他没有动机」');
      } else {
        const bits = [];
        bits.push(d.want ? ('要的是「' + d.want + '」') : '要什么：画像里没有这个字段');
        bits.push(d.line ? ('不能越的线是「' + d.line + '」') : '不能越的线：画像里还没有');
        if (!d.fear) bits.push('怕什么：画像里没有这个字段（本版推不出来）');
        lines.push('他为什么这样对你：' + (d.name || '这一位') + ' —— ' + bits.join('；'));
      }
    }
    return '<div class="wa-verdict"><b>此刻</b><ul>'
      + lines.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('')
      + '</ul></div>';
  }

  // ══════════════════════════════════════════════════════════════════════
  // OPV37-01（V37 · v2.647.0）关系网：四源合成，单源不算
  // ──────────────────────────────────────────────────────────────────────
  //  病（开工前实测）：`bonds` / `family` / `rivalry` / `socialLegacy` 四台都在跑，
  //    四台都**玩家面零读口**（`node tools/face-coverage.js --grep bonds` 逐台可复算）。
  //    于是「你们之间是什么关系」只剩人物卡上那三个内部数值，而「谁和谁是一家人、
  //    谁和谁结过仇、谁背着父辈的名号」这三件事在玩家眼里根本不存在。
  //  口径：**四条源各自带来源标签**，不许合并成一个「关系度」——
  //    六型（bonds）/ 家缘（family）/ 敌对（rivalry）/ 身后名（socialLegacy）是四类事实，
  //    合成一个数就等于让「血亲」和「宿敌」在读数上同形。
  //  焦点：默认列全部边；点某个人只留**与他有关的边**（a===他 或 b===他），其余收起。
  function relationEdges() {
    const edges = [];
    const bn = safe(function () { return WA.bonds.network({ maxRows: 24 }); }, null);
    if (bn && bn.ok === true) {
      (bn.rows || []).forEach(function (r) {
        if (!r || !r.a || !r.b) return;
        edges.push({ a: r.a, b: r.b, kind: '六型', text: (r.types || []).join('、') });
      });
    }
    const fams = safe(function () { return WA.family.list(); }, []);
    (Array.isArray(fams) ? fams : []).forEach(function (u) {
      if (!u || !u.name) return;
      edges.push({ a: '你', b: u.name, kind: '家缘', text: u.type + '（' + u.members + ' 人）' });
    });
    const names = (function () {
      const ps = (store() || {}).people || {};
      return Object.keys(ps).map(function (k) { return ps[k] && ps[k].name; }).filter(Boolean);
    })();
    names.forEach(function (n) {
      const rv = safe(function () { return WA.rivalry.read(n); }, null);
      if (rv && rv.ok === true && rv.count) {
        (rv.rivalries || []).forEach(function (r) {
          if (!r || !r.target) return;
          edges.push({ a: n, b: r.target, kind: '敌对', text: r.kind || r.reason || '结过仇' });
        });
      }
      const lg = safe(function () { return WA.socialLegacy.legaciesOf(n); }, null);
      if (lg && lg.ok === true && lg.count) {
        (lg.legacies || []).slice(0, 2).forEach(function (l) {
          if (!l) return;
          edges.push({ a: n, b: l.title || l.name || '身后名', kind: '身后名', text: l.state || l.kind || '被记着' });
        });
      }
    });
    return edges;
  }
  function relationNetBlock() {
    const edges = relationEdges();
    if (!edges.length) {
      return '<section class="wa-people-net" data-wa-net><h3>关系网</h3>'
        + '<p class="is-quiet">这里该有什么：谁和谁是血亲、谁和谁结过仇、谁背着父辈的名号。'
        + '怎么才会有：与某人结拜 / 立契 / 成家 / 结仇，或者听人说起上一代的事。</p></section>';
    }
    const sources = Array.from(new Set(edges.map(function (e) { return e.kind; })));
    const people = Array.from(new Set(edges.reduce(function (acc, e) { return acc.concat([e.a, e.b]); }, []))).filter(Boolean);
    return '<section class="wa-people-net" data-wa-net>'
      + '<h3>关系网</h3>'
      + '<p class="wa-now-note">四个源合成：' + esc(sources.join(' / ')) + '（共 ' + edges.length + ' 条边）。'
      + '点一个人，只看与他有关的边。</p>'
      + '<label>只看 <select data-wa-net-focus><option value="">所有人</option>'
      + people.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('')
      + '</select></label>'
      + '<ul class="wa-people-net-edges">' + edges.slice(0, 24).map(function (e) {
        return '<li data-wa-net-edge="' + esc(e.a + '|' + e.b) + '">'
          + '<span class="wa-net-kind">' + esc(e.kind) + '</span>'
          + '<b>' + esc(e.a) + '</b> — <b>' + esc(e.b) + '</b>'
          + (e.text ? '：' + esc(e.text) : '') + '</li>';
      }).join('') + '</ul></section>';
  }
  // ══════════════════════════════════════════════════════════════════════
  // OPV37-02（V37 · v2.647.0）好感曲线：两根轴分开画，衰减与修复都留痕
  // ──────────────────────────────────────────────────────────────────────
  //  病：`affectionDual` 只有「现在几档」，`affectionDecay`（EXV37-01）才有「怎么走到这里」。
  //    曲线三点一律可复算：**基准档 → 现在 → 再不见面 30 天后**。
  //    第三点是**预测**，标签必须写明「预测」，不许冒充已发生（本仓点过名的形态）。
  //  边界：`affectionDecay` 缺席 ⇒ 如实说「走向不可用」，不拿「现在几档」冒充曲线。
  function decayRow(name) {
    const v = safe(function () { return WA.affectionDecay.view(); }, null);
    if (!v || v.ok !== true) return null;
    return (v.rows || []).filter(function (r) { return r && r.who === name; })[0] || null;
  }
  function affectionCurve(name) {
    const dual = safe(function () { return WA.affectionDual.read({ who: name }); }, null);
    const d = decayRow(name);
    if (!d && !(dual && dual.ok === true && !dual.unknown)) return null;
    const innerNow = (d && d.inner) || (dual && dual.inner) || null;
    const outerNow = (d && d.outer) || (dual && dual.outer) || null;
    const innerBase = (d && d.baseInner) || innerNow;
    const outerBase = (d && d.baseOuter) || outerNow;
    const step = safe(function () { return WA.affectionDecay.STEP_DAYS; }, 30) || 30;
    const maxDrop = safe(function () { return WA.affectionDecay.MAX_DROP; }, 2) || 2;
    // 预测：再不见面一个步长，掉档数 +1（封顶 maxDrop）。这是**算术**，不是猜。
    const dropNow = d ? Number(d.drop) || 0 : 0;
    const dropNext = Math.min(maxDrop, dropNow + 1);
    const innerTiers = safe(function () { return WA.affectionDecay.INNER; }, null)
      || ['厌弃', '冷淡', '平常', '在意', '倾心'];
    const outerTiers = safe(function () { return WA.affectionDecay.OUTER; }, null)
      || ['回避', '客套', '如常', '熟络', '亲昵'];
    const idxI = innerTiers.indexOf(innerBase), idxO = outerTiers.indexOf(outerBase);
    const innerNext = idxI >= 0 ? innerTiers[Math.max(0, idxI - dropNext)] : null;
    const outerNext = idxO >= 0 ? outerTiers[Math.max(0, idxO - dropNext)] : null;
    const marks = ((d && d.log) || []).filter(function (x) {
      return x && (x.kind === 'cut' || x.kind === 'repair' || x.kind === 'decay');
    }).map(function (x) {
      return ({ cut: '断', repair: '修', decay: '淡' })[x.kind] + (x.why ? '（' + x.why + '）' : x.how ? '（' + x.how + '）' : '');
    });
    return { name: name, innerBase: innerBase, innerNow: innerNow, innerNext: innerNext,
      outerBase: outerBase, outerNow: outerNow, outerNext: outerNext,
      gone: d ? Number(d.gone) || 0 : 0, drop: dropNow, step: step, marks: marks,
      usable: !!d };
  }
  function affectionCurveBlock() {
    const ps = (store() || {}).people || {};
    const names = Object.keys(ps).map(function (k) { return ps[k] && ps[k].name; }).filter(Boolean);
    const rows = names.map(affectionCurve).filter(Boolean);
    if (!rows.length) {
      return '<section class="wa-people-affect" data-wa-affect><h3>好感走向</h3>'
        + '<p class="is-quiet">这里该有什么：你和每个人**心里**与**脸上**各在第几档，'
        + '以及久不见面会凉到哪一步。怎么才会有：和某人共事一次（有行为依据），'
        + '或者隔上几十天不见。</p></section>';
    }
    const usable = rows.filter(function (r) { return r.usable; }).length;
    return '<section class="wa-people-affect" data-wa-affect>'
      + '<h3>好感走向</h3>'
      + (usable ? '' : '<p class="wa-now-note">走向不可用（engines/affection-decay.js 缺席）—— 下面只报「现在几档」，不冒充曲线。</p>')
      + rows.slice(0, 6).map(function (r) {
        return '<div class="wa-affect-row" data-wa-affect-row="' + esc(r.name) + '">'
          + '<b>' + esc(r.name) + '</b>'
          + '<p>心里：' + esc(r.innerBase || '未知') + ' → ' + esc(r.innerNow || '未知')
          + (r.usable ? ' → <span class="is-forecast">' + esc(r.innerNext || '未知') + '（预测）</span>' : '') + '</p>'
          + '<p>脸上：' + esc(r.outerBase || '未知') + ' → ' + esc(r.outerNow || '未知')
          + (r.usable ? ' → <span class="is-forecast">' + esc(r.outerNext || '未知') + '（预测）</span>' : '') + '</p>'
          + (r.usable ? '<p class="wa-now-note">已经 ' + r.gone + ' 天没见（' + r.step + ' 天一档，最多掉两档）'
            + (r.marks.length ? ' · 留痕：' + esc(r.marks.slice(-3).join(' / ')) : '') + '</p>' : '')
          + '</div>';
      }).join('')
      + '<p class="wa-now-note">标「预测」的那一档**还没有发生**：再不见面一个步长就会走到那里。</p>'
      + '</section>';
  }
  function render() {
    __traceCat = null;   // 每次重新渲染都重问一次：账可能刚变过
    const s = store();
    const people = s && s.people && typeof s.people === 'object' ? s.people : {};
    const keys = Object.keys(people);
    const peopleIds = keys;
    const coLocated = new Map();
    const board = safe(() => WA.whereabouts.board(), null);
    for (const group of (board && board.places) || []) {
      const names = group.here.map(r => r.name);
      for (const name of names) coLocated.set(name, names);
    }
    const recKeyOf = function (name) {
      const n = String(name == null ? '' : name);
      for (let i = 0; i < peopleIds.length; i++) {
        const value = people[peopleIds[i]];
        if (value && String(value.name == null ? '' : value.name) === n) return 'people:' + peopleIds[i];
      }
      return '';
    };
    const cards = keys.map(function (key, index) {
      const person = people[key] || {};
      return personCard(person, key, index, recKeyOf(person.name), coLocated.get(person.name || key));
    }).join('');
    const relation = safe(function () {
      return WA.relationTemp && typeof WA.relationTemp.network === 'function'
        ? WA.relationTemp.network() : null;
    }, null);
    const hasNetwork = relation && relation.ok === true && relation.quiet !== true && Array.isArray(relation.rows) && relation.rows.length;
    let driftBlock = '';
    if (!WA.testimonyDrift || typeof WA.testimonyDrift.view !== 'function') {
      driftBlock = '<section class="wa-people-drift" id="wa-v39-drift-absent"><h3>口述漂移</h3><p>引擎缺席（engines/testimony-drift.js）</p></section>';
    } else {
      let dv;
      try { dv = WA.testimonyDrift.view(); } catch (e) { dv = null; }
      if (!dv || dv.shapeOk !== true) {
        driftBlock = '<section class="wa-people-drift" id="wa-v39-drift-unreadable"><h3>口述漂移</h3><p>读不出：'
          + esc((dv && dv.shapeNote) || 'view threw') + '</p></section>';
      } else if (dv.enabled !== true) {
        driftBlock = '<section class="wa-people-drift" id="wa-v39-drift-refused"><h3>口述漂移</h3><p>这一轴已关闭（disabled），不是「说法没有变化」。</p></section>';
      } else {
        driftBlock = '<section class="wa-people-drift" id="wa-v39-drift-present"><h3>口述漂移</h3>'
          + '<p>在账 ' + Number(dv.count || 0) + ' 件 · 已偏 ' + Number(dv.drifted || 0)
          + ' · 暂未偏 ' + Number(dv.clean || 0) + '</p>'
          + '<label>记载编号 <input class="wa-input" id="wa-v39-drift-id" maxlength="60" placeholder="已登记的口述编号"/></label>'
          + '<button type="button" class="wa-btn wa-mini" id="wa-v39-drift-trace">看复述轨迹</button>'
          + '<div class="wa-out" id="wa-v39-drift-out" aria-live="polite"></div></section>';
      }
    }
    return '<div class="wa-people-player">'
      + '<header class="wa-people-hero"><div class="wa-people-kicker">人物</div>'
      + '<h2>故事里的人</h2><p>他们如何靠近你，取决于你们一起经历过什么。</p></header>'
      // 结论卡排在卡片墙之前：玩家先知道「谁最不一样、他在追什么」，才去看逐张卡
      //   （顺序反了等于把结论压在细节后面）。空态时不渲染 —— 那一屏由 empty() 独家回答。
      + (cards ? verdictBlock(people, keys) : '')
      + driftBlock
      + threadTraceBanner()
      + (cards || empty())
      // v2.647.0（V37 · OPV37-01/02）：关系网与好感走向 —— 两块都排在卡片墙之后：
      //   卡片回答「这个人是谁」，这两块回答「你们之间是什么、往哪走」。
      //   卡片为空时也照样渲染（它们各有自己的空态：说清「该有什么、怎么才会有」）。
      + relationNetBlock()
      + affectionCurveBlock()
      + renderClues()
      + (hasNetwork ? '<details class="wa-details wa-people-network"><summary>关系正在发生变化</summary><div class="wa-people-network-body">'
        + relation.rows.slice(0, 4).map(function (row) {
          return '<p><b>' + esc(row.a) + ' ↔ ' + esc(row.b) + '</b>'
            + (row.recent && row.recent.reason ? ' · ' + esc(row.recent.reason) : '') + '</p>';
        }).join('') + '</div></details>' : '')
      + '</div>';
  }
  function bind(root, onAccepted) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    bindContacts(root);
    // v2.647.0（V37 · OPV37-01）：关系网焦点 —— 选一个人只留与他有关的边。
    //   判定只看 `data-wa-net-edge` 的 "a|b" 两栏，**不按名字子串匹配**：
    //   「林」是「林砚」的子串，子串匹配会把无关的边一起留下（那是读数漂，不是过滤）。
    Array.from(root.querySelectorAll('[data-wa-net-focus]')).forEach(function (sel) {
      if (sel.dataset.bound) return;
      sel.dataset.bound = '1';
      sel.addEventListener('change', function () {
        const who = String(sel.value || '');
        Array.from(root.querySelectorAll('[data-wa-net-edge]')).forEach(function (li) {
          const pair = String(li.getAttribute('data-wa-net-edge') || '').split('|');
          const hit = !who || pair[0] === who || pair[1] === who;
          li.style.display = hit ? '' : 'none';
        });
      });
    });
    const btns = root.querySelectorAll('[data-wa-sw-act]');
    for (let i = 0; i < btns.length; i++) {
      const btn = btns[i];
      if (!btn || typeof btn.addEventListener !== 'function' || btn.__waStoryBound) continue;
      btn.__waStoryBound = true;
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        const kind = btn.getAttribute('data-wa-sw-act') || '';
        const person = btn.getAttribute('data-wa-sw-person') || '';
        const r = act(kind, person, btn.getAttribute('data-wa-sw-clue') || '');
        btn.setAttribute('title', r && r.ok
          ? '已交由故事回应窗口处理（' + ((r.window && r.window.choiceOutcome && r.window.choiceOutcome.phase) || 'ok') + '）'
          : '未能介入：' + ((r && r.reason) || 'unknown'));
        btn.disabled = !!(r && r.ok);
        btn.textContent = r && r.ok ? '已提交，等待故事回应' : '未能介入：' + ((r && r.reason) || 'unknown');
        if (r && r.ok && typeof onAccepted === 'function') onAccepted(r);
      });
    }
  }
  WA.panelPeoplePage = { render: render, bind: bind, contactForm: contactForm, bindContacts: bindContacts, ver: '2.518.0' };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/people-page.js', { kind: 'ui', ver: '2.518.0' });
  }
})();
