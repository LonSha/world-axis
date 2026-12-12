#!/usr/bin/env node
/**
 * WorldAxis tests/wb-constraint-gate-v2655.js — 世界书候选层：十一条判据（v2.655.0 · V41 §2 第二批）
 *
 * ── 它治什么（缺口，现场实测）──────────────────────────────────────────────
 *  §2 第一批把「读没读到」拆成了八态。这一批要拆的是**读到了之后**那一段：
 *    · `loadCurrentEntries` 把 `content` trim 过再进缓存 ⇒ 「逐字」这件事在读数上不可能；
 *    · 位置字段（order / position / depth / role）读完就丢 ⇒ 「按宿主顺序投」无从校验；
 *    · 标题在没 comment 时回落到 keys 或正文前 40 字 ⇒ 身份与命中条件同形；
 *    · 条目一律平铺 ⇒ 作者写的确定事实、市井传闻、「这里我还没想好」的空白长得一样。
 *
 * ── 十一条判据（C1–C11），每条两向 ──────────────────────────────────────
 *   C1  worldbook-verbatim        投出去的正文与作者写的一字不差（不 trim 不折叠）
 *   C2  worldbook-never-facts     世界书条目永不落账（产品面零写口）
 *   C3  keys-not-identity         身份只来自 comment / character，keys 不认人
 *   C4  stale-as-absent           读期间聊天变了 ⇒ 本次结果不采用（不建索引、不投）
 *   C5  unknown-is-not-absent     「不认识这条」= null，与「它就是空的」= '' 分得开
 *   C6  claim-not-fact            claim 只进语气候选，正文不得混进事实区
 *   C7  veil-stays-empty          veiled 只出标题，正文一个字都不许投（禁止填空）
 *   C8  two-frame-min             两帧各有名字、空帧不出标题；别处不写第二份名字
 *   C9  position-fidelity         位置原样带出（缺就是 null），注入顺序 = 宿主顺序
 *   C10 source-two-kinds          只索引世界书；没书名的如实标 why，不并进兜底名
 *   C11 visibility-in-heading     标题里不出现正文截断、不出现声明标记
 *
 *  每条判据都有 A 段静态断言 + B 段行为断言（真跑真源码），D 段再把它**弄红一次** ——
 *  一条咬不动的判据等于没有判据（本仓 v2.2xx 起的老规矩）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

let pass = 0;
let fail = 0;
async function T(name, fn) {
  try { await fn(); pass += 1; }
  catch (e) { fail += 1; console.log('  ✗ ' + name + (e && e.message ? ' — ' + e.message : '')); }
}

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'engines', 'worldbook.js'), 'utf8');
const IDX_SRC = fs.readFileSync(path.join(ROOT, 'engines', 'wb-index.js'), 'utf8');
const CON_SRC = fs.readFileSync(path.join(ROOT, 'engines', 'wb-constraints.js'), 'utf8');
const BKS_SRC = fs.readFileSync(path.join(ROOT, 'engines', 'backstage.js'), 'utf8');
const RUN_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'run.js'), 'utf8');
const INDEX_SRC = fs.readFileSync(path.join(ROOT, 'index.js'), 'utf8');

const IMPORT_ANCHOR = "import('/scripts/world-info.js')";

/** 剥注释：判据只认代码，不认注释里引用旧写法的那几句话。 */
function stripComments(s) {
  return String(s).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
const SRC_CODE = stripComments(SRC);
const IDX_CODE = stripComments(IDX_SRC);
const CON_CODE = stripComments(CON_SRC);

function fnBody(src, name) {
  const re = new RegExp('function ' + name + '\\([^)]*\\) \\{([\\s\\S]*?)\\n  \\}');
  const m = re.exec(src);
  return m ? m[1] : '';
}
/** 只认**真正返回的 payload**（与 readstate 锁同一口径：注释里提旧句不算结论面）。 */
function payloadOf(src) {
  const a = src.indexOf('return `========== 已选世界书条目');
  if (a < 0) return null;
  const b = src.indexOf('`;', a);
  if (b < 0) return null;
  return src.slice(a, b);
}

// ── 十一条静态判据（源码形态）──────────────────────────────────────────────
const P = {
  /** C1 逐字：映射面不许对 content 做 trim，必须原样带出。 */
  verbatim: function (src) {
    const code = stripComments(src);
    if (/content:\s*String\(entry\.content \|\| ''\)\.trim\(\)/.test(code)) return false;
    return /content: entry\.content === null \|\| entry\.content === undefined \? '' : String\(entry\.content\)/.test(code);
  },
  /** C2 永不落账：世界书模块与两个新引擎都不许有账本写口。 */
  neverFacts: function (wb, idx, con) {
    const bad = /(WA\.store\.(transact|patch|save|write)\s*\(|WA\.ledger\.[a-zA-Z]+\s*\()/;
    if (bad.test(stripComments(idx)) || bad.test(stripComments(con))) return false;
    if (bad.test(stripComments(wb))) return false;
    const p = payloadOf(wb);
    return !!p && p.indexOf('（作者设定 · 非正文事实）') > 0;
  },
  /** C3 身份不许来自 keys。 */
  keysNotIdentity: function (src) {
    const body = fnBody(stripComments(src), 'getEntryTitle');
    if (!body) return false;
    if (/\.key\b/.test(body)) return false;
    return /comment/.test(body) && /character/.test(body) && /条目/.test(body);
  },
  /** C4 stale 是「不采用」，不是「读失败」。 */
  staleAsAbsent: function (src) {
    const code = stripComments(src);
    return /noteRead\(READ_STATUS\.STALE/.test(code) && /stale\.wbStatus = READ_STATUS\.STALE/.test(code)
      && code.indexOf('noteRead(READ_STATUS.STALE') < code.indexOf('stale.wbStatus');
  },
  /** C5 缺就是 null（不是 0 / 不是 ''），并且「不认识」与「空」分得开。 */
  unknownIsNotAbsent: function (src) {
    const code = stripComments(src);
    if (!/function pick\(v\) \{ return \(v === undefined \|\| v === null \|\| v === ''\) \? null : v; \}/.test(code)) return false;
    return /function verbatimOf\(id\) \{ const h = hit\(id\); return h \? h\.verbatim : null; \}/.test(code);
  },
  /** C6 claim 只进语气候选。 */
  claimNotFact: function (con, wb) {
    const c = stripComments(con);
    if (!/VOICES\.CLAIM\) out\.claim\.push\(entry\)/.test(c)) return false;
    return /语气候选/.test(stripComments(wb));
  },
  /** C7 veiled 只出标题（正文一个字都不投）。 */
  veilStaysEmpty: function (con, wb) {
    const c = stripComments(con);
    if (!/VOICES\.VEILED\) out\.veiled\.push\(entry\)/.test(c)) return false;
    const code = stripComments(wb);
    const at = code.indexOf('routed.veiled.map');
    if (at < 0) return false;
    const seg = code.slice(at, at + 200);
    return seg.indexOf('titleOf(entry)') > 0 && seg.indexOf('bodyOf(entry)') < 0;
  },
  /** C8 两帧各有名字、名字互不相同、未知帧不编名字。 */
  twoFrameMin: function (con) {
    const c = stripComments(con);
    const m = /const FRAMES = Object\.freeze\(\{ SETTING: '([^']*)', PROSE: '([^']*)' \}\)/.exec(c);
    if (!m) return false;
    if (!m[1] || !m[2] || m[1] === m[2]) return false;
    return /if \(k === 'setting'\) return FRAMES\.SETTING;/.test(c) && /return null;/.test(c);
  },
  /** C9 位置原样：四个字段都走 pick，且索引不排序。 */
  positionFidelity: function (src) {
    const c = stripComments(src);
    const m = /function positionOfEntry\(entry\)[\s\S]*?\n  \}/.exec(c);
    if (!m) return false;
    const body = m[0];
    const all = ['order', 'position', 'depth', 'role'].every(function (k) {
      return new RegExp(k + ': pick\\(e\\.' + k + '\\)').test(body);
    });
    return all && c.indexOf('.sort(') < 0;
  },
  /** C10 只索引世界书；没书名的如实标 why，不用兜底名。 */
  sourceTwoKinds: function (src) {
    const c = stripComments(src);
    if (!/SOURCE_KINDS = Object\.freeze\(\{ WORLDBOOK: 'worldbook' \}\)/.test(c)) return false;
    if (c.indexOf('未知世界书') >= 0) return false;
    return /worldRaw/.test(c) && /world-name-absent/.test(c);
  },
  /** C11 标题里不许有正文截断、不许带声明标记。 */
  visibilityInHeading: function (wb) {
    const code = stripComments(wb);
    if (/substring\(0, 40\)/.test(code)) return false;
    const body = fnBody(code, 'titleOf');
    return !!body && /stripMarker/.test(body) && /identityOf/.test(body);
  }
};

// ── 真源码装载（宿主那行导入换成桩，其余字节原样）───────────────────────
function fakeDisk() {
  const box = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(box, k) ? box[k] : null; },
    setItem: function (k, v) { box[k] = String(v); },
    removeItem: function (k) { delete box[k]; }
  };
}
function loadEngine(rel, srcOverride) {
  const src = srcOverride || fs.readFileSync(path.join(ROOT, rel), 'utf8');
  new Function('window', src)(global);
  return global.WorldAxis;
}
/**
 * 一案一份新实例：wb-index / wb-constraints 用给定源码装（可传变异样本），
 *   worldbook 走「宿主导入换桩」的原样源码。
 */
function boot(opts) {
  opts = opts || {};
  global.window = global;
  const WA = global.WorldAxis = {};
  WA.log = function () {};
  WA.registerModule = function () {};
  WA.clock = { now: function () { return 1700000000000; }, wallNow: function () { return 1700000000000; } };
  WA.mainWin = { localStorage: fakeDisk() };
  const branch = { id: 'b1' };
  WA.store = {
    currentBranchId: function () { return branch.id; },
    get: function () { return {}; },
    transact: function () { throw new Error('世界书模块不许写账（C2）'); },
    patch: function () { throw new Error('世界书模块不许写账（C2）'); }
  };
  WA.backstage = { getSettings: function () { return { worldbookTrigger: opts.trigger !== false }; } };
  loadEngine('engines/wb-index.js', opts.indexSrc);
  loadEngine('engines/wb-constraints.js', opts.constraintsSrc);
  const patched = SRC.replace(IMPORT_ANCHOR, 'Promise.resolve(__hostStub())');
  new Function('__hostStub', patched)(opts.host || function () { return {}; });
  return { WA: global.WorldAxis, WB: global.WorldAxis.worldbook, IDX: global.WorldAxis.wbIndex, CON: global.WorldAxis.wbConstraints, branch: branch };
}
const E = function (id, comment, content, extra) {
  return Object.assign({ world: 'W', uid: Number(String(id).split('::')[1]), id: id, comment: comment, content: content, key: comment ? [comment] : ['珞珈'] }, extra || {});
};

function mustRed(name, pred, mutated) {
  return T(name, function () {
    assert.strictEqual(pred(mutated), false, '变异样本没被判红 —— 该判据咬不动');
  });
}

async function runAll() {
  pass = 0;
  fail = 0;
  const WA0 = global.WorldAxis;
  try { await body(); }
  finally {
    // 锁跑完，世界回到它来时的样子（本仓 v2.274.0 口径）。
    if (WA0 === undefined) { try { delete global.WorldAxis; } catch (e) { global.WorldAxis = undefined; } }
    else { global.WorldAxis = WA0; }
  }
  console.log('\n' + (fail
    ? ('✗ 世界书候选层十一条判据：' + pass + ' 通过 / ' + fail + ' 失败')
    : ('✓ 世界书候选层十一条判据全绿：' + pass + ' 项')));
  if (fail) throw new Error('世界书候选层十一条判据 ' + fail + ' 项失败');
}

async function body() {
  // ── A 段：十一条静态判据 ────────────────────────────────────────────────
  await T('C1 worldbook-verbatim：映射面不 trim 原文', function () {
    assert.ok(P.verbatim(SRC), 'content 仍被 trim 过（或没有原样带出）');
  });
  await T('C2 worldbook-never-facts：三个模块都零账本写口，且声明面在', function () {
    assert.ok(P.neverFacts(SRC, IDX_SRC, CON_SRC), '出现账本写口，或声明面丢了');
  });
  await T('C3 keys-not-identity：getEntryTitle 不读 keys', function () {
    assert.ok(P.keysNotIdentity(SRC), 'getEntryTitle 仍在 keys / 正文上取名字');
  });
  await T('C4 stale-as-absent：stale 先留痕再抛出（不并成读失败）', function () {
    assert.ok(P.staleAsAbsent(SRC), 'stale 留痕与抛出顺序不对');
  });
  await T('C5 unknown-is-not-absent：pick 回 null，verbatimOf 回 null 不回空串', function () {
    assert.ok(P.unknownIsNotAbsent(IDX_SRC), '缺字段被补成了默认值');
  });
  await T('C6 claim-not-fact：claim 走语气候选道', function () {
    assert.ok(P.claimNotFact(CON_SRC, SRC), 'claim 没有单独的道，或 payload 里没有语气候选区');
  });
  await T('C7 veil-stays-empty：veiled 只出标题', function () {
    assert.ok(P.veilStaysEmpty(CON_SRC, SRC), 'veiled 的正文被投出去了');
  });
  await T('C8 two-frame-min：两帧各有名字且互不相同，未知帧不编名字', function () {
    assert.ok(P.twoFrameMin(CON_SRC), '帧名缺失 / 重名 / 未知帧兜底');
  });
  await T('C9 position-fidelity：四个位置字段都 pick，索引不排序', function () {
    assert.ok(P.positionFidelity(IDX_SRC), '位置字段被补默认值，或索引里出现了排序');
  });
  await T('C10 source-two-kinds：只索引世界书，没书名如实标 why', function () {
    assert.ok(P.sourceTwoKinds(IDX_SRC), '来源面混类，或用了「未知世界书」兜底');
  });
  await T('C11 visibility-in-heading：标题无正文截断、无声明标记', function () {
    assert.ok(P.visibilityInHeading(SRC), '标题仍在用正文截断，或没去掉声明标记');
  });

  // ── B 段：十一条行为（真跑真源码）──────────────────────────────────────
  await T('B1 逐字：首尾空白与段尾换行原样进 payload', async function () {
    const raw = '  灰港议会控制着北岸的码头。\n ';
    const A = boot({ host: function () { return { getSortedEntries: async function () { return [E('W::1', '灰港议会', raw)]; } }; } });
    A.WB.saveSelectedIds(['W::1']);
    const sec = await A.WB.buildPromptSection('灰港议会');
    assert.ok(sec.indexOf(raw) > 0, 'payload 里不是逐字原文（首尾空白 / 换行被吃掉）');
    assert.ok(sec.indexOf(raw.trim() + '】') < 0, '标题行里混进了正文');
  });
  await T('B2 永不落账：整段注入期间 store.transact / patch 零调用（调了就抛）', async function () {
    const A = boot({ host: function () { return { getSortedEntries: async function () { return [E('W::1', '灰港议会', '议会控制码头。')]; } }; } });
    A.WB.saveSelectedIds(['W::1']);
    const sec = await A.WB.buildPromptSection('灰港议会');
    assert.ok(sec.length > 0, '这一段本该有内容（否则下面的零调用是空的）');
    assert.strictEqual(A.WB.readState().detail.verbatim, 1, '索引没跟上（读数缺 verbatim）');
  });
  await T('B3 身份：没有 comment 的条目叫「条目 N」，不叫它的 keys', async function () {
    const A = boot({ host: function () { return { getSortedEntries: async function () { return [E('W::1', '', '珞珈推门进来。', { key: ['珞珈'] })]; } }; } });
    A.WB.saveSelectedIds(['W::1']);
    const sec = await A.WB.buildPromptSection('珞珈');
    assert.ok(sec.indexOf('【W / 条目 1】') > 0, '标题没有如实说「没有名字」');
    assert.ok(sec.indexOf('【W / 珞珈】') < 0, '标题仍然拿 keys 当名字');
  });
  await T('B4 stale：读期间换聊天 ⇒ 不投、不建索引、状态是 stale', async function () {
    let calls = 0;
    const A = boot({
      host: function () {
        return { getSortedEntries: async function () { calls += 1; A.branch.id = 'b2'; return [E('W::1', '灰港议会', '议会控制码头。')]; } };
      }
    });
    A.WB.saveSelectedIds(['W::1']);
    const sec = await A.WB.buildPromptSection('灰港议会');
    assert.strictEqual(sec, '', 'stale 的结果被投出去了');
    assert.strictEqual(A.WB.readState().status, 'stale');
    assert.strictEqual(calls, 1, '宿主被读了不止一次（判据前提不成立）');
    assert.strictEqual(A.IDX.stat().count, 0, 'stale 的结果被建成索引了（下一次就会被当成新的）');
  });
  await T('B5 未知 ≠ 没有：null 与空串分得开，缺位置就是 null 不是 0', function () {
    const A = boot();
    A.IDX.indexEntries([
      { id: 'a', world: 'W', content: '' },
      { id: 'b', world: 'W', content: 'x', order: 0 }
    ]);
    assert.strictEqual(A.IDX.verbatimOf('a'), '', '认识但为空的条目应当是空串');
    assert.strictEqual(A.IDX.verbatimOf('nope'), null, '不认识的条目必须是 null');
    assert.strictEqual(A.IDX.positionOf('nope'), null, '不认识的位置必须是 null');
    const pos = A.IDX.positionOf('a');
    assert.strictEqual(pos.order, null, '没给 order 就该是 null');
    assert.strictEqual(A.IDX.positionOf('b').order, 0, '给了 order:0 就是 0（0 与「没说」不是一件事）');
  });
  await T('B6 claim：正文不进事实区，只出现在语气候选，标题去掉声明标记', async function () {
    const A = boot({
      host: function () {
        return {
          getSortedEntries: async function () {
            return [
              E('W::1', '灰港议会', '议会控制着北岸码头。'),
              E('W::2', '[claim] 码头的传闻', '据说码头要换东家。', { key: ['码头'] })
            ];
          }
        };
      }
    });
    A.WB.saveSelectedIds(['W::1', 'W::2']);
    const sec = await A.WB.buildPromptSection('灰港议会 码头');
    assert.ok(sec.indexOf('【语气候选') > 0, '没有语气候选道');
    assert.ok(sec.indexOf('据说码头要换东家。') < 0, 'claim 的正文被当成事实投出去了');
    assert.ok(sec.indexOf('- W / 码头的传闻') > 0, 'claim 的标题没进候选道，或标记没去掉');
    assert.ok(sec.indexOf('[claim]') < 0, '声明标记漏进了 payload');
  });
  await T('B7 veiled：只出标题，正文一个字都不投', async function () {
    const A = boot({
      host: function () {
        return {
          getSortedEntries: async function () {
            return [E('W::1', '[veiled] 旧账的空白', '（待定：这里还没想好）', { key: ['旧账'] })];
          }
        };
      }
    });
    A.WB.saveSelectedIds(['W::1']);
    const sec = await A.WB.buildPromptSection('旧账');
    assert.ok(sec.indexOf('【此处是空白') > 0, '没有空白道');
    assert.ok(sec.indexOf('（待定：这里还没想好）') < 0, '空白条目被填了内容（禁止填空）');
    assert.ok(sec.indexOf('旧账的空白') > 0, '空白条目连标题都没留下 —— 那就等于「这条不存在」');
  });
  await T('B8 两帧：payload 里有设定帧名，正文帧名从同一个真源取', function () {
    const A = boot();
    assert.strictEqual(A.CON.frameOf('setting'), '设定帧');
    assert.strictEqual(A.CON.frameOf('prose'), '近期正文');
    assert.strictEqual(A.CON.frameOf('nope'), null, '未知帧必须回 null（不编名字）');
    const sec = payloadOf(SRC);
    assert.ok(sec.indexOf('（帧：${settingFrame}') > 0, 'payload 里没有帧名那一行');
  });
  await T('B9 位置：注入顺序 = 宿主顺序，previewActivation 带出 order/position', async function () {
    const list = [
      E('W::3', '第三', '丙。', { order: 30, position: 4 }),
      E('W::1', '第一', '甲。', { order: 10, position: 1 }),
      E('W::2', '第二', '乙。', { order: 20, position: 2 })
    ];
    const A = boot({ host: function () { return { getSortedEntries: async function () { return list; } }; } });
    A.WB.saveSelectedIds(['W::3', 'W::1', 'W::2']);
    const sec = await A.WB.buildPromptSection('第一 第二 第三');
    const rows = A.WB.previewActivation('x');
    assert.deepStrictEqual(rows.map(function (r) { return r.id; }), ['W::3', 'W::1', 'W::2'], '注入/预览顺序被重排了');
    assert.deepStrictEqual(rows.map(function (r) { return r.order; }), [30, 10, 20], 'order 没原样带出');
    assert.deepStrictEqual(rows.map(function (r) { return r.position; }), [4, 1, 2], 'position 没原样带出');
    assert.ok(sec.indexOf('【W / 第三】') < sec.indexOf('【W / 第一】'), 'payload 里顺序与宿主顺序不一致');
  });
  await T('B10 来源：没书名的条目如实标 why，不并进「未知世界书」', function () {
    const A = boot();
    A.IDX.indexEntries([
      { id: 'a', content: 'x' },
      { id: 'b', world: '真名书', content: 'y' }
    ]);
    const src = A.IDX.sourceOf('a');
    assert.strictEqual(src.world, '', '没书名就该是空（不是兜底名）');
    assert.strictEqual(src.why, 'world-name-absent', '缺书名必须带具名理由');
    const st = A.IDX.stat();
    assert.strictEqual(st.worldAbsent, 1, '缺书名的计数不对');
    assert.deepStrictEqual(Object.keys(st.byWorld), ['真名书'], '兜底名进了 byWorld');
    assert.strictEqual(A.IDX.sourceOf('b').kind, 'worldbook', '来源种类不是世界书');
  });
  await T('B11 标题：没有 comment 时不用正文截断冒充名字', async function () {
    const body100 = '珞珈推门进来的时候天已经黑了，她把伞靠在门边，抖了抖袖子上的水，说了一句谁也没听懂的话，然后坐下。';
    const A = boot({ host: function () { return { getSortedEntries: async function () { return [E('W::7', '', body100, { key: ['珞珈'] })]; } }; } });
    A.WB.saveSelectedIds(['W::7']);
    const sec = await A.WB.buildPromptSection('珞珈');
    assert.ok(sec.indexOf('【W / 条目 7】') > 0, '标题没有走「条目 N」');
    assert.ok(sec.indexOf('【W / ' + body100.slice(0, 40)) < 0, '正文截断进了标题');
  });

  // ── C 段：接线（新引擎真的挂上了，且只挂一处）───────────────────────────
  await T('C-1 装载面：index.js 与 run.js 的装载链都在 worldbook 之前挂上两个新引擎', function () {
    ['wb-index', 'wb-constraints'].forEach(function (n) {
      const tok = "'engines/" + n + ".js'";
      assert.strictEqual(INDEX_SRC.split(tok).length - 1, 1, 'index.js 里 ' + n + ' 不是恰一处');
      assert.strictEqual(RUN_SRC.split(tok).length - 1, 1, 'run.js 装载链里 ' + n + ' 不是恰一处');
      assert.ok(INDEX_SRC.indexOf(tok) < INDEX_SRC.indexOf("'engines/worldbook.js'"), n + ' 必须早于 worldbook 装载');
    });
  });
  await T('C-2 buildPromptSection 真的建索引并分道（不是只在源码里挂着）', async function () {
    const A = boot({
      host: function () {
        return { getSortedEntries: async function () { return [E('W::1', '灰港议会', '议会控制码头。'), E('W::2', '[claim] 传闻', '据说要换东家。', { key: ['传闻'] })]; } };
      }
    });
    A.WB.saveSelectedIds(['W::1', 'W::2']);
    await A.WB.buildPromptSection('灰港议会 传闻');
    const st = A.WB.readState();
    assert.strictEqual(st.status, 'ready');
    assert.strictEqual(st.detail.verbatim, 2, '索引条数与实际读到的不一致');
    assert.strictEqual(st.detail.claim, 1, '读数里没有 claim 的分道结果');
    assert.strictEqual(st.detail.unclassified, 1, '未声明的条目没有被单列（它不等于「没有声音」）');
  });
  await T('C-3 推演装配面：设定帧标签只在有内容时出现（空帧不出标题）', function () {
    const code = stripComments(BKS_SRC);
    assert.strictEqual(code.split("frameOf('setting')").length - 1, 1, '设定帧标签不是恰一处');
    const at = code.indexOf("frameOf('setting')");
    const seg = code.slice(at - 200, at);
    assert.ok(seg.indexOf('worldbookSection &&') > 0, '设定帧标签没有「有内容才出」的守卫');
  });

  // ── D 段：十一条负控制（每条都必须判红）───────────────────────────────
  await mustRed('D1 把 content 改回 trim ⇒ C1 现形', function (s) { return P.verbatim(s); },
    SRC.replace("content: entry.content === null || entry.content === undefined ? '' : String(entry.content),",
      "content: String(entry.content || '').trim(),"));
  await mustRed('D2 往新引擎里塞一个账本写口 ⇒ C2 现形', function (s) { return P.neverFacts(SRC, s, CON_SRC); },
    IDX_SRC.replace('    entries = next;', "    entries = next;\n    try { WA.store.transact(function () { return true; }); } catch (e) {}"));
  await mustRed('D3 把 keys 回落写回 getEntryTitle ⇒ C3 现形', function (s) { return P.keysNotIdentity(s); },
    SRC.replace('    const character = String(entry.character || \'\').trim();',
      "    const ks = Array.isArray(entry.key) ? entry.key.join('、') : '';\n    if (ks) return ks;\n    const character = String(entry.character || '').trim();"));
  await mustRed('D4 把 stale 并成读失败 ⇒ C4 现形', function (s) { return P.staleAsAbsent(s); },
    SRC.replace('noteRead(READ_STATUS.STALE', 'noteRead(READ_STATUS.READ_FAILED'));
  await mustRed('D5 让 pick 兜成 0 ⇒ C5 现形', function (s) { return P.unknownIsNotAbsent(s); },
    IDX_SRC.replace("return (v === undefined || v === null || v === '') ? null : v;", 'return v || 0;'));
  await mustRed('D6 把 claim 并进事实道 ⇒ C6 现形', function (s) { return P.claimNotFact(s, SRC); },
    CON_SRC.replace('else if (v === VOICES.CLAIM) out.claim.push(entry);', 'else if (v === VOICES.CLAIM) out.fact.push(entry);'));
  await mustRed('D7 让 veiled 也出正文 ⇒ C7 现形', function (s) { return P.veilStaysEmpty(CON_SRC, s); },
    SRC.replace('routed.veiled.map(entry => `- ${worldOf(entry)} / ${titleOf(entry)}`)',
      'routed.veiled.map(entry => `- ${worldOf(entry)} / ${titleOf(entry)}\n${bodyOf(entry)}`)'));
  await mustRed('D8 让两帧同名 ⇒ C8 现形', function (s) { return P.twoFrameMin(s); },
    CON_SRC.replace("const FRAMES = Object.freeze({ SETTING: '设定帧', PROSE: '近期正文' });",
      "const FRAMES = Object.freeze({ SETTING: '设定帧', PROSE: '设定帧' });"));
  await mustRed('D9 在索引里排一次序 ⇒ C9 现形', function (s) { return P.positionFidelity(s); },
    IDX_SRC.replace('    entries = next;', '    entries = new Map([...next].sort());'));
  await mustRed('D10 把没书名的兜回「未知世界书」⇒ C10 现形', function (s) { return P.sourceTwoKinds(s); },
    IDX_SRC.replace("if (!world) return Object.freeze({ kind: SOURCE_KINDS.WORLDBOOK, world: '', why: 'world-name-absent' });",
      "const world2 = world || '未知世界书';\n    if (!world2) return Object.freeze({ kind: SOURCE_KINDS.WORLDBOOK, world: '', why: 'world-name-absent' });"));
  await mustRed('D11 把正文截断写回标题 ⇒ C11 现形', function (s) { return P.visibilityInHeading(s); },
    SRC.replace('    return `条目 ${uid}`;', "    const c = String(entry.content || '').trim();\n    return c ? c.substring(0, 40) : `条目 ${uid}`;"));
}

if (require.main === module) {
  runAll().catch(function (e) {
    console.error(e && e.message ? e.message : e);
    process.exitCode = 1;
  });
}
module.exports = { runAll: runAll };
