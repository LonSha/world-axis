/**
 * WorldAxis engines/state-pollution-filter.js (v2.639.0) — 世界状态污染清洗（纯函数）
 *
 * 【缝合来源】NDE-V5 的 sanitizeMvuVariables / stripPollutedEntries / PRESET_* 正则：
 *   只取"把提示词 blob / 预设样式变量从世界变量里滤掉"的纪律，不搬它的 MVU 存储层。
 *
 * 【它治什么】世界状态里若混进诸如"字数要求/文风/输出格式/SOP补充协议/作为AI…"这类
 *   模型预设变量，它们会被当成"世界事实"注入下一轮，污染世界。现场 grep prompt blob 零命中。
 *   本模块给出一道纯清洗：只保留真世界变量，弃掉的键逐个报出（不静默吞）。
 *
 * 【清洗规则】
 *   ① 预设样式键（字数要求/状态栏/文风/preset_/prompt_/style_/nsfw_/_前缀等）整键丢弃；
 *   ② 值里含预设提示词特征（SOP补充协议/文风创作核心规则/作为AI/输出字数必须…）丢弃；
 *   ③ 长文本(>600字)且含"规则/协议/视角/指令/必须/严禁"等命令词 → 判为提示词，丢弃；
 *   ④ 深度 > 4 的嵌套丢弃；数组最多留 30 项、过滤其中的提示词项；
 *   ⑤ stat_data 优先：若对象有干净的 stat_data，只取它（与 NDE 同源）。
 *
 * 【边界】纯函数：不改入参、不读 WA.store/localStorage、不写盘、零模型调用；
 *   空/坏输入返回 null，不抛；弃掉的键通过 dropped 计数如实报，绝不静默。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.639.0';
  const MAX_DEPTH = 4;
  const MAX_ARRAY = 30;
  const LONG_TEXT = 600;

  const PRESET_KEY_RE = /^(?:字数要求|状态栏|人格|人格内容|talk|主奴情趣化|nsfw逻辑|nsfw|男性向|女性向|文风|写作风格|破甲|思维链|输出格式|选项开关|摘要开关|文风开关|视角切换|防抢话|防重复|catgod_oracle|nde_v5_story_ecology|preset_|prompt_|style_|nsfw_|cot_|ui_|system_|_)/i;
  const PROMPT_BLOB_RE = /SOP补充协议|文风创作核心规则|开始自言自语地思考|暴躁老姐|糖糖公司|输出字数必须|作为AI|思维链规则/i;
  const COMMAND_RE = /(?:规则|协议|视角|描写手法|指令|必须|严禁)/;

  function strip(obj, depth, dropped) {
    if (depth > MAX_DEPTH) { dropped.push('depth>' + MAX_DEPTH); return null; }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    const out = {};
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const key = String(k || '').trim();
      if (!key) { dropped.push('empty-key'); continue; }
      if (PRESET_KEY_RE.test(key)) { dropped.push(key); continue; }
      const v = obj[k];
      if (v === null || v === undefined) { dropped.push(key); continue; }
      if (typeof v === 'string') {
        const t = v.trim();
        if (!t) { dropped.push(key); continue; }
        if (PROMPT_BLOB_RE.test(t) || (t.length > LONG_TEXT && COMMAND_RE.test(t))) { dropped.push(key); continue; }
        out[key] = t;
      } else if (typeof v === 'number' || typeof v === 'boolean') {
        out[key] = v;
      } else if (Array.isArray(v)) {
        const clean = [];
        for (let j = 0; j < v.length && clean.length < MAX_ARRAY; j++) {
          const item = v[j];
          if (item === null || item === undefined) continue;
          if (typeof item === 'string') {
            const s = item.trim();
            if (!s || PROMPT_BLOB_RE.test(s)) continue;
            clean.push(s);
          } else {
            clean.push(item);
          }
        }
        if (clean.length) out[key] = clean;
        else dropped.push(key);
      } else if (typeof v === 'object') {
        const nested = strip(v, depth + 1, dropped);
        if (nested && Object.keys(nested).length) out[key] = nested;
        else dropped.push(key);
      }
    }
    return Object.keys(out).length ? out : null;
  }

  /**
   * @param {object} raw 可能是被污染的世界变量对象
   * @returns {{data:object|null, dropped:string[]}} data 为清洗后的对象（无键则 null）
   */
  function sanitize(raw) {
    const dropped = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { data: null, dropped: dropped };
    if (raw.stat_data && typeof raw.stat_data === 'object' && !Array.isArray(raw.stat_data)) {
      const cleanStat = strip(raw.stat_data, 0, dropped);
      if (cleanStat && Object.keys(cleanStat).length) return { data: { stat_data: cleanStat }, dropped: dropped };
    }
    const clean = strip(raw, 0, dropped);
    return { data: clean, dropped: dropped };
  }

  WA.statePollutionFilter = {
    VERSION: VERSION,
    PRESET_KEY_RE: PRESET_KEY_RE,
    PROMPT_BLOB_RE: PROMPT_BLOB_RE,
    MAX_DEPTH: MAX_DEPTH,
    MAX_ARRAY: MAX_ARRAY,
    sanitize: sanitize
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/state-pollution-filter.js', { kind: 'engine', ver: VERSION });
  }
})();