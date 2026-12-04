/**
 * WorldAxis engines/char-forge.js (v2.624.0) — 角色建档工作台（缝合自 SillyTavern「众生相 v1.1」）
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   本仓能**读**人物（registry / people-page / stage-presence），能**判**人物写得对不对
 *   （human-realism / motive-preview / persona-schedule），但没有任何一处能把一个**外部来的
 *   角色档案**（别处写好的一段人物设定、一份旧世界书条目、一张 SillyTavern 卡的人设段）
 *   规范化成本仓认识的形状。结果是：素材搬进本仓只有一条路 —— 人肉重敲进 registry，
 *   于是要么不搬，要么搬进来一半（身份进来了、私域也一起进来了）。
 *
 *   缝合来源：ST 脚本「众生相 v1.1 角色建档工作台」（type=script，206KB）。
 *   逐段读过之后，可缝的是它的**数据契约**（模板工坊的字段表 + 禁名/禁词 + 两段式生成），
 *   不可缝的是它的壳（206KB 浮窗 UI / 自建世界书写入口 / 独立 localStorage 存档）。
 *
 * ── 本引擎刻意**不做**的四件事（每条都有本仓已付过的代价）────────
 *   1 **不写 store**、不碰 registry、不建世界书：本文件是纯函数面。写入是调用方的事
 *     （registry.setProfileSafe 是唯一合规写口；世界书走 engines/wb-inject.js 的串行队列）。
 *     理由：本仓有过「两个写入方各自建一条」的历史，再来一套必然重演。
 *   2 **不拿角色名当关键词**：`toArchiveEntry` 在没显式 keys 时**拒发**（`no-explicit-keys`），
 *     显式 keys 里出现姓名也**拒发**（`name-as-key`）。理由：v2.62x 刚钉死的边界是
 *     「姓名提及 ≠ 在场」—— 以姓名为键的静态条目，正文只要提到这个名字，整条含住所/软肋/
 *     暗线的档案就会进提示词面。
 *   3 **私域字段不进 profileSafe**：源模板的「目前住所 / 背景经历 / 性格特征（含小癖好、软肋、
 *     长期执念）/ 人际与现状（含未挑明的暗线）」属**私人事实**，本仓这类事实的归属是
 *     状态面（participant.knowledge / stage-presence 的可知性），不是可注入档案。
 *     故 `toPeopleDraft` 把它们收进 `vault`，只有可观察事实（身份/外貌/声口/年龄/性别）
 *     进 `profileSafe`；性格三条按**逐条**判：带私域标记的进 vault，其余进 personality。
 *   4 **不生成角色卡**：本仓不是卡工厂，产物是「people 草稿 + 归档条目草稿」，两样都是
 *     数据，不是首句/示例对话。
 *
 * ── 判据（缺一不可）──────────────────────────────────────────────
 *   ① 不崩：空串 / null / 乱格式 / 12 万字垃圾 —— 一律回 `{ok:false, reason}`，不抛；
 *   ② 不猜：字段认不出就说认不出（`unknown` 带原始标签），不硬塞给某个 key；
 *   ③ 截断自报：`valueLen`/`fields` 超限时把 `truncated` 计数与拒收码带出来，
 *      不静默丢内容（本仓对「截断不报」有过裁决）；
 *   ④ 同输入同输出：全部函数无时间读数、无随机、无 WA 上游读（可在任何 vm 里裸装）。
 *
 * ── 装载期依赖 ──────────────────────────────────────────────────
 *   只有 `WA.registerModule`（可选，缺席即不登记）。没有 store / settingsBus / clock 读取，
 *   故它排在任何位置装载都安全。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VER = '2.624.0';

  // ── 容量（全部是**上界**，超限即报，不静默吞）────────────────────
  const CAPS = {
    samples: 64,      // 一次最多读多少条样例
    docLen: 20000,    // 单条样例最多读多少字符
    fields: 24,       // 一次最多认多少字段
    valueLen: 400,    // 单字段值最长
    keys: 8,          // 归档条目最多几个关键词
    keyLen: 24,       // 单个关键词最长
    content: 1600,    // 归档条目正文最长
    traits: 8         // 性格最多留几条
  };

  // ── 字段表（**公开面**：别人一眼能看见 / 一开口就能听见）────────────
  //   这一栏进 profileSafe（可注入），故此处的每一条都必须是「当面也说得出来」的事实。
  const PUBLIC_FIELDS = [
    { key: 'name', label: '姓名', aliases: ['姓名', '名字', '名讳', '姓名/称呼'] },
    { key: 'gender', label: '性别', aliases: ['性别'] },
    { key: 'age', label: '年龄', aliases: ['年龄', '年岁', '岁数'] },
    { key: 'role', label: '身份', aliases: ['身份', '职业', '职务', '行当', '差事'] },
    { key: 'look', label: '外貌与穿搭', aliases: ['外貌与穿搭', '外貌', '外形', '长相', '穿着', '穿搭', '样貌'] },
    { key: 'voice', label: '台词声口', aliases: ['台词声口', '台词', '声口', '说话方式', '口头禅', '口气'] }
  ];

  // ── 字段表（**私域面**：只有当事人自己、或他主动说出来时，外人才知道）──
  //   这一栏**不进** profileSafe，只进 draft.vault；注入侧不该读到它。
  //   「性格特征」归私域是刻意的：源模板那三条里明写「私域小癖好、软肋或长期坚持的微小执念」，
  //   也就是**这一栏本来就不是公开事实**。逐条判在 toPeopleDraft 里做（见 PRIVATE_MARKERS）。
  const PRIVATE_FIELDS = [
    { key: 'home', label: '目前住所', aliases: ['目前住所', '住所', '居所', '住处', '落脚处'] },
    { key: 'past', label: '背景经历', aliases: ['背景经历', '背景', '经历', '来历', '出身'] },
    { key: 'traits', label: '性格特征', aliases: ['性格特征', '性格', '脾性', '性情'] },
    { key: 'ties', label: '人际与现状', aliases: ['人际与现状', '人际', '关系', '现状', '人际网'] },
    { key: 'suspense', label: '暗线悬念', aliases: ['暗线悬念', '暗线', '悬念', '未挑明', '未挑明的暗线'] }
  ];

  /** 性格条目里出现这些字样 ⇒ 它其实是私域（癖好 / 软肋 / 执念 / 惧处），不进 personality。 */
  const PRIVATE_MARKERS = ['癖好', '癖', '软肋', '执念', '怕', '惧', '忌讳', '秘密', '暗', '不肯说', '藏着'];

  // ── 生成前置约束（缝合自 v1.1 的 DEFAULT_BANNED_* 两张表）────────────
  //   本仓有 rx-cliche-density 这种**事后度量**，但没有任何「生成前就别撞」的清单。
  //   两张表都可被调用方覆盖（buildBlueprint 的 ctx.bannedNames / ctx.bannedWords）。
  const RULES = {
    bannedNames: ['知微', '知夏', '清辞', '星眠', '沈砚', '顾清', '苏晚', '李慕'],
    bannedWords: ['白茶味', '雪松味', '清冷', '三分凉薄', '破碎感', '骨相极佳', '眉眼如画',
      '唇线紧抿', '眸光微暗', '仿佛能滴出', '不易察觉', '几不可闻'],
    // 「杂项」标记：这些行在任何档案里都不是人物事实（状态栏 / 思维链 / 插图 / 变量 / 面板）。
    junkKeys: ['状态栏', '思维链', '插图', '变量', 'mvu', 'MVU', '正则', '面板', '设定集', '全局']
  };

  // ── 小工具（零正则依赖：只用 trim / 逐字符）────────────────────────
  function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
  function cut(s, n) { const t = String(s == null ? '' : s); return t.length > n ? t.slice(0, n) : t; }
  function isStr(s) { return typeof s === 'string'; }

  /** 去掉标签两侧的装饰：`**姓名**` / `## 姓名` / `【姓名】` / `- 姓名` / `1. 姓名` 一律得 `姓名`。 */
  function stripMarks(s) {
    let t = trim(s);
    // 行首装饰：-, *, •, ·, #, >（一次性剥，剥完再 trim）
    for (let guard = 0; guard < 8; guard++) {
      const c = t.charAt(0);
      if (!c) break;
      if ('-*•·#>'.indexOf(c) >= 0) { t = trim(t.slice(1)); continue; }
      break;
    }
    // 行首编号：`1.` / `1、` / `1)` / `1）`
    let i = 0;
    while (i < t.length && t.charAt(i) >= '0' && t.charAt(i) <= '9') i++;
    if (i > 0 && i < t.length && '.、)）'.indexOf(t.charAt(i)) >= 0) t = trim(t.slice(i + 1));
    // 标签内装饰：星号 / 下划线 / 反引号 / 空白 / 括号
    let out = '';
    for (let j = 0; j < t.length; j++) {
      const c = t.charAt(j);
      if (c === '*' || c === '_' || c === '`' || c === ' ' || c === '\t' ||
          c === '【' || c === '】' || c === '[' || c === ']' || c === '「' || c === '」') continue;
      out += c;
    }
    return out;
  }

  /** 一行 → `{label, value}`；不是「标签：值」形态返回 null（**不猜**）。 */
  function splitLine(line) {
    let t = trim(line);
    if (!t) return null;
    // 整行是装饰分隔线（`---` / `===`）：不是字段
    let allMark = true;
    for (let i = 0; i < t.length; i++) { if ('-=*_—#'.indexOf(t.charAt(i)) < 0) { allMark = false; break; } }
    if (allMark) return null;
    let i1 = t.indexOf('：'), i2 = t.indexOf(':');
    let at = -1;
    if (i1 >= 0 && (i2 < 0 || i1 < i2)) at = i1; else if (i2 >= 0) at = i2;
    if (at < 1) return null;
    const label = stripMarks(t.slice(0, at));
    if (!label || label.length > 12) return null;
    return { label: label, value: trim(t.slice(at + 1)) };
  }

  // ── 别名索引（标签 → 规范 key；同时带 private 标记）──────────────────
  const ALIAS = (function () {
    const map = {};
    PUBLIC_FIELDS.forEach(function (f) {
      f.aliases.forEach(function (a) { map[a] = { key: f.key, label: f.label, priv: false }; });
    });
    PRIVATE_FIELDS.forEach(function (f) {
      f.aliases.forEach(function (a) { map[a] = { key: f.key, label: f.label, priv: true }; });
    });
    return map;
  })();
  const ALL_FIELDS = PUBLIC_FIELDS.concat(PRIVATE_FIELDS);

  /** 标签 → 规范 key。先精确，再「互相包含」（两侧都 ≥2 字，避免「名」命中「姓名」这类误配）。 */
  function canonOf(label) {
    const raw = stripMarks(label);
    if (!raw) return null;
    if (ALIAS[raw]) return ALIAS[raw];
    for (let i = 0; i < ALL_FIELDS.length; i++) {
      const f = ALL_FIELDS[i];
      for (let j = 0; j < f.aliases.length; j++) {
        const a = f.aliases[j];
        if (a.length < 2) continue;
        if (raw.indexOf(a) >= 0 || a.indexOf(raw) >= 0) {
          return { key: f.key, label: f.label, priv: PRIVATE_FIELDS.indexOf(f) >= 0 };
        }
      }
    }
    return null;
  }
  function isPrivateKey(key) {
    for (let i = 0; i < PRIVATE_FIELDS.length; i++) if (PRIVATE_FIELDS[i].key === key) return true;
    return false;
  }
  function labelOfKey(key) {
    for (let i = 0; i < ALL_FIELDS.length; i++) if (ALL_FIELDS[i].key === key) return ALL_FIELDS[i].label;
    return key;
  }
  function splitList(v) {
    const t = String(v == null ? '' : v);
    const out = [];
    let cur = '';
    for (let i = 0; i < t.length; i++) {
      const c = t.charAt(i);
      if ('、,，;；/｜|'.indexOf(c) >= 0) { if (trim(cur)) out.push(trim(cur)); cur = ''; continue; }
      cur += c;
    }
    if (trim(cur)) out.push(trim(cur));
    return out;
  }
  function hasPrivateMarker(text) {
    const t = String(text == null ? '' : text);
    for (let i = 0; i < PRIVATE_MARKERS.length; i++) if (t.indexOf(PRIVATE_MARKERS[i]) >= 0) return PRIVATE_MARKERS[i];
    return null;
  }

  // ══════════════════════════════════════════════════════════════════
  // ① extractFormat —— 从既有素材里**提炼**字段格式（本仓最缺的「资产迁移」能力）
  // ══════════════════════════════════════════════════════════════════
  /**
   * @param samples 字符串数组，或世界书条目形态数组（取 `.content` / `.text`）
   * @returns {ok, docs, fields:[{key,label,private,count,ratio,samples[≤3]}], unknown, rejected, notes}
   *   判据：认出的**规范字段** < 3 个 ⇒ `ok:false, reason:'too-few-fields'`
   *        （一份素材只有「姓名：X」一行，那叫片段，不叫格式 —— 不拿它生成模板）。
   */
  function extractFormat(samples) {
    const arr = Array.isArray(samples) ? samples : [samples];
    const docs = [];
    for (let i = 0; i < arr.length && docs.length < CAPS.samples; i++) {
      const s = arr[i];
      let text = '';
      if (isStr(s)) text = s;
      else if (s && typeof s === 'object') {
        if (isStr(s.content)) text = s.content;
        else if (isStr(s.text)) text = s.text;
      }
      text = cut(text, CAPS.docLen);
      if (trim(text)) docs.push(text);
    }
    if (!docs.length) return { ok: false, reason: 'no-samples', docs: 0 };

    const hit = {};
    const order = [];
    const unknown = {};
    const unknownOrder = [];
    const rejected = [];

    docs.forEach(function (text, di) {
      const lines = text.split('\n');
      for (let li = 0; li < lines.length; li++) {
        const p = splitLine(lines[li]);
        if (!p) continue;
        const c = canonOf(p.label);
        if (!c) {
          // 杂项标记与「非人物字段」不进 unknown：它们是噪声，报出来只会淹没真信号。
          let junk = false;
          for (let j = 0; j < RULES.junkKeys.length; j++) if (p.label.indexOf(RULES.junkKeys[j]) >= 0) { junk = true; break; }
          if (junk) { rejected.push({ code: 'junk', label: p.label, at: li }); continue; }
          if (!unknown[p.label]) { unknown[p.label] = 0; unknownOrder.push(p.label); }
          unknown[p.label] += 1;
          continue;
        }
        if (!p.value) { rejected.push({ code: 'empty-value', label: p.label, at: li }); continue; }
        if (!hit[c.key]) {
          hit[c.key] = { key: c.key, label: c.label, priv: c.priv, count: 0, samples: [] };
          order.push(c.key);
        }
        hit[c.key].count += 1;
        if (hit[c.key].samples.length < 3 && hit[c.key].samples.indexOf(cut(p.value, 80)) < 0) {
          hit[c.key].samples.push(cut(p.value, 80));
        }
        if (di === 0) hit[c.key].first = true;
      }
    });

    const fields = order.slice(0, CAPS.fields).map(function (k) {
      const f = hit[k];
      return {
        key: f.key, label: f.label, private: f.priv === true,
        count: f.count, ratio: Math.round((f.count / docs.length) * 100) / 100,
        samples: f.samples.slice()
      };
    });
    const unknownRows = unknownOrder.slice(0, 8).map(function (l) {
      return { label: l, count: unknown[l] };
    });

    if (fields.length < 3) {
      return {
        ok: false, reason: 'too-few-fields', docs: docs.length,
        fields: fields, unknown: unknownRows, rejected: rejected.slice(0, 12),
        notes: '只认出 ' + fields.length + ' 个规范字段（<3）—— 这更像片段，不拿它当格式'
      };
    }
    // 私域面在素材里出现得比公开面还全时，提示调用方「这份素材本身偏私档」
    const pubCount = fields.filter(function (f) { return !f.private; }).length;
    const priCount = fields.length - pubCount;
    const notes = priCount > pubCount
      ? '素材里私域字段（' + priCount + '）多于公开字段（' + pubCount + '）：提炼结果可直接用，但按本仓口径这批内容进状态面不进注入面'
      : '素材以公开字段为主（' + pubCount + ' 公开 / ' + priCount + ' 私域）';
    return {
      ok: true, docs: docs.length, fields: fields, unknown: unknownRows,
      rejected: rejected.slice(0, 12), truncated: order.length > CAPS.fields ? order.length - CAPS.fields : 0,
      notes: notes
    };
  }

  // ══════════════════════════════════════════════════════════════════
  // ② buildBlueprint —— 需求单（两段式的**前半段**，给人或给模型，本函数不调模型）
  // ══════════════════════════════════════════════════════════════════
  /**
   * @param ctx {world?, need?, seed?, bannedNames?, bannedWords?, extra?}
   * @returns {ok, text, bannedNames, bannedWords, schema:[{key,label,private}]}
   *   纯字符串拼装，无时间读数 —— 同 ctx 必得同 text（专锁钉这条）。
   */
  function buildBlueprint(ctx) {
    const c = (ctx && typeof ctx === 'object') ? ctx : {};
    const world = cut(trim(c.world), 120) || '（未填：按当前角色卡/世界的题材与地域写）';
    const need = cut(trim(c.need), 240) || '（未填：一句话说清这个人为什么必须存在、缺了他哪场戏演不下去）';
    const seed = cut(trim(c.seed), 120);

    const names = (Array.isArray(c.bannedNames) && c.bannedNames.length ? c.bannedNames : RULES.bannedNames)
      .map(function (x) { return trim(x); }).filter(Boolean).slice(0, 24);
    const words = (Array.isArray(c.bannedWords) && c.bannedWords.length ? c.bannedWords : RULES.bannedWords)
      .map(function (x) { return trim(x); }).filter(Boolean).slice(0, 32);

    const L = [];
    L.push('【角色建档 · 需求单】');
    L.push('世界/题材：' + world);
    L.push('这个人为什么必须存在：' + need);
    if (seed) L.push('已有印象（可推翻）：' + seed);
    L.push('');
    L.push('写的时候按下面的字段来，一行一个字段，标签用「：」结尾（不要用 markdown 表格）：');
    PUBLIC_FIELDS.forEach(function (f) { L.push('  ' + f.label + '：<可当面看见/听见的事实>'); });
    PRIVATE_FIELDS.forEach(function (f) { L.push('  ' + f.label + '：<只有当事人自己或他主动说出来才成立的事>'); });
    L.push('');
    L.push('三条硬约束：');
    L.push('  1 私域四栏（住所 / 经历 / 性格里的癖好软肋 / 人际里的未挑明暗线）**不许**写进公开栏，');
    L.push('    它们是「玩家暂时不知道」的事，写进公开栏等于开局就把底牌摊了。');
    L.push('  2 性格写 3 条，其中至少 1 条要是「私域小癖好、软肋或长期坚持的微小执念」——');
    L.push('    不要写「温柔体贴」「外冷内热」这类换个名字也成立的评语。');
    L.push('  3 人际里必须留 1 条**尚未挑明**的暗线悬念（谁欠谁、谁在等、谁其实知道）。');
    L.push('');
    L.push('避开这些名字（别撞用）：' + names.join('、'));
    L.push('避开这些词（八股/空洞形容）：' + words.join('、'));
    L.push('不要输出状态栏、思维链、插图说明、变量表这类与人物事实无关的段落。');

    return {
      ok: true,
      world: world, need: need, seed: seed,
      bannedNames: names, bannedWords: words,
      schema: ALL_FIELDS.map(function (f) { return { key: f.key, label: f.label, private: isPrivateKey(f.key) }; }),
      text: L.join('\n')
    };
  }

  // ══════════════════════════════════════════════════════════════════
  // ③ parseDossier —— 把模型/人写回来的一段档案解析成**两栏**
  // ══════════════════════════════════════════════════════════════════
  /**
   * @param text 档案正文
   * @returns {ok, public:{}, private:{}, unknown:[{label,value}], problems:[{code,...}], lines, truncated}
   *   判据：没有「姓名」⇒ `ok:false, reason:'no-name'`（建档不能没有主体）。
   *        认不出的标签进 `unknown`（带原值片段），**不硬塞**给某个 key。
   */
  function parseDossier(text) {
    const src = isStr(text) ? text : '';
    const out = { ok: false, public: {}, private: {}, unknown: [], problems: [], lines: 0, truncated: 0 };
    if (!trim(src)) { out.reason = 'empty'; return out; }
    const lines = src.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const p = splitLine(lines[i]);
      if (!p) continue;
      out.lines += 1;
      const c = canonOf(p.label);
      if (!c) {
        if (out.unknown.length < 8) out.unknown.push({ label: p.label, value: cut(p.value, 60) });
        continue;
      }
      if (!p.value) { out.problems.push({ code: 'empty-value', field: c.key }); continue; }
      const bucket = (c.priv === true) ? out.private : out.public;
      if (Object.prototype.hasOwnProperty.call(bucket, c.key)) {
        out.problems.push({ code: 'dup-field', field: c.key });
        continue;                                    // 首见为准：不拼接（拼接后语义不可复算）
      }
      let v = p.value;
      if (v.length > CAPS.valueLen) { v = v.slice(0, CAPS.valueLen); out.truncated += 1; out.problems.push({ code: 'value-truncated', field: c.key }); }
      bucket[c.key] = v;
    }
    if (out.public.name) out.ok = true;
    else { out.reason = 'no-name'; out.problems.push({ code: 'no-name' }); }
    return out;
  }

  // ══════════════════════════════════════════════════════════════════
  // ④ toPeopleDraft —— 两栏 → 给 registry 的两份东西（**本函数不写 store**）
  // ══════════════════════════════════════════════════════════════════
  /**
   * @returns {ok, name, profileSafe:{persona, personality[]}, vault:{...}, warnings[], note}
   *   `profileSafe` 只含**可观察事实**（可以进注入面）；`vault` 是私域（进状态面）。
   *   性格逐条判：带 PRIVATE_MARKERS 的进 vault.traits，其余进 profileSafe.personality。
   */
  function toPeopleDraft(parsed) {
    const d = (parsed && typeof parsed === 'object') ? parsed : {};
    const pub = (d.public && typeof d.public === 'object') ? d.public : {};
    const pri = (d.private && typeof d.private === 'object') ? d.private : {};
    const name = cut(trim(pub.name), 40);
    if (!name) return { ok: false, reason: 'no-name' };

    const persona = {};
    ['role', 'look', 'voice', 'age', 'gender'].forEach(function (k) {
      if (trim(pub[k])) persona[k] = cut(trim(pub[k]), CAPS.valueLen);
    });

    const personality = [];
    const vault = {};
    const traits = splitList(pri.traits);
    traits.forEach(function (t) {
      const one = cut(trim(t), 80);
      if (!one) return;
      if (hasPrivateMarker(one)) {
        if (!vault.traits) vault.traits = [];
        if (vault.traits.length < CAPS.traits) vault.traits.push(one);
      } else if (personality.length < CAPS.traits) {
        personality.push(one);
      }
    });
    ['home', 'past', 'ties', 'suspense'].forEach(function (k) {
      if (trim(pri[k])) vault[k] = cut(trim(pri[k]), CAPS.valueLen);
    });

    const warnings = [];
    if (Object.keys(vault).length) warnings.push('private-kept-out-of-profile');
    if (!personality.length) warnings.push('no-public-personality');

    return {
      ok: true,
      name: name,
      profileSafe: { persona: persona, personality: personality },
      vault: vault,
      warnings: warnings,
      note: 'profileSafe 只含可观察事实（写入口：registry.setProfileSafe）；vault 属状态面，注入侧不应读到'
    };
  }

  // ══════════════════════════════════════════════════════════════════
  // ⑤ toArchiveEntry —— 归档条目**草稿**（公开面 + 显式关键词；不碰世界书）
  // ══════════════════════════════════════════════════════════════════
  /**
   * @param parsed parseDossier 的结果
   * @param opt {keys[], title?}
   * @returns 拒发条件（**都带 hint，不静默**）：
   *   `no-explicit-keys` 没给关键词 —— 本仓不拿姓名做键（姓名提及 ≠ 在场）
   *   `name-as-key`      关键词里出现姓名/姓名子串
   *   `too-many-keys`    超过 8 个（触发面越宽，越等于常驻）
   *   通过时返回 {ok, entry:{comment,keys,content}, excluded:[私域key], note}
   */
  function toArchiveEntry(parsed, opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const d = (parsed && typeof parsed === 'object') ? parsed : {};
    const pub = (d.public && typeof d.public === 'object') ? d.public : {};
    const pri = (d.private && typeof d.private === 'object') ? d.private : {};
    const name = cut(trim(pub.name), 40);
    if (!name) return { ok: false, reason: 'no-name' };

    const keys = (Array.isArray(o.keys) ? o.keys : [])
      .map(function (k) { return cut(trim(k), CAPS.keyLen); })
      .filter(function (k) { return !!k; });
    if (!keys.length) {
      return {
        ok: false, reason: 'no-explicit-keys',
        hint: '关键词必须由调用方按**触发条件**显式给出（例如「城西米铺」这个地点词）。' +
          '本仓纪律：姓名提及 ≠ 在场 —— 以姓名为键的静态条目，正文一提名就把整条档案推进提示词面。'
      };
    }
    if (keys.length > CAPS.keys) return { ok: false, reason: 'too-many-keys', keys: keys.length, max: CAPS.keys };
    const hitName = keys.filter(function (k) { return k === name || k.indexOf(name) >= 0; });
    if (hitName.length) {
      return {
        ok: false, reason: 'name-as-key', keys: hitName,
        hint: '把姓名从关键词里去掉：在场判定走 stage-presence / activeCast，不走世界书关键词。'
      };
    }

    const rows = [];
    PUBLIC_FIELDS.forEach(function (f) {
      if (f.key === 'name') return;
      if (trim(pub[f.key])) rows.push(f.label + '：' + trim(pub[f.key]));
    });
    if (!rows.length) return { ok: false, reason: 'no-public-facts' };

    const body = cut(rows.join('\n'), CAPS.content);
    const excluded = [];
    PRIVATE_FIELDS.forEach(function (f) { if (trim(pri[f.key])) excluded.push(f.key); });

    return {
      ok: true,
      entry: {
        comment: cut(trim(o.title) || (name + '（仅公开面）'), 60),
        keys: keys,
        content: body
      },
      excluded: excluded,
      note: '这是**草稿**：写入世界书仍要走 engines/wb-inject.js 的按书串行队列（本函数不写盘）'
    };
  }

  // ══════════════════════════════════════════════════════════════════
  // ⑥ auditDossier —— 建档体检（负控面：禁名 / 八股 / 私域漏进公开栏）
  // ══════════════════════════════════════════════════════════════════
  /**
   * @returns {ok, problems:[{code,hint}], bannedHits:[{field,word}], privateInPublic:[field]}
   *   `ok` = 无问题且无禁词命中。**不修改入参**（纯只读）。
   */
  function auditDossier(parsed) {
    const d = (parsed && typeof parsed === 'object') ? parsed : {};
    const pub = (d.public && typeof d.public === 'object') ? d.public : {};
    const pri = (d.private && typeof d.private === 'object') ? d.private : {};
    const problems = [];
    const bannedHits = [];

    if (!trim(pub.name)) problems.push({ code: 'no-name', hint: '建档必须有「姓名」——没有主体的档案无法登记' });
    ['role', 'look', 'voice'].forEach(function (k) {
      if (!trim(pub[k])) problems.push({ code: 'missing-public', field: k, hint: labelOfKey(k) + ' 缺失：公开面太少，人物在正文里立不住' });
    });
    if (!trim(pri.traits)) problems.push({ code: 'no-traits', hint: '「性格特征」缺失：至少要有一条能被写进动作里的习性' });
    if (!trim(pri.suspense) && !trim(pri.ties)) {
      problems.push({ code: 'no-hook', hint: '「人际与现状 / 暗线悬念」都没有：这个人没有可推进的线' });
    }

    // 禁名：姓名本身撞禁名表
    RULES.bannedNames.forEach(function (nm) {
      if (trim(pub.name).indexOf(nm) >= 0) problems.push({ code: 'banned-name', name: nm });
    });
    // 八股词：公开面与私域面都扫（两栏都会被读到时更该拦）
    Object.keys(pub).forEach(function (k) { scanWords(k, pub[k]); });
    Object.keys(pri).forEach(function (k) { scanWords(k, pri[k]); });
    function scanWords(field, value) {
      const v = trim(value);
      if (!v) return;
      RULES.bannedWords.forEach(function (w) {
        if (v.indexOf(w) >= 0 && bannedHits.length < 12) bannedHits.push({ field: field, word: w });
      });
    }

    // 私域漏进公开栏：公开字段值里出现私域标记词 ⇒ 那条其实写了私域
    const privateInPublic = [];
    PUBLIC_FIELDS.forEach(function (f) {
      if (f.key === 'name') return;
      const v = trim(pub[f.key]);
      if (!v) return;
      const mk = hasPrivateMarker(v);
      if (mk) privateInPublic.push({ field: f.key, marker: mk });
    });

    return {
      ok: problems.length === 0 && bannedHits.length === 0,
      problems: problems,
      bannedHits: bannedHits,
      privateInPublic: privateInPublic
    };
  }

  // ══════════════════════════════════════════════════════════════════
  // ⑦ describe —— 页面的**单一真源**（字段表 / 约束表 / 容量都从这里读）
  // ══════════════════════════════════════════════════════════════════
  function describe() {
    return {
      version: VER,
      fields: {
        public: PUBLIC_FIELDS.map(function (f) { return { key: f.key, label: f.label }; }),
        private: PRIVATE_FIELDS.map(function (f) { return { key: f.key, label: f.label }; })
      },
      rules: {
        bannedNames: RULES.bannedNames.slice(),
        bannedWords: RULES.bannedWords.slice(),
        junkKeys: RULES.junkKeys.slice()
      },
      caps: {
        samples: CAPS.samples, valueLen: CAPS.valueLen, keys: CAPS.keys,
        keyLen: CAPS.keyLen, content: CAPS.content, traits: CAPS.traits
      }
    };
  }

  WA.charForge = {
    extractFormat: extractFormat,
    buildBlueprint: buildBlueprint,
    parseDossier: parseDossier,
    toPeopleDraft: toPeopleDraft,
    toArchiveEntry: toArchiveEntry,
    auditDossier: auditDossier,
    describe: describe
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/char-forge.js', { kind: 'engine', ver: VER });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/char-forge 已加载（' + VER + '）');
  }
})();
