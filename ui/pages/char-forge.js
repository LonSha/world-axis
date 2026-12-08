/**
 * WorldAxis ui/pages/char-forge.js (v2.624.0) — CF-1：角色建档工作台（页 id `charforge`）
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   `engines/char-forge.js` 有了四个纯函数口（提炼格式 / 需求单 / 解析档案 / 出草稿），
 *   但**玩家点不到**：本仓 36 页里没有一页能把「一份外来的角色设定」变成 people 草稿。
 *   于是引擎就算装上了也只是诊断面里的一个命名空间 —— 与「这个能力不存在」在界面上同形。
 *   本页是它的唯一入口，也是唯一读法。
 *
 * ── 本页的纪律（与 faces-page / map-page / now-page 同一契约）────────
 *   1. **零业务逻辑**：认字段、分两栏、判私域、出拒收码，全部走 `WA.charForge.*`。
 *      本页不判断「这个标签像不像姓名」——那种判断只能有一份实现。
 *   2. **缺席即报读数缺口**：引擎没装载就直说没装载，不画一张空表单让人白填。
 *   3. **每个数都有出处**：字段表 / 禁名表 / 禁词表 / 容量一律取 `describe()`，本页不抄第二份。
 *   4. **拒绝要带理由**：引擎回的 `reason` / `hint` 原样显示；不翻译成「失败了」。
 *   5. **一次操作的结果要留痕**：结果写进 LAST，重绘后仍在（面板重绘会换掉整套 DOM）。
 *   6. **私有事实不出圈**：页面上把「进 profileSafe」与「进 vault」分成两块显示，
 *      两者混着列出来，读的人就会以为它们都会进提示词。
 *
 * ── 为什么它默认不在玩家面（PLAYER_PAGES）──────────────────────
 *   建档是**作者侧**动作：产物是数据草稿，不是玩家在剧情里能做的选择。
 *   与 faces（设置面）/ desk（写口台）/ tools（工具）同档：开发者模式下可见。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VER = '2.624.0';

  // 上一次操作（模块级：面板重绘不丢，但不进存档 —— 它是交互痕迹）
  const LAST = { kind: '', ok: null, title: '', text: '', lines: [] };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) {
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '&') return '&amp;';
      // 引号用码点拼：文件层会把某些字面实体还原，属性值里还原成裸引号就会破结构。
      return String.fromCharCode(38) + 'quot;';
    });
  }
  function nl(s) { return esc(s).replace(/\n/g, '<br>'); }
  function n(v) { return (typeof v === 'number' && isFinite(v)) ? v : 0; }

  function setLast(kind, ok, title, text, lines) {
    LAST.kind = kind;
    LAST.ok = ok === true;
    LAST.title = title || '';
    LAST.text = text || '';
    LAST.lines = Array.isArray(lines) ? lines : [];
    return LAST;
  }

  function showLast() {
    if (!LAST.kind) return '';
    const head = '<div class="wa-dim" id="wa-cf-out-head">· 上一次（' + esc(LAST.kind) + '，'
      + (LAST.ok ? '成' : '拒') + '）：' + esc(LAST.title) + '</div>';
    const body = LAST.text ? ('<div class="wa-out" id="wa-cf-out">' + nl(LAST.text) + '</div>') : '';
    const extra = LAST.lines.length
      ? ('<div class="wa-dim" id="wa-cf-out-more">' + LAST.lines.map(function (x) { return '· ' + nl(x); }).join('<br>') + '</div>')
      : '';
    return head + body + extra;
  }

  function render() {
    if (!WA.charForge || typeof WA.charForge.describe !== 'function') {
      return '<div class="wa-dim" id="wa-cf-absent">角色建档台模块缺席（engines/char-forge.js 未装载）—— 这不是「没有可建的人」，是未能读取的项目</div>';
    }
    const d = WA.charForge.describe();
    const pub = (d.fields && d.fields.public) || [];
    const pri = (d.fields && d.fields.private) || [];
    const rules = d.rules || {};
    const caps = d.caps || {};

    const readout = '<div class="wa-dim" id="wa-cf-head">'
      + '公开面 <b>' + pub.length + '</b> 栏（进 profileSafe：身份/外貌/声口这类当面看得见的事）　｜　'
      + '私域面 <b>' + pri.length + '</b> 栏（进 vault：住所/经历/癖好软肋/未挑明暗线）　｜　'
      + '禁名 ' + n((rules.bannedNames || []).length) + ' · 禁词 ' + n((rules.bannedWords || []).length)
      + ' · 归档关键词上限 ' + n(caps.keys)
      + '</div>';

    const verdict = '<div class="wa-verdict"><b>此刻</b><ul>'
      + '<li>这页做什么：把一份外来的角色设定（旧世界书条目 / 别处写好的人设段）拆成两栏，' 
      + '再出「people 草稿」与「归档条目草稿」；<b>本页不写 store，也不写世界书</b>。</li>'
      + '<li>产物去哪：公开面 → <code>registry.setProfileSafe</code>；私域面 → 状态面（不进注入块）。</li>'
      + '<li>为什么不能拿姓名当关键词：本仓的在场判定走 <code>stagePresence.activeCast</code>，'
      + '姓名提及 ≠ 在场 —— 以姓名为键的静态条目会把整条私人档案推进提示词面。</li>'
      + '</ul></div>';

    const sec1 = '<div class="wa-sec">① 提炼格式（从既有素材反推字段表）</div>'
      + '<textarea id="wa-cf-samples" class="wa-input" rows="4" placeholder="粘 1–3 份既有角色档案（一行一个字段，标签用「：」），或直接粘世界书条目正文"></textarea>'
      + '<div class="wa-row"><button class="wa-btn" id="wa-cf-extract" title="认出 ≥3 个规范字段才算「这是种格式」；认不出的标签会单独列出来">提炼格式</button>'
      + '<span class="wa-dim">只读：不改素材、不建条目，只报「这份素材有哪些栏、每栏出现率多少」</span></div>';

    const sec2 = '<div class="wa-sec">② 需求单（建档的前半段，本页不调模型）</div>'
      + '<div class="wa-row"><input id="wa-cf-world" class="wa-input" placeholder="世界/题材（如：明末运河码头）"/>'
      + '<input id="wa-cf-need" class="wa-input" placeholder="这个人为什么必须存在（缺了他哪场戏演不下去）"/></div>'
      + '<div class="wa-row"><button class="wa-btn" id="wa-cf-bp" title="按字段表 + 禁名/禁词拼一张需求单，可粘给任何模型">出需求单</button>'
      + '<span class="wa-dim">需求单里已写明三条硬约束（私域不进公开栏 / 性格要带私域一条 / 人际要留未挑明暗线）</span></div>';

    const sec3 = '<div class="wa-sec">③ 解析档案（模型/人写回来的那段）</div>'
      + '<textarea id="wa-cf-dossier" class="wa-input" rows="5" placeholder="姓名：…&#10;性别：…&#10;身份：…&#10;外貌与穿搭：…&#10;目前住所：…&#10;性格特征：…、…、…&#10;台词声口：…&#10;人际与现状：…"></textarea>'
      + '<div class="wa-row"><button class="wa-btn" id="wa-cf-parse" title="认出的标签进两栏；认不出的进「未识别」，不硬塞">解析</button>'
      + '<input id="wa-cf-keys" class="wa-input" style="max-width:220px" placeholder="归档关键词（逗号分隔，如：城西米铺，脚夫）"/>'
      + '<button class="wa-btn" id="wa-cf-draft" title="出草稿：公开面 → profileSafe，私域面 → vault；关键词里出现姓名会被拒发">出草稿</button></div>';

    const foot = '<div class="wa-dim">字段表（本页不抄第二份，全部来自 <code>charForge.describe()</code>）：公开 '
      + pub.map(function (f) { return f.label; }).join(' / ')
      + '　｜　私域 ' + pri.map(function (f) { return f.label; }).join(' / ')
      + '</div>';

    return '<div class="wa-sec">角色建档台</div>' + verdict + readout
      + sec1 + sec2 + sec3 + showLast() + foot;
  }

  function refresh() {
    try {
      if (WA.ui && typeof WA.ui.goPage === 'function') WA.ui.goPage('charforge');
    } catch (e) { /* 面板还没 mount：不刷也不报 */ }
  }

  /** 每个处理器都先取节点再判空：页内导航会先重绘，脱树的旧节点读到 null 就是一条 TypeError。 */
  function bind(root) {
    if (!root || typeof root.querySelector !== 'function') return { ok: false, reason: 'no-root' };
    const q = function (s) { return root.querySelector(s); };
    const absent = function (kind) {
      setLast(kind, false, '引擎缺席（engines/char-forge.js 未装载）', '');
      refresh();
    };

    const bExtract = q('#wa-cf-extract');
    if (bExtract && typeof bExtract.onclick !== 'function') {
      bExtract.onclick = function () {
        const box = q('#wa-cf-samples');
        if (!box) { setLast('提炼格式', false, '控件已离场', '输入框不在本轮 DOM 里（重绘后旧节点已脱树）—— 再按一次'); refresh(); return; }
        if (!WA.charForge || typeof WA.charForge.extractFormat !== 'function') { absent('提炼格式'); return; }
        const raw = String(box.value || '');
        const r = WA.charForge.extractFormat([raw]);
        if (!r || r.ok !== true) {
          setLast('提炼格式', false, '没有认出格式：' + String((r && r.reason) || 'unknown'),
            '样本数 ' + n(r && r.docs) + '　' + String((r && r.notes) || ''));
          refresh();
          return;
        }
        const lines = (r.fields || []).map(function (f) {
          return f.label + '（' + f.key + '，' + (f.private ? '私域' : '公开') + '）· 出现率 '
            + Math.round(n(f.ratio) * 100) + '% · 例：' + (f.samples || []).slice(0, 2).join(' / ');
        });
        (r.unknown || []).slice(0, 5).forEach(function (u) {
          lines.push('未识别：' + u.label + '（' + n(u.count) + ' 次）');
        });
        setLast('提炼格式', true, n(r.docs) + ' 份素材 · 认出 ' + (r.fields || []).length + ' 栏',
          String(r.notes || ''), lines);
        refresh();
      };
    }

    const bBp = q('#wa-cf-bp');
    if (bBp && typeof bBp.onclick !== 'function') {
      bBp.onclick = function () {
        if (!WA.charForge || typeof WA.charForge.buildBlueprint !== 'function') { absent('需求单'); return; }
        const w = q('#wa-cf-world'), nd = q('#wa-cf-need');
        const r = WA.charForge.buildBlueprint({ world: w ? String(w.value || '') : '', need: nd ? String(nd.value || '') : '' });
        setLast('需求单', r.ok === true, '已生成（' + ((r.schema || []).length) + ' 栏字段表）', String(r.text || ''));
        refresh();
      };
    }

    const bParse = q('#wa-cf-parse');
    if (bParse && typeof bParse.onclick !== 'function') {
      bParse.onclick = function () {
        const box = q('#wa-cf-dossier');
        if (!box) { setLast('解析', false, '控件已离场', '输入框不在本轮 DOM 里（重绘后旧节点已脱树）—— 再按一次'); refresh(); return; }
        if (!WA.charForge || typeof WA.charForge.parseDossier !== 'function') { absent('解析'); return; }
        const r = WA.charForge.parseDossier(String(box.value || ''));
        const lines = [];
        Object.keys((r && r.public) || {}).forEach(function (k) { lines.push('公开 · ' + k + '：' + r.public[k]); });
        Object.keys((r && r.private) || {}).forEach(function (k) { lines.push('私域 · ' + k + '：' + r.private[k]); });
        (r.unknown || []).forEach(function (u) { lines.push('未识别 · ' + u.label + '：' + u.value); });
        (r.problems || []).forEach(function (p) { lines.push('问题 · ' + p.code + (p.field ? (' @' + p.field) : '')); });
        if (r.ok === true) {
          const au = WA.charForge.auditDossier(r);
          setLast('解析', true, String(r.public.name) + '（' + n(r.lines) + ' 行 / 截断 ' + n(r.truncated) + '）',
            au.ok === true ? '体检通过' : ('体检不过：' + (au.problems || []).map(function (p) { return p.code; }).join(' / ')
              + ((au.bannedHits || []).length ? ('　禁词命中 ' + au.bannedHits.length + ' 处（' + au.bannedHits.slice(0, 3).map(function (b) { return b.word; }).join(' / ') + '）') : '')), lines);
        } else {
          setLast('解析', false, '解析不出主体：' + String(r.reason || 'unknown'), '', lines);
        }
        refresh();
      };
    }

    const bDraft = q('#wa-cf-draft');
    if (bDraft && typeof bDraft.onclick !== 'function') {
      bDraft.onclick = function () {
        const box = q('#wa-cf-dossier'), kb = q('#wa-cf-keys');
        if (!box || !kb) { setLast('出草稿', false, '控件已离场', '输入框不在本轮 DOM 里（重绘后旧节点已脱树）—— 再按一次'); refresh(); return; }
        if (!WA.charForge || typeof WA.charForge.toPeopleDraft !== 'function' || typeof WA.charForge.toArchiveEntry !== 'function') { absent('出草稿'); return; }
        const parsed = WA.charForge.parseDossier(String(box.value || ''));
        if (parsed.ok !== true) {
          setLast('出草稿', false, '解析不出主体：' + String(parsed.reason || 'unknown'), '先让「解析」通过，再出草稿');
          refresh();
          return;
        }
        const draft = WA.charForge.toPeopleDraft(parsed);
        const keys = String(kb.value || '').split(/[,，、;；]/).map(function (s) { return s.trim(); }).filter(Boolean);
        const arch = WA.charForge.toArchiveEntry(parsed, { keys: keys });
        const lines = [];
        lines.push('name：' + draft.name);
        Object.keys(draft.profileSafe.persona || {}).forEach(function (k) {
          lines.push('profileSafe.persona.' + k + '：' + draft.profileSafe.persona[k]);
        });
        (draft.profileSafe.personality || []).forEach(function (p, i) { lines.push('profileSafe.personality[' + i + ']：' + p); });
        Object.keys(draft.vault || {}).forEach(function (k) {
          const v = draft.vault[k];
          lines.push('vault.' + k + '：' + (Array.isArray(v) ? v.join(' / ') : v));
        });
        if (arch.ok === true) {
          lines.push('归档条目 · 关键词：' + (arch.entry.keys || []).join(' / '));
          lines.push('归档条目 · 正文：' + String(arch.entry.content || '').replace(/\n/g, '　'));
          lines.push('归档条目 · 未收录的私域栏：' + ((arch.excluded || []).join(' / ') || '（无）'));
        } else {
          lines.push('归档条目 · 拒发：' + String(arch.reason || 'unknown') + '　' + String(arch.hint || ''));
        }
        setLast('出草稿', draft.ok === true, draft.name + '（警告：' + ((draft.warnings || []).join(' / ') || '无') + '）',
          String(draft.note || ''), lines);
        refresh();
      };
    }

    return { ok: true };
  }

  // 导出面**只给面板真要的三样**：VERSION（版本读数面）/ render / bind。
  //   refresh 与 LAST 刻意**不导出**：refresh 只被本文件自己的四个 handlers 调（导出即新增一条
  //   「零调用 API」，而那一面有 push-api-registry 专锁）；LAST 是交互痕迹，不该成为对外面。
  WA.panelCharForgePage = { VERSION: VER, render: render, bind: bind };
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] ui/pages/char-forge 已加载（' + VER + '）');
  }
})();