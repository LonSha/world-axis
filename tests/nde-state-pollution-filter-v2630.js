#!/usr/bin/env node
'use strict';
/**
 * tests/nde-state-pollution-filter-v2630.js — R315 世界变量污染清洗专锁（v2.630.0）
 *
 * ── 它治什么（缺口的现场量法）────────────────────────────────────────
 *   世界变量面（MVU `stat_data`）是**宿主与模型都能写**的一张键值表。旧存档里
 *   常年混着两类东西：① 预设/风格开关的镜像键（`字数要求` / `状态栏` / `preset_*`），
 *   ② 整段提示词团块（「SOP补充协议」「开始自言自语地思考」）。它们不是世界状态，
 *   却会被当世界状态复制、注入、再送回模型 —— 一次污染会在存档里自我复制下去。
 *   本仓此前只有「写」的一侧（`compat/mvu.js` 的 sync），**没有任何一处数过**
 *   「这份 stat_data 里到底有几十个键根本不是世界」。
 *
 * ── 缝合来源与纪律还原 ───────────────────────────────────────────────
 *   机制取自 NDE-V5 的 `sanitizeMvuVariables` + `stripPollutedEntries`：
 *   两条正则（预设键名 / 提示词团块）+ 深度与数组上限 + 「空值也是污染」。
 *   本仓把 `PRESET_*` 与 `PROMPT_*` 两条正则**逐字保留**（它们是这份纪律的正身），
 *   只把出口做成纯函数：返回 `{data, dropped}`，**不删宿主变量、不写存档**。
 *
 * ── 本锁钉五组 ──────────────────────────────────────────────────────
 *   A 装载面：LOAD 在列（在 compat/mvu.js 之前）、registerModule 恰 1 次、
 *     导出面恰六键、上限常量 4 / 30 逐字。
 *   B 判据面：预设键 / 提示词团块 / 空值 / 长文+指令 / 数组截断 / 深度上限 /
 *     嵌套清空 / stat_data 优先包装 —— 每条一类，**且每条都断 dropped 记到键**。
 *   C 两条正则的**两向**判据：命中集合内的样本必须命中，集合外的正常世界键必须不命中
 *     （正则放宽与收紧都要现形）。
 *   D 纯函数面：入参深比较前后相同、连调两次相同、源码零 store 写口/零 localStorage。
 *   E 接线面：compat/mvu.js 真调 sanitize，`compatMvu.status()` 返回体带 pollution 格。
 *   N 负控制：三处真源码破坏（去掉「状态栏」、MAX_ARRAY 30→100、空串判据）在副本上重跑。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const REL = 'engines/state-pollution-filter.js';
const MVU_REL = 'compat/mvu.js';
const INDEX_REL = 'index.js';
const WANT_VER = '2.635.0';
let PASS = 0, FAIL = 0;
const a = (ok, msg) => { if (ok) PASS++; else { FAIL += 1; console.log('  ✗ ' + msg); } };
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function load(src) {
  const WA = {};
  const sandbox = {
    window: { WorldAxis: WA }, console: { log() {} },
    JSON: JSON, Object: Object, Array: Array, String: String, Number: Number,
    Boolean: Boolean, Math: Math, isFinite: isFinite, isNaN: isNaN,
    Date: Date, RegExp: RegExp, Error: Error, TypeError: TypeError
  };
  sandbox.global = sandbox; sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(src, ctx, { filename: REL, timeout: 5000 });
  return WA.WorldAxis || WA;
}
const SRC = read(REL);
const F = load(SRC).statePollutionFilter;

// ══════════════ A 装载面 ══════════════
a(!!F, 'A1 装载后 window.WorldAxis.statePollutionFilter 在场');
const ex = Object.keys(F || {}).sort().join(',');
a(ex === 'MAX_ARRAY,MAX_DEPTH,PRESET_KEY_RE,PROMPT_BLOB_RE,VERSION,sanitize',
  'A2 导出面恰六键（实 ' + ex + '）—— 多一个就是过度导出');
a(F.VERSION === WANT_VER, 'A3 引擎自述版本 === ' + WANT_VER + '（实 ' + F.VERSION + '）');
a(F.MAX_DEPTH === 4, 'A4 深度上限 4 逐字保留（实 ' + F.MAX_DEPTH + '）');
a(F.MAX_ARRAY === 30, 'A5 数组上限 30 逐字保留（实 ' + F.MAX_ARRAY + '）');
const idx = read(INDEX_REL);
a(idx.indexOf("'engines/state-pollution-filter.js'") >= 0, 'A6 index.js 的 LOAD 清单含本引擎');
a(idx.indexOf("'engines/state-pollution-filter.js'") > idx.indexOf("'compat/mvu.js'"),
  'A7 加载位在 compat/mvu.js 之后（读者在前、供者在后）');
a((SRC.match(/WA\.registerModule\('engines\/state-pollution-filter\.js'/g) || []).length === 1,
  'A8 尾部 registerModule 恰 1 次');

// ══════════════ B 判据面 ══════════════
const s = (o) => F.sanitize(o);
const b1 = s({ 主角: '林昭', 状态栏: '体力 8/10' });
a(b1.data && b1.data['主角'] === '林昭', 'B1 正常世界键保留（主角）');
a(b1.data && b1.data['状态栏'] === undefined && b1.dropped.indexOf('状态栏') >= 0,
  'B2 预设键（状态栏）被剥且 dropped 点名到键');
const b3 = s({ 地点: '王城', 字数要求: '三千字' });
a(b3.dropped.indexOf('字数要求') >= 0, 'B3 预设键（字数要求）被剥');
const b4 = s({ 备注: 'SOP补充协议：先想再写' });
a(b4.data === null || b4.data['备注'] === undefined, 'B4 提示词团块（SOP补充协议）整键丢弃');
const b5 = s({ 备忘: '开始自言自语地思考，然后输出' });
a(b5.dropped.indexOf('备忘') >= 0, 'B5 另一条团块特征词同样命中');
const b6 = s({ 空串: '', 空值: null, 未定义: undefined, 有值: 7 });
a(b6.dropped.indexOf('空串') >= 0 && b6.dropped.indexOf('空值') >= 0 && b6.dropped.indexOf('未定义') >= 0,
  'B6 空串 / null / undefined 都算污染（空值不占世界面）');
a(b6.data['有值'] === 7, 'B7 数字值原样保留');
const longOk = '这段是普通的景物描写。'.repeat(40); // 480 字，无指令词
const b8 = s({ 描写: longOk });
a(b8.data && typeof b8.data['描写'] === 'string', 'B8 长文本但无指令词 ⇒ 保留（长度本身不是罪）');
const longBad = ('必须' + '把这一段写成三千字。'.repeat(80));
const b9 = s({ 描写: longBad });
a(b9.data === null || b9.data['描写'] === undefined, 'B9 超长且带指令词 ⇒ 判为提示词团块（两条判据是「且」）');
const b10 = s({ 名单: Array.from({ length: 50 }, (_, i) => 'n' + i) });
a(b10.data && b10.data['名单'].length === 30, 'B10 数组截断到 MAX_ARRAY=30（实 '
  + (b10.data && b10.data['名单'] ? b10.data['名单'].length : -1) + '）');
const b11 = s({ 名单: ['甲', '', 'SOP补充协议', '乙'] });
a(b11.data && b11.data['名单'].join(',') === '甲,乙', 'B11 数组内的空项与团块被剔（不是整键丢）');
const b12 = s({ 层: { 层: { 层: { 层: { 层: { 太深: 1 } } } } } });
a(b12.dropped.some((x) => String(x).indexOf('depth') === 0), 'B12 超过 4 层 ⇒ dropped 里记 depth>4');
const b13 = s({ stat_data: { hp: 10, 人格: '傲娇' } });
a(b13.data && b13.data.stat_data && b13.data.stat_data.hp === 10,
  'B13 含 stat_data 时优先只清洗 stat_data 并原样包装回同一形状');
a(b13.data && b13.data.stat_data['人格'] === undefined, 'B14 stat_data 内的预设键同样被剥');
a(s(null).data === null && s(null).dropped.length === 0, 'B15 null 入参 ⇒ data=null 且 dropped 空（不抛）');
a(s([]).data === null, 'B16 数组入参 ⇒ data=null（世界变量面是对象，不是数组）');
a(s('字符串').data === null, 'B17 字符串入参 ⇒ data=null（不把文本当键值表）');
a(s({ x: { y: 1 } }).data.x.y === 1, 'B18 合法嵌套对象保留');

// ══════════════ C 两条正则的两向判据 ══════════════
const presetHits = ['字数要求', '状态栏', '人格', '文风', '思维链', 'preset_x', 'prompt_y', 'style_z', 'nsfw', 'cot_abc', 'ui_foo', 'system_bar'];
const presetMiss = ['主角', '地点', '金钱', 'hp', 'mp', '队伍', 'world_pulse'];
const hitBad = presetHits.filter((k) => !F.PRESET_KEY_RE.test(k));
a(hitBad.length === 0, 'C1 预设键样本全部命中（未命中：' + hitBad.join(',') + '）');
const missBad = presetMiss.filter((k) => F.PRESET_KEY_RE.test(k));
a(missBad.length === 0, 'C2 正常世界键一个都不被误杀（误杀：' + missBad.join(',') + '）');
a(F.PRESET_KEY_RE.test('Preset_Upper') === true, 'C3 预设键正则大小写不敏感（宿主写法不统一）');
a(F.PRESET_KEY_RE.test('x状态栏') === false, 'C4 正则锚在键首（键中夹字不算预设键）');
a(F.PROMPT_BLOB_RE.test('SOP补充协议') === true, 'C5 团块正则命中 SOP补充协议');
a(F.PROMPT_BLOB_RE.test('王城易主') === false, 'C6 团块正则不误杀剧情文本');

// ══════════════ D 纯函数面 ══════════════
const rawC = { 主角: '林昭', 状态栏: 'x', 名单: ['甲', '乙'] };
const rawB = JSON.stringify(rawC);
s(rawC);
a(JSON.stringify(rawC) === rawB, 'D1 不改编入参（连数组内容也不动）');
a(JSON.stringify(s(rawC)) === JSON.stringify(s(rawC)), 'D2 连调两次逐字相同');
a(!/WA\.store\.(transact|patch)/.test(SRC), 'D3 源码零 store 写口（只点数、不落账）');
a(!/localStorage\s*[.[]|sessionStorage\s*[.[]/.test(SRC), 'D4 源码零 localStorage 直读（注释里提到不算）');
a(!/setExtensionPrompt|chatMetadata/.test(SRC), 'D5 源码零宿主写口（不改 stat_data 本身）');

// ══════════════ E 接线面 ══════════════
const mvu = read(MVU_REL);
a(mvu.indexOf('WA.statePollutionFilter.sanitize(') >= 0, 'E1 compat/mvu.js 真调 statePollutionFilter.sanitize');
a(mvu.indexOf('pollution: __mvuState.pollution') >= 0, 'E2 compatMvu.status() 返回体带 pollution 格（面板/诊断读得到）');
a(mvu.indexOf('不删宿主变量、不改 stat_data') >= 0, 'E3 接线纪律写进注释：只点数、不改宿主变量');
a(mvu.indexOf('dropped: sc.dropped.length') >= 0, 'E4 读数取 dropped 长度（不是另算一份）');

// ══════════════ N 负控制 ══════════════
function withBroken(from, to, fn) {
  const out = SRC.split(from).join(to);
  if (out === SRC) return { changed: false, out: null };
  return { changed: true, out: fn(load(out).statePollutionFilter) };
}
const n1 = withBroken('字数要求|状态栏|', '字数要求|状态ZZ栏|',
  (F2) => F2.sanitize({ 状态栏: 'x' }).dropped.indexOf('状态栏') >= 0);
a(n1.changed, 'N1a 破坏锚点（去掉「状态栏」）命中');
a(n1.out === false, 'N1 去掉该词后 B2 判据必须现形');
const n2 = withBroken('const MAX_ARRAY = 30;', 'const MAX_ARRAY = 100;',
  (F2) => {
    const r = F2.sanitize({ 名单: Array.from({ length: 50 }, (_, i) => 'n' + i) });
    return !!(r.data && r.data['名单'].length === 30);
  });
a(n2.changed, 'N2a 破坏锚点（MAX_ARRAY 30 → 100）命中');
a(n2.out === false, 'N2 上限放宽后 B10 的截断判据必须现形');
const n3 = withBroken('        if (!t) { dropped.push(key); continue; }',
  '        if (false) { dropped.push(key); continue; }',
  (F2) => F2.sanitize({ 空串: '' }).dropped.indexOf('空串') >= 0);
a(n3.changed, 'N3a 破坏锚点（空串判据）命中');
a(n3.out === false, 'N3 空串判据被拆后 B6 必须现形');

console.log('\n通过 ' + PASS + ' / 失败 ' + FAIL);
process.exit(FAIL ? 1 : 0);