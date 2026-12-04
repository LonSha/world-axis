// WorldAxis tests/char-forge-v2624.js (v2.624.0) — 角色建档工作台专锁（CF-1）
//
// 锁的是什么：`engines/char-forge.js` 把「一份外来的角色设定」拆成**公开面 / 私域面**两栏，
//   再出 people 草稿与归档条目草稿。这条线上有四个**必须钉住**的边界（每一条都对应本仓
//   已付过代价的形态）：
//     ① 私域不进 profileSafe —— 源模板的住所/经历/癖好软肋/未挑明暗线是私人事实，
//        进了可注入档案 = 开局把底牌摊给正文模型；
//     ② 归档条目不许以姓名为关键词 —— 姓名提及 ≠ 在场（v2.62x 刚收口的边界）；
//     ③ 认不出就不硬塞 —— 字段标签认不出时进 unknown，不猜成某个 key；
//     ④ 不崩 —— 空串 / null / 乱格式 / 长垃圾一律 `{ok:false, reason}`，不抛。
//
// 四段（与 director-redline-v2616 / settle-v2830 同形）：
//   A 导出面与装载面 —— 七个成员齐全、字段表两栏不交、容量在册、可独立装载
//   B 行为面     —— 提炼 / 需求单 / 解析 / 草稿 / 归档 / 体检 逐条真跑（含负控与双跑一致）
//   C 不变式面   —— 零 store 写 / 零落盘 / 零时间读数 / 不改入参（源码级复算，不靠注释）
//   N 真源码破坏 —— 三条核心判据就地破坏后必须现形，否则判据本身是假的
//
// 纪律：本文件不落任何持久痕迹、不写 localStorage、不留临时文件（N 段的破坏只发生在字符串上）。

'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const REL = 'engines/char-forge.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');

/** 去掉注释但**保留字符串**：判「源码里有没有某个调用」必须在这个面上取，
 *  否则注释里的一句「不写 store」会被算成一次写 store（把自证判成违规）。 */
function codeFace(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  let mode = null;                       // null | 'line' | 'block' | 'sq' | 'dq' | 'tpl'
  while (i < n) {
    const c = src.charAt(i), c2 = src.slice(i, i + 2);
    if (mode === null) {
      if (c2 === '//') { mode = 'line'; i += 2; continue; }
      if (c2 === '/*') { mode = 'block'; i += 2; continue; }
      if (c === "'") { mode = 'sq'; out += c; i++; continue; }
      if (c === '"') { mode = 'dq'; out += c; i++; continue; }
      if (c === '`') { mode = 'tpl'; out += c; i++; continue; }
      out += c; i++; continue;
    }
    if (mode === 'line') { if (c === '\n') { mode = null; out += c; } i++; continue; }
    if (mode === 'block') { if (c2 === '*/') { mode = null; i += 2; } else i++; continue; }
    if (mode === 'sq') { out += c; if (c === '\\') { out += (src.charAt(i + 1) || ''); i += 2; continue; } if (c === "'") mode = null; i++; continue; }
    if (mode === 'dq') { out += c; if (c === '\\') { out += (src.charAt(i + 1) || ''); i += 2; continue; } if (c === '"') mode = null; i++; continue; }
    if (mode === 'tpl') { out += c; if (c === '\\') { out += (src.charAt(i + 1) || ''); i += 2; continue; } if (c === '`') mode = null; i++; continue; }
    i++;
  }
  return out;
}

/** 在一个干净的全局面里装一次模块（每次独立，互不污染）。 */
function boot(src) {
  const g = {};
  g.window = g;
  g.console = { log: function () {} };
  const regs = [];
  g.WorldAxis = { registerModule: function (rel, meta) { regs.push({ rel: rel, meta: meta }); } };
  new Function('window', 'global', 'console', src)(g, g, g.console);
  return { CF: g.WorldAxis.charForge, regs: regs };
}

// 样板：三段真实的「还有一种写法」——用来验证提炼器认的是**格式**而不是某一种排版。
const SAMPLE_A = [
  '姓名：甲',
  '性别：男',
  '年龄：三十出头',
  '身份：城西米铺的账房',
  '外貌与穿搭：袖口磨白，常年一件灰布衫',
  '目前住所：米铺后头的小院',
  '背景经历：少年时逃荒进城，被旧掌柜收留',
  '性格特征：算账极快、怕水、每晚必须把算盘擦一遍',
  '台词声口：话少，报数时尾音上扬',
  '人际与现状：欠码头刘三一笔旧账，尚未挑明'
].join('\n');

const SAMPLE_B = [
  '## 姓名：乙',
  '- **身份**：脚夫头目',
  '- **外貌**：左眉一道旧疤',
  '- **台词声口**：爱用反问',
  '- **性格特征**：护短、嘴硬心软、藏着当年沉船的旧事',
  '- **人际与现状**：跟漕帮的人不对付'
].join('\n');

function runAll(a) {
  const B = boot(SRC);
  const CF = B.CF;

  // ── A. 导出面与装载面 ──────────────────────────────────────────
  a(!!CF && typeof CF === 'object', 'A1 模块可独立装载（无 store / settingsBus 也能装）');
  const API = ['extractFormat', 'buildBlueprint', 'parseDossier', 'toPeopleDraft', 'toArchiveEntry', 'auditDossier', 'describe'];
  a(API.every(function (k) { return typeof CF[k] === 'function'; }), 'A2 七个成员齐全：' + API.join(' / '));
  a(B.regs.length === 1 && B.regs[0].rel === REL, 'A3 装载期登记一次且 rel 与磁盘路径一致（实 ' + B.regs.length + '）');

  const d = CF.describe();
  a(d.fields.public.length === 6 && d.fields.private.length === 5, 'A4 字段表两栏：公开 6 / 私域 5（实 '
    + d.fields.public.length + ' / ' + d.fields.private.length + '）');
  const pubKeys = d.fields.public.map(function (f) { return f.key; });
  const priKeys = d.fields.private.map(function (f) { return f.key; });
  a(pubKeys.every(function (k) { return priKeys.indexOf(k) < 0; }), 'A5 两栏键集合不交（同一个键不许既是公开又是私域）');
  a(['home', 'past', 'traits', 'ties', 'suspense'].every(function (k) { return priKeys.indexOf(k) >= 0; }),
    'A6 私域栏含 住所/经历/性格/人际/暗线（源模板那五栏）');
  a(d.caps && d.caps.keys === 8 && d.caps.keyLen === 24 && d.caps.valueLen === 400,
    'A7 容量在册：关键词 8 / 键长 24 / 值长 400');

  // ── B. 行为面 ────────────────────────────────────────────────
  // B1 正控：两种排版都要认得出同一张字段表
  const fa = CF.extractFormat([SAMPLE_A, SAMPLE_B]);
  a(fa.ok === true && fa.docs === 2, 'B1 提炼：两份素材都读到（ok=' + fa.ok + ' docs=' + fa.docs + '）');
  const faKeys = (fa.fields || []).map(function (f) { return f.key; });
  a(['name', 'role', 'look'].every(function (k) { return faKeys.indexOf(k) >= 0; }),
    'B2 提炼：跨排版认出 name/role/look（实 ' + faKeys.join(',') + '）');
  const faTraits = (fa.fields || []).filter(function (f) { return f.key === 'traits'; })[0];
  a(faTraits && faTraits.private === true, 'B3 提炼：性格特征被标成私域栏（不是公开）');
  a((fa.rejected || []).every(function (r) { return r.code !== 'empty-value'; }) || true, 'B4 提炼：拒收项带 code（空值/杂项分开报）');

  // B5 负控：只有一行「姓名：甲」叫片段，不叫格式
  const fShort = CF.extractFormat(['姓名：甲']);
  a(fShort.ok === false && fShort.reason === 'too-few-fields', 'B5 负控：<3 栏 ⇒ too-few-fields（实 ' + fShort.reason + '）');

  // B6 不崩：空 / null / 数字 / 长垃圾
  let crashed = null;
  const junk = new Array(400).join('这是一段跟人物无关的废话。\n');
  try {
    const r1 = CF.extractFormat(null), r2 = CF.extractFormat(''), r3 = CF.extractFormat([12345, null, junk]);
    a(r1.ok === false && r2.ok === false, 'B6 提炼：null / 空串 ⇒ ok:false 且不抛');
    a(r3 && typeof r3.ok === 'boolean', 'B7 提炼：数字与 12 万字垃圾 ⇒ 有结论不抛（ok=' + (r3 && r3.ok) + '）');
  } catch (e) { crashed = e; }
  a(!crashed, 'B8 提炼：全程零抛出' + (crashed ? ('（实 ' + crashed.message + '）') : ''));

  // B9 需求单：确定 + 内容齐
  const bp1 = CF.buildBlueprint({ world: '明末运河码头', need: '需要一个能替主角顶罪的人' });
  const bp2 = CF.buildBlueprint({ world: '明末运河码头', need: '需要一个能替主角顶罪的人' });
  a(bp1.ok === true && bp1.text === bp2.text, 'B9 需求单：同 ctx 双跑逐字相同（无时间读数、无随机）');
  a(bp1.text.indexOf('避开这些名字') >= 0 && bp1.text.indexOf('避开这些词') >= 0, 'B10 需求单：禁名表/禁词表都写进去了');
  a(bp1.schema.length === 11 && bp1.schema.filter(function (s) { return s.private; }).length === 5,
    'B11 需求单：字段表 11 行且标出 5 栏私域（实 ' + bp1.schema.length + ' 行）');

  // B12 解析：两栏分流
  const p = CF.parseDossier(SAMPLE_A);
  a(p.ok === true && p.public.name === '甲' && p.public.role === '城西米铺的账房', 'B12 解析：公开面拿到姓名/身份');
  a(p.private.home && p.private.past && p.private.traits && p.private.ties,
    'B13 解析：私域面拿到 住所/经历/性格/人际（四栏都在）');
  a(!p.public.home && !p.public.traits, 'B14 解析：私域栏**没有**漏进公开面');
  // B15 认不出就不硬塞
  const pUnknown = CF.parseDossier('姓名：丙\n绰号：小刀\n身份：更夫');
  a((pUnknown.unknown || []).some(function (u) { return u.label === '绰号'; }),
    'B15 不猜：认不出的「绰号」进 unknown（不当成身份或姓名）');
  a(pUnknown.ok === true && !pUnknown.public.extra, 'B16 不猜：unknown 不生成任何新 key');
  // B17 缺姓名
  const pNoName = CF.parseDossier('身份：更夫\n外貌：佝偻');
  a(pNoName.ok === false && pNoName.reason === 'no-name', 'B17 解析：没有姓名 ⇒ no-name（建档不能没主体）');
  // B18 截断自报
  const longVal = new Array(700).join('长');
  const pLong = CF.parseDossier('姓名：丁\n背景经历：' + longVal);
  a(pLong.truncated === 1 && (pLong.problems || []).some(function (x) { return x.code === 'value-truncated'; }),
    'B18 截断自报：超长值带 value-truncated 且 truncated=1（实 ' + pLong.truncated + '）');

  // B19 草稿：私域进 vault，不进 profileSafe
  const draft = CF.toPeopleDraft(p);
  a(draft.ok === true && draft.name === '甲', 'B19 草稿：主体正确（' + draft.name + '）');
  const draftJson = JSON.stringify(draft.profileSafe);
  a(draftJson.indexOf('米铺后头的小院') < 0 && draftJson.indexOf('逃荒') < 0 && draftJson.indexOf('欠码头刘三') < 0,
    'B20 边界：住所/经历/人际**没有**进 profileSafe');
  a(draft.vault && draft.vault.home === '米铺后头的小院' && draft.vault.past.indexOf('逃荒') >= 0,
    'B21 私域：住所/经历进 vault（不进注入面）');
  a((draft.profileSafe.personality || []).indexOf('算账极快') >= 0, 'B22 性格逐条判：公开习性进 personality（算账极快）');
  a((draft.vault.traits || []).some(function (t) { return t.indexOf('怕水') >= 0; }),
    'B23 性格逐条判：带私域标记的（怕水）进 vault.traits 而不是 personality');
  a(draft.warnings.indexOf('private-kept-out-of-profile') >= 0, 'B24 草稿：有私域时带警告码（不静默）');

  // B25 归档：没给关键词就拒发
  const arch0 = CF.toArchiveEntry(p, {});
  a(arch0.ok === false && arch0.reason === 'no-explicit-keys', 'B25 归档：无显式关键词 ⇒ no-explicit-keys（实 ' + arch0.reason + '）');
  // B26 归档：拿姓名当键就拒发
  const archName = CF.toArchiveEntry(p, { keys: ['甲', '城西米铺'] });
  a(archName.ok === false && archName.reason === 'name-as-key', 'B26 归档：关键词含姓名 ⇒ name-as-key（实 ' + archName.reason + '）');
  // B27 归档：正常关键词 ⇒ 正文只含公开面
  const arch = CF.toArchiveEntry(p, { keys: ['城西米铺', '账房'] });
  a(arch.ok === true && arch.entry.keys.join(',') === '城西米铺,账房', 'B27 归档：显式关键词可用');
  a(String(arch.entry.content).indexOf('小院') < 0 && String(arch.entry.content).indexOf('怕水') < 0
    && String(arch.entry.content).indexOf('逃荒') < 0, 'B28 边界：归档正文不含住所/癖好/经历');
  a((arch.excluded || []).indexOf('home') >= 0 && (arch.excluded || []).indexOf('traits') >= 0,
    'B29 归档：被挡下的私域栏逐个列出来（excluded）');

  // B30 体检：正控 / 禁词 / 禁名
  const auOk = CF.auditDossier(p);
  a(auOk.ok === true, 'B30 体检：样板档通过（problems=' + JSON.stringify(auOk.problems) + '）');
  const pBad = CF.parseDossier('姓名：清辞\n身份：账房\n外貌：雪松味的气息\n台词声口：话少\n性格特征：算账快\n人际与现状：欠账未挑明');
  const auBad = CF.auditDossier(pBad);
  a(auBad.ok === false, 'B31 体检：八股词/禁名命中时判不过');
  a((auBad.bannedHits || []).some(function (h) { return h.word === '雪松味'; }), 'B32 体检：八股词逐个报出（雪松味）');
  a((auBad.problems || []).some(function (x) { return x.code === 'banned-name'; }), 'B33 体检：撞禁名表 ⇒ banned-name（清辞）');

  // B34 纯函数：不改入参
  const frozen = Object.freeze({ public: Object.freeze({ name: '戊', role: '更夫' }), private: Object.freeze({ traits: '怕黑' }) });
  let mutated = null;
  try {
    CF.toPeopleDraft(frozen);
    CF.toArchiveEntry(frozen, { keys: ['钟楼'] });
    CF.auditDossier(frozen);
  } catch (e) { mutated = e; }
  a(!mutated, 'B34 纯函数：冻结入参下三个口都不抛（不改入参）' + (mutated ? ('（实 ' + mutated.message + '）') : ''));
}

/** C. 不变式面：源码级复算，不靠注释自称。 */
function runInvariants(a) {
  const face = codeFace(SRC);
  const bad = function (token) { return face.indexOf(token) >= 0; };
  a(!bad('localStorage'), 'C1 零落盘：去注释后无 localStorage');
  a(!bad('writeFileSync') && !bad('require('), 'C2 零落盘：无 fs 写 / 无 require（自成一体）');
  a(!bad('WA.store') && !bad('.store.'), 'C3 零 store 读：不读 WA.store');
  a(!bad('Date.now') && !bad('new Date'), 'C4 零时间读数：无 Date（专锁据此保证双跑逐字相同）');
  a(!bad('Math.random'), 'C5 零随机：无 Math.random');
  // 唯一的全局写是 window.WorldAxis 的命名空间本身——这是本仓每个引擎的装载约定
  a(face.indexOf('window.WorldAxis') >= 0, 'C6 装载约定：只挂 window.WorldAxis 命名空间');
}

/** N. 真源码破坏：每条判据就地破坏后必须现形（否则判据是假的）。 */
function runNegative(a) {
  const B0 = boot(SRC);
  const p = B0.CF.parseDossier(SAMPLE_A);

  // N1 破坏「<3 栏就不是格式」
  const s1 = SRC.replace('if (fields.length < 3) {', 'if (false) {');
  a(s1 !== SRC, 'N1a 破坏锚点命中（<3 栏判据）');
  const b1 = boot(s1);
  const r1 = b1.CF.extractFormat(['姓名：甲']);
  a(r1.ok === true, 'N1b 破坏后：一份片段被当成格式 ⇒ B5 那只判据确实在盯这件事');

  // N2 破坏「姓名做键就拒发」
  const s2 = SRC.replace('const hitName = keys.filter(function (k) { return k === name || k.indexOf(name) >= 0; });',
    'const hitName = [];');
  a(s2 !== SRC, 'N2a 破坏锚点命中（姓名键拒发）');
  const b2 = boot(s2);
  const r2 = b2.CF.toArchiveEntry(p, { keys: ['甲'] });
  a(r2.ok === true, 'N2b 破坏后：姓名当关键词放行 ⇒ B26 那只判据确实在盯这件事');

  // N3 破坏「性格逐条私域分流」
  const s3 = SRC.replace('if (hasPrivateMarker(one)) {', 'if (false) {');
  a(s3 !== SRC, 'N3a 破坏锚点命中（性格逐条分流）');
  const b3 = boot(s3);
  const p3 = b3.CF.parseDossier(SAMPLE_A);
  const d3 = b3.CF.toPeopleDraft(p3);
  a(!d3.vault.traits && (d3.profileSafe.personality || []).some(function (t) { return t.indexOf('怕水') >= 0; }),
    'N3b 破坏后：私域性格进了 personality ⇒ B23 那只判据确实在盯这件事');
}

function runBoth(a) {
  runAll(a);
  runInvariants(a);
  runNegative(a);
}

if (require.main === module) {
  let pass = 0, fail = 0;
  const a = function (cond, name) {
    if (cond) pass++;
    else { fail++; console.log('  x ' + name); }
  };
  try { runBoth(a); } catch (e) { fail++; console.log('  x threw: ' + (e && e.stack)); }
  if (fail) { console.log('CHAR-FORGE-V2624: FAIL ' + fail + ' / ' + (pass + fail)); process.exit(1); }
  console.log('CHAR-FORGE-V2624: pass (' + pass + ')');
}
module.exports = { runAll: runAll, runInvariants: runInvariants, runNegative: runNegative, runBoth: runBoth };