/**
 * WorldAxis ui/pages/v43-faces.js (v2.667.0) — OPV43-01～18 线面读面（18 块一块一读口）
 *
 * ── 它治什么（开工前先看现场）──────────────────────────────────────
 *   `node tools/face-attribution.js` 给出归因：746 台引擎 · 玩家面可见 502 · 不可见 244，
 *   其中**真缺读面 30 台**（既非基础设施、也没有别的引擎消费它、玩家面零读点）。
 *   这 30 台算了一堆账，玩家一条也看不见 —— 那是白算。
 *
 * ── 本文件只做一件事：给这 30 台里的每一台一个**只读块** ─────────────
 *   18 个块覆盖全部 30 台（六块各读三台、十二块各读一台），一个块一个玩家页面：
 *     op01 行动账（actStep）                      · 页：行动
 *     op02 态度来源（affectionNexus）             · 页：人物
 *     op03 无名之众（anonymousMass）              · 页：世间
 *     op04 身体/陌生人/亲密（bodyAnatomy, strangerFace, intimateArbiter） · 页：人物
 *     op05 将到期与巧合预算（consequenceInterest, consequenceSchedule, coincidenceBudget） · 页：待办
 *     op06 人群传染（crowdContagion）             · 页：世间
 *     op07 所知遮蔽（epistemicMask）              · 页：所知
 *     op08 空转填充（idleFill）                   · 页：此刻
 *     op09 因果/诺言/记忆冲突（karma, worldPromise, memoryConflict） · 页：底账
 *     op10 阶梯（ladder）                         · 页：此刻
 *     op11 众人记忆（massMemory）                 · 页：世间
 *     op12 怀旧/时间密度/容差（nostalgiaBias, timeDensity, tolerance） · 页：读感
 *     op13 主角引力（protagonistGravity）         · 页：此刻
 *     op14 节奏循环（rhythmLoop）                 · 页：此刻
 *     op15 传言天气（rumorWeather）               · 页：世间
 *     op16 采样/脏状态/合并（samplerCheck, statePollutionFilter, storeMerge） · 页：持家
 *     op17 存档迁移/闸门/写锁（saveMigrate, streamGate, userlock） · 页：存档
 *     op18 见证池（witnessPool）                  · 页：线索
 *
 * ── 五条边界（每一块都适用）────────────────────────────────────────
 *   ① **零写**：只调读口（view / read / report / stat / buildBlock …），不调 record/settle/fire。
 *   ② **四态各一句话**：缺席点名引擎文件；抛错说「读不出来」；空说「量过是空」；
 *      纯函数说「没有可读状态」。**绝不把缺席渲染成「暂无」。**
 *   ③ **不发明数字**：只显示引擎自己给的字段，不替它算、不四舍五入成结论。
 *   ④ **字面读口**：每块用 `WA.<ns>` 字面形态（module-cycle-gate 的读面只认字面）。
 *   ⑤ **未装载本文件时页面逐字不变**：挂载点一律 `if (WA.v43Faces && ...)`，
 *      老页面的锁（用假 WA 跑）不会因为本版多一个块而变。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.667.0';
  // 读口优先序（只读；不含任何写口）
  const READERS = ['view', 'read', 'report', 'buildBlock', 'stat', 'due', 'list', 'headcount', 'debt', 'detect', 'plan', 'statSample', 'safe'];
  const PURE = ['statePollutionFilter', 'storeMerge', 'streamGate']; // 纯函数族：没有状态读口（如实说明）

  // ── 译名表（v2.669.0）：玩家面不念引擎内部字段名 ──────────────────────
  //   为什么要有它：本文件早先把 view() 的键名原样念出来
  //   （`enabled false · shapeOk true · shapeNote …`）—— 玩家看到的是开发者黑话。
  //   口径不变：只翻译**名字**，数值仍取引擎原值（不发明数字、不四舍五入）；
  //   译名表里没有的键**不念英文原名**，只报「另有 N 项读数」。
  const FIELD_ZH = {
    enabled: '已启用', shapeOk: '形状正常', shapeNote: '形状说明', storeKey: '存在哪', ok: '可读',
    reason: '原因', total: '总数', tags: '标签', faces: '见过的脸', anonymous: '叫不出名的', named: '叫得出名的',
    keys: '条目', fired: '已触发', muted: '已静音', scenes: '场景', exhausted: '已用尽', totalSpent: '共花',
    crowds: '人群', selfSustaining: '自己撑住', saturated: '已到顶', calls: '查过', pieces: '片段',
    maskedSentences: '被遮的句子', keptSentences: '留下的句子', maskedItems: '被遮的条目', ambiguousAllowed: '允许含糊',
    slots: '槽位', closed: '已关', filled: '已填', count: '条数', heaviest: '最重的一条', ties: '并列',
    events: '事件', textual: '写下来的', oral: '口耳相传的', rose: '被抬高', scar: '留了疤', packed: '已装',
    items: '条目', casts: '出场', offstages: '场外', cast: '台上的人', phase: '相位', seq: '序号',
    cycles: '轮数', places: '地方', rumors: '传言', hottest: '最热的一处', trials: '试算', open: '还开着',
    who: '谁', kind: '哪一类', tier: '档位', facing: '朝向', heads: '头', arms: '手', legs: '腿',
    capacity: '能拿多少', turn: '转身', move: '走动', idx: '第几级', rung: '当前一级', top: '顶上',
    steps: '步子', current: '当前', devices: '手法',
    unknownPassed: '未知放行', disabled: '已关掉', noFacts: '没确证', noActor: '没这个人', tooLong: '太长',
    verbatimBroken: '原文被破', degraded: '降级', lastReason: '上次原因', targets: '目标', empty: '空',
    coverage: '覆盖面', atFloor: '到底线', neutral: '中性', credit: '进账', net: '净额', limit: '上限',
    over: '超出', biggest: '最大的一处'
  };
  // 值里的英文枚举（引擎原样给的代码）→ 中文；表里没有的按原样（多数是中文数据）。
  const VALUE_ZH = {
    unset: '未设', balanced: '平稳', strict: '从严', disabled: '已关掉', 'missing-fields': '缺字段',
    missing: '没这条', applied: '已取值', 'actor-missing': '没这个人', backfire: '反噬', frozen: '冻住',
    micro_step: '小步', breakthrough: '突破', full_accept: '全收', conflicted_half_step: '半收',
    costly_advance: '代价推进', resist_pushback: '顶回去', strip_delusion: '拆掉自欺',
    Inhale: '蓄势', Hold: '屏息', Exhale: '释放', Pause: '停顿',
    'too-long': '太长', 'no-facts': '没确证', 'no-actor': '没这个人', 'verbatim-broken': '原文被破坏',
    denied: '被拒', 'nothing-masked': '什么都没遮', none: '无', 'decide-visible': '判为可见',
    'decide-hidden': '判为藏起',
    anonymousMass: '无名之众', worldPromise: '世界的诺言', memoryConflict: '记忆冲突'
  };
  // 读口名也念中文（玩家不认 view / stat / buildBlock）。
  const READER_ZH = {
    view: '查看', read: '读取', report: '读数', buildBlock: '整块', stat: '统计', due: '到期',
    list: '清单', headcount: '人数', debt: '欠账', detect: '探测', plan: '方案', statSample: '抽样', safe: '保全'
  };
  function zhField(k) { return FIELD_ZH[k] || ''; }
  function zhReader(n) { return READER_ZH[n] || '读口'; }
  function zhValue(v) {
    if (v === true) return '是';
    if (v === false) return '否';
    if (v == null) return '未定';
    if (v === '') return '—';
    if (typeof v === 'string') {
      if (VALUE_ZH[v]) return VALUE_ZH[v];
      // 未登记的全小写内部代码（too-long / no-actor …）**不念英文**，只说「其他情况」；
      // 带中文或大写的（人名、地名）原样——那是世界里的数据，不是引擎黑话。
      if (/^[a-z][a-z0-9_-]*$/.test(v)) return '其他情况';
      return v;
    }
    return String(v);
  }

  function fnOf(e, names) {
    if (!e || (typeof e !== 'object' && typeof e !== 'function')) return null;
    for (let i = 0; i < names.length; i++) {
      if (typeof e[names[i]] === 'function') return { name: names[i], fn: e[names[i]] };
    }
    return null;
  }
  /** 把引擎给的读数压成一行玩家能看的话（只挑原始字段，不加工结论）。 */
  function summarize(v) {
    if (v == null) return '';
    if (typeof v === 'string') return zhValue(v).slice(0, 200);
    if (typeof v === 'number' || typeof v === 'boolean') return zhValue(v);
    if (Array.isArray(v)) return '共 ' + v.length + ' 条';
    if (typeof v === 'object') {
      const keys = Object.keys(v).filter(function (k) {
        const t = v[k];
        return t == null || typeof t === 'number' || typeof t === 'string' || typeof t === 'boolean';
      });
      if (!keys.length) {
        const arr = Object.keys(v).filter(function (k) { return Array.isArray(v[k]); }).slice(0, 4);
        if (arr.length) return arr.map(function (k) { return (zhField(k) || '另有一组') + ' ' + v[k].length + ' 条'; }).join(' · ');
        return '有读数（字段 ' + Object.keys(v).length + ' 个）';
      }
      const shown = [], unnamed = [];
      for (let i = 0; i < keys.length; i++) {
        const z = zhField(keys[i]);
        if (z) { if (shown.length < 6) shown.push(z + ' ' + String(zhValue(v[keys[i]])).slice(0, 40)); }
        else unnamed.push(keys[i]);
      }
      if (unnamed.length) shown.push('另有 ' + unnamed.length + ' 项读数');
      return shown.length ? shown.join(' · ') : '有读数（字段 ' + Object.keys(v).length + ' 个）';
    }
    return '有读数';
  }
  /** 读一台：返回 {state, engine, name, text}。state ∈ ok/empty/absent/no-reader/pure/threw */
  function readOne(e, ns, label) {
    if (!e) return { state: 'absent', engine: ns, name: label, text: '' };
    if (PURE.indexOf(ns) >= 0) return { state: 'pure', engine: ns, name: label, text: '这一台是纯函数件，没有可读状态（它只在被调用时判定，不存账）' };
    const hit = fnOf(e, READERS);
    if (!hit) return { state: 'no-reader', engine: ns, name: label, text: '这一台没有只读口（查看 / 读取 / 报告 / 统计 一个都没有）—— 缺的是读口，不是数据' };
    let v;
    try { v = hit.fn.call(e); } catch (err) {
      return { state: 'threw', engine: ns, name: label, text: String((err && (err.message || err)) || 'unknown').slice(0, 160), reader: hit.name };
    }
    const text = summarize(v);
    if (!text) return { state: 'empty', engine: ns, name: label, text: '这一台用「' + zhReader(hit.name) + '」量过：空（不是没装载）', reader: hit.name };
    return { state: 'ok', engine: ns, name: label, text: text, reader: hit.name };
  }

  function need(ctx, title) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<div class="wj-empty">' + title + '这一块打不开（esc / sec / empty 由 ui/journal.js 提供）—— 这是功能暂不可用，不是没有。</div>';
    }
    return null;
  }
  function line(ctx, r) {
    const esc = ctx.esc;
    if (r.state === 'absent') return '<li><b>' + esc(r.name) + '</b>：缺席（这一台没装载）—— 这不是没有这件事，是这项功能暂不可用。</li>';
    if (r.state === 'threw') return '<li><b>' + esc(r.name) + '</b>：读不出来（' + esc(r.text) + '）—— 这是读坏了，不是没有。</li>';
    if (r.state === 'no-reader') return '<li><b>' + esc(r.name) + '</b>：' + esc(r.text) + '</li>';
    if (r.state === 'pure') return '<li><b>' + esc(r.name) + '</b>：' + esc(r.text) + '</li>';
    return '<li><b>' + esc(r.name) + '</b>：' + esc(r.text) + (r.reader ? '（读法：' + esc(zhReader(r.reader)) + '）' : '') + '</li>';
  }
  function block(title, ctx, pairs) {
    const bad = need(ctx, title);
    if (bad) return bad;
    const rows = pairs.map(function (p) { return readOne(p[0], p[1], p[2]); });
    // 全部缺席 ⇒ 用 empty（"这一块暂不可用"），不渲染空列表
    if (rows.every(function (r) { return r.state === 'absent'; })) {
      return ctx.empty(title + '这一块暂不可用：' + rows.map(function (r) { return r.name; }).join(' / ')
        + ' 都没有装载。这是功能缺席，不是世界没有这件事。');
    }
    return ctx.sec(title, '<ul class="wj-list">' + rows.map(function (r) { return line(ctx, r); }).join('') + '</ul>');
  }

  const BLOCKS = {
    op01: function (ctx) { return block('这一局我动过什么（行动账）', ctx, [[WA.actStep, 'actStep', '行动账']]); },
    op02: function (ctx) { return block('他对我的态度从哪来', ctx, [[WA.affectionNexus, 'affectionNexus', '态度脉络']]); },
    op03: function (ctx) { return block('无名之众', ctx, [[WA.anonymousMass, 'anonymousMass', '街上的人']]); },
    op04: function (ctx) { return block('身子·生人·亲近', ctx, [[WA.bodyAnatomy, 'bodyAnatomy', '身子朝向'], [WA.strangerFace, 'strangerFace', '见过的生人'], [WA.intimateArbiter, 'intimateArbiter', '亲近裁决']]); },
    op05: function (ctx) { return block('将到期的事与巧合预算', ctx, [[WA.consequenceInterest, 'consequenceInterest', '后果利息'], [WA.consequenceSchedule, 'consequenceSchedule', '后果排期'], [WA.coincidenceBudget, 'coincidenceBudget', '巧合预算']]); },
    op06: function (ctx) { return block('人群会传染', ctx, [[WA.crowdContagion, 'crowdContagion', '人群情绪']]); },
    op07: function (ctx) { return block('我所知的遮蔽', ctx, [[WA.epistemicMask, 'epistemicMask', '认知遮蔽']]); },
    op08: function (ctx) { return block('空转时世界在做什么', ctx, [[WA.idleFill, 'idleFill', '空转填充']]); },
    op09: function (ctx) { return block('因果·诺言·记忆冲突', ctx, [[WA.karma, 'karma', '因果'], [WA.worldPromise, 'worldPromise', '世界的诺言'], [WA.memoryConflict, 'memoryConflict', '记忆冲突']]); },
    op10: function (ctx) { return block('阶梯', ctx, [[WA.ladder, 'ladder', '势位阶梯']]); },
    op11: function (ctx) { return block('众人记得什么', ctx, [[WA.massMemory, 'massMemory', '众人记忆']]); },
    op12: function (ctx) { return block('怀旧·时间密度·容差', ctx, [[WA.nostalgiaBias, 'nostalgiaBias', '怀旧偏差'], [WA.timeDensity, 'timeDensity', '时间密度'], [WA.tolerance, 'tolerance', '容差']]); },
    op13: function (ctx) { return block('主角引力', ctx, [[WA.protagonistGravity, 'protagonistGravity', '镜头引力']]); },
    op14: function (ctx) { return block('节奏循环', ctx, [[WA.rhythmLoop, 'rhythmLoop', '节奏']]); },
    op15: function (ctx) { return block('传言天气', ctx, [[WA.rumorWeather, 'rumorWeather', '传言气候']]); },
    op16: function (ctx) { return block('采样·脏状态·合并', ctx, [[WA.samplerCheck, 'samplerCheck', '采样自检'], [WA.statePollutionFilter, 'statePollutionFilter', '脏状态过滤'], [WA.storeMerge, 'storeMerge', '存档合并']]); },
    op17: function (ctx) { return block('存档迁移·闸门·写锁', ctx, [[WA.saveMigrate, 'saveMigrate', '存档迁移'], [WA.streamGate, 'streamGate', '流闸门'], [WA.userlock, 'userlock', '写锁']]); },
    op18: function (ctx) { return block('见证池', ctx, [[WA.witnessPool, 'witnessPool', '在场见证']]); }
  };

  WA.v43Faces = {
    VERSION: VERSION,
    ids: Object.keys(BLOCKS),
    render: function (id, ctx) {
      const fn = BLOCKS[id];
      if (typeof fn !== 'function') return '';
      return fn(ctx || {});
    },
    // v2.668.0：`probe` / `stat` 两个口**删掉**了 —— 全仓零消费（产品面与测试面都不读它们），
    //   按本仓 o8/u4 的规矩：无消费者的导出要么接上、要么删掉（不许靠登记表挂着当死债）。
    //   `ids` 留着：tests/v43-faces-v2667.js 按它逐块点名，且 journal 的挂载表用它做去重守卫。
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/v43-faces.js', { kind: 'ui', ver: VERSION });
  }
})();