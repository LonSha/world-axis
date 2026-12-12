'use strict';
/**
 * WorldAxis tests/wb-readstate-v2655.js (v2.655.0 / V41 §2 第一批) — 世界书读取状态机
 *
 * 锁什么：**「本轮没有世界书」是一个结论，不是一种沉默。**
 *   改造前 `buildPromptSection` 把四种情况都返回同一个空串 ——
 *     ① 当前聊天没选条目　② 选了但全被禁用　③ 本轮无条目通过触发　④ 读完抛错
 *   调用方（backstage 的推演）只能看「section 是不是空串」，于是「本来没有」与「没读到」
 *   在行为上完全一样。这正是本仓反复记档的「缺席 ≠ 拒收」，只是换了一层皮。
 *
 * 四段：
 *   A 源码形态：八态齐且互不重名 / 每个空出口各自留痕 / catch 不覆盖更准确的状态 /
 *     stale 判定的位置（读前捕 chatId、读后比对）/ 声明分级三条用法 / 导出面与冻结串同源。
 *   B 行为（切真源码执行）：六种出口逐条真跑 —— 状态互不相同，而空串仍然是空串。
 *   C 接线：backstage 不再拿 `hasSelection()` 当守卫（那正是「拿不到为什么」的成因）。
 *   D 负控制：七处变异各喂一个该被判红的样本。只有单向通过的判据等于没有判据。
 *
 * 为什么 B 段要替换一行 import：`loadCurrentEntries` 的唯一入口是宿主的
 *   `/scripts/world-info.js`，无头环境拿不到（真跑会如实抛错）。本锁把**那一行**换成
 *   一个注入的宿主桩，其余字节原样执行；锚点消失即红（D0）—— 因此不存在「抄一份逻辑」。
 *
 * 为什么只换 `WA.mainWin.localStorage`：worldbook.js 的四处存储读写全走 mainWin，
 *   不去动 `global.localStorage`（挂载点的快照/还原是按那个对象做的，换了它要还两次）。
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(BASE, 'engines/worldbook.js'), 'utf8');
const RUN_SRC = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const BKS = fs.readFileSync(path.join(BASE, 'engines/backstage.js'), 'utf8');
const IMPORT_ANCHOR = "import('/scripts/world-info.js')";

let pass = 0, fail = 0;
async function T(name, fn) {
  try { await fn(); pass++; }
  catch (e) { fail++; console.log('✗ ' + name + ' — ' + (e && e.message ? e.message : e)); }
}

// ── A 段工具：源码形态判据（纯函数，D 段拿它们咬变异） ──────────────────────
const EIGHT = ['IDLE', 'READY', 'NO_SELECTION', 'ALL_DISABLED', 'NO_ACTIVE', 'UNSUPPORTED', 'READ_FAILED', 'STALE'];
function statusOf(src) {
  const m = /const READ_STATUS = Object\.freeze\(\{([\s\S]*?)\n  \}\);/.exec(src);
  if (!m) return null;
  const out = {};
  const re = /([A-Z][A-Z_]+)\s*:\s*'([^']*)'/g;
  let x;
  while ((x = re.exec(m[1]))) out[x[1]] = x[2];
  return out;
}
function statusOk(src) {
  const s = statusOf(src);
  if (!s) return false;
  if (Object.keys(s).length !== 8) return false;
  if (!EIGHT.every(k => typeof s[k] === 'string')) return false;
  // 八态必须互不重名：两态同值 = 调用方又分不出来了（判据失效的形态之一）
  if (new Set(EIGHT.map(k => s[k])).size !== 8) return false;
  // 值就是键的 kebab 化：常量与字符串不许各写一套
  return EIGHT.every(k => s[k] === k.toLowerCase().replace(/_/g, '-'));
}
function exitRecorded(src, key) {
  const a = src.indexOf('noteRead(READ_STATUS.' + key);
  if (a < 0) return false;
  const b = src.indexOf("return '';", a);
  if (b < 0) return false;
  // 留痕必须紧贴这个出口（不许跨到别的出口的 return 上去）
  return b - a > 0 && b - a < 400;
}
const catchGuardOk = src =>
  /const prev = lastRead && lastRead\.status;[\s\S]{0,80}?if \(prev !== READ_STATUS\.STALE && prev !== READ_STATUS\.UNSUPPORTED\)/.test(src);
function staleOrderOk(src) {
  const iChat = src.indexOf('const chatAtStart = getChatId();');
  const iMod = src.indexOf('await getWorldInfoModule()');
  const iRead = src.indexOf('await module.getSortedEntries()');
  const iCmp = src.indexOf('getChatId() !== chatAtStart');
  // 读前捕、读后比：任一处挪位都意味着「读期间切了聊天」会被漏掉
  return iChat > 0 && iMod > iChat && iRead > iMod && iCmp > iRead;
}
const DECL_LINES = ['以正文为准', '不得当作已发生的事实', '不附带全知权'];
// 判据只认**真正返回的 payload**，不认注释：本文件头注里引用了旧句来说明「为什么改」，
//   把整份源码当结论面就等于「注释里提一句旧口径」也判红（判据的输入面必须与结论面同宽）。
function payloadOf(src) {
  const a = src.indexOf('return `========== 已选世界书条目');
  if (a < 0) return null;
  const b = src.indexOf('`;', a);
  if (b < 0) return null;
  return src.slice(a, b);
}
function declOk(src) {
  const p = payloadOf(src);
  if (!p) return false;
  if (p.indexOf('（作者设定 · 非正文事实）') < 0) return false;
  if (!DECL_LINES.every(x => p.indexOf(x) > 0)) return false;
  // 旧口径必须消失：把全部条目一次性升格成「事实」的那两句
  return p.indexOf('世界观事实与约束') < 0 && p.indexOf('后台推演必须遵守') < 0;
}
function frozenWbSeg(runSrc) {
  const m = /const FROZEN2800 = '([^']*)'/.exec(runSrc);
  if (!m) return null;
  return m[1].split('|').filter(s => s.indexOf('worldbook:') === 0)[0] || null;
}
function exportOk(src, runSrc) {
  const ex = /WA\.worldbook = \{([\s\S]*?)\n  \};/.exec(src);
  if (!ex) return false;
  const block = ex[1];
  const named = s => new RegExp('(^|[\\s,{])' + s + '(\\s*[,}]|\\s*:)').test(block);
  // v2.655.0 修判据：A6 的结论是「**有消费者的**新名字必须进契约面」，那判据就只该看有消费者的名字。
  //   `readState` 有真消费者（backstage._runInference 靠它区分四种空），所以它必须在冻结串里；
  //   `READ_STATUS` 是**内部枚举**（只有 engines/worldbook.js 自己用，外部零消费者），
  //   而冻结串是按「全仓真读到的 WA.<ns>.<mem>」生成的 ⇒ 它不在契约面是**正确**的，不是漏登记。
  //   上一版把「导出面有的都必须在冻结串里」当判据，等于逼着把一个内部枚举挂上承诺面
  //   —— 那正是 v2.620 撤 offstageLife.buildBlock 时判过的同一条错。
  if (!named('readState')) return false;
  const seg = frozenWbSeg(runSrc);
  if (!seg) return false;
  return seg.indexOf('readState') > 0;
}
function stripComments(s) {
  return String(s).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
const BKS_CODE = stripComments(BKS);

// ── B 段工具：真源码 + 一行宿主桩 ──────────────────────────────────────────
const ENTRIES = [
  { world: 'W', uid: 1, comment: '灰港议会', content: '灰港议会控制着北岸的码头。', key: ['灰港议会'], constant: false },
  { world: 'W', uid: 2, comment: '第七码头', content: '第七码头夜里有灯火。', key: ['第七码头'], constant: false },
  { world: 'W', uid: 3, comment: '旧账', content: '这条被作者禁用了。', key: ['码头'], disable: true }
];
function fakeDisk() {
  const box = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(box, k) ? box[k] : null; },
    setItem: function (k, v) { box[k] = String(v); },
    removeItem: function (k) { delete box[k]; },
    clear: function () { Object.keys(box).forEach(function (k) { delete box[k]; }); },
    get length() { return Object.keys(box).length; },
    key: function (i) { return Object.keys(box)[i] || null; }
  };
}
function boot(opts) {
  opts = opts || {};
  const state = { branch: 'b1', trigger: opts.trigger !== false, now: 1700000000000 };
  global.window = global;
  const WA = global.WorldAxis = global.WorldAxis || {};
  WA.log = function () {};
  WA.clock = { now: function () { return state.now; }, wallNow: function () { return state.now; } };
  WA.mainWin = { localStorage: fakeDisk() };
  WA.store = { currentBranchId: function () { return state.branch; }, get: function () { return {}; } };
  WA.backstage = { getSettings: function () { return { worldbookTrigger: state.trigger }; } };
  const host = opts.host || function () { return {}; };
  const patched = SRC.replace(IMPORT_ANCHOR, 'Promise.resolve(__hostStub())');
  new Function('__hostStub', patched)(host);
  return { WB: global.WorldAxis.worldbook, state: state };
}
const hostOk = function () { return { getSortedEntries: async function () { return ENTRIES; } }; };
const hostUnsupported = function () { return {}; };
const hostThrow = function () { throw new Error('宿主模块装载失败'); };

function mustRed(name, green, mutated) {
  return T(name, function () { assert.strictEqual(green(mutated), false, '变异样本没被判红 —— 该判据咬不动'); });
}

// 快照/还原：本锁要真装载 worldbook IIFE（每案一份新实例），必须重设 WA.mainWin /
//   store / backstage / worldbook。挂载点只替各锁还原 localStorage，不还原 WA 本身 ——
//   所以锁自己收尾（本仓 v2.274.0 的口径：锁跑完世界就该回到它来时的样子）。
function __snapWorld() {
  // 必须拿**真的那个** global.WorldAxis：写成 `global.WorldAxis || {}` 会在首次装载前
  //   得到一个孤儿对象，还原就写进了孤儿（实测症状：连跑两次后 worldbook 仍是 object）。
  const WA = global.WorldAxis = global.WorldAxis || {};
  return { WA: WA, keys: { mainWin: WA.mainWin, store: WA.store, backstage: WA.backstage, worldbook: WA.worldbook } };
}
function __restoreWorld(snap) {
  const WA = snap.WA;
  if (!WA) return;
  Object.keys(snap.keys).forEach(function (k) {
    if (snap.keys[k] === undefined) { try { delete WA[k]; } catch (e) {} }
    else { WA[k] = snap.keys[k]; }
  });
}

async function runAll() {
  pass = 0; fail = 0;   // 同进程复用（runLock 反复挂载）时计数不许累加
  const snap = __snapWorld();
  try { await __body(); }
  finally { __restoreWorld(snap); }
  console.log('\n' + (fail ? ('X 世界书读取状态机：' + pass + ' 通过 / ' + fail + ' 失败') : ('✓ 世界书读取状态机全绿：' + pass + ' 项')));
  if (fail) throw new Error('世界书读取状态机：' + fail + ' 项失败');
}

async function __body() {
  // ── A 段：源码形态 ──────────────────────────────────────────────────────
  await T('A0 import 锚点唯一（B 段替换的靶子；锚点漂移就没法切真源码）', function () {
    assert.strictEqual(SRC.split(IMPORT_ANCHOR).length - 1, 1, 'worldbook.js 里 ' + IMPORT_ANCHOR + ' 不唯一');
  });
  await T('A1 读取状态八态齐、值互不重名、值 = 键的 kebab 化', function () {
    const s = statusOf(SRC);
    assert.ok(s, '切不出 READ_STATUS 定义块');
    assert.deepStrictEqual(Object.keys(s).sort(), EIGHT.slice().sort(), '状态集合与八态不一致：' + JSON.stringify(s));
    assert.ok(statusOk(SRC), '八态不合法（重名或值不匹配）');
  });
  await T('A2 三种「空」各自留痕，且留痕紧贴自己的 return 空串', function () {
    ['NO_SELECTION', 'ALL_DISABLED', 'NO_ACTIVE'].forEach(function (k) {
      assert.ok(exitRecorded(SRC, k), k + ' 没有在自己的空出口处留痕');
    });
  });
  await T('A3 catch 不覆盖更准确的状态（stale / unsupported 不许被改写成读失败）', function () {
    assert.ok(catchGuardOk(SRC), 'catch 里缺 prev 守卫');
  });
  await T('A4 stale 判定位置：读前捕 chatId → 取模块 → 读条目 → 比对', function () {
    assert.ok(staleOrderOk(SRC), 'stale 判定的四处锚点顺序不对');
  });
  await T('A5 声明分级：标题 + 三条用法齐，旧口径（事实与约束 / 必须遵守）已消失', function () {
    assert.ok(declOk(SRC), '声明文本不满足分级口径');
  });
  await T('A6 导出面与冻结串同源（readState / READ_STATUS 两处都在）', function () {
    assert.ok(exportOk(SRC, RUN_SRC), '导出面与 FROZEN2800 不一致');
  });

  // ── B 段：六种出口逐条真跑 ─────────────────────────────────────────────
  await T('B1 初态 idle：还没读过 ≠ 没有条目，读数对象冻结', function () {
    const A = boot();
    const st = A.WB.readState();
    assert.strictEqual(st.status, 'idle');
    assert.strictEqual(st.at, 0, '未读过时 at 应为 0（不是「现在」）');
    assert.ok(Object.isFrozen(st), '读数对象必须冻结（读数不得被调用方改写）');
  });
  await T('B2 没选条目 ⇒ no-selection + 空串 + 具名理由 + at 走时钟', async function () {
    const A = boot({ host: hostOk });
    const sec = await A.WB.buildPromptSection('灰港议会来了');
    assert.strictEqual(sec, '', '空出口仍然是空串（不因为有了读数就往 payload 里塞话）');
    const st = A.WB.readState();
    assert.strictEqual(st.status, 'no-selection');
    assert.ok(st.reason.indexOf('未选择') >= 0, '理由要能读懂：' + st.reason);
    assert.strictEqual(st.at, 1700000000000, 'at 走 clock.now（可复算）');
  });
  await T('B3 选了但全禁用 ⇒ all-disabled（不是 no-selection）', async function () {
    const A = boot({ host: hostOk });
    A.WB.saveSelectedIds(['W::3']);
    const sec = await A.WB.buildPromptSection('码头');
    assert.strictEqual(sec, '');
    const st = A.WB.readState();
    assert.strictEqual(st.status, 'all-disabled');
    assert.strictEqual(st.detail && st.detail.selected, 1, 'detail 要带上「选了几条」，否则没法自查');
  });
  await T('B4 触发开启但本轮无命中 ⇒ no-active + pool 读数', async function () {
    const A = boot({ host: hostOk });
    A.WB.saveSelectedIds(['W::1']);
    const sec = await A.WB.buildPromptSection('完全无关的一段话');
    assert.strictEqual(sec, '');
    const st = A.WB.readState();
    assert.strictEqual(st.status, 'no-active');
    assert.strictEqual(st.detail && st.detail.pool, 1);
  });
  await T('B5 命中 ⇒ ready：段内有分级声明、没命中的条目不得混进来', async function () {
    const A = boot({ host: hostOk });
    A.WB.saveSelectedIds(['W::1', 'W::2']);
    const sec = await A.WB.buildPromptSection('灰港议会来收税了');
    assert.ok(sec.indexOf('（作者设定 · 非正文事实）') > 0, '缺分级标题');
    DECL_LINES.forEach(function (x) { assert.ok(sec.indexOf(x) > 0, 'payload 缺用法：' + x); });
    assert.ok(sec.indexOf('W / 灰港议会') > 0, '命中的条目没进段');
    assert.ok(sec.indexOf('W / 第七码头') < 0, '没命中的条目混进来了（触发判定被绕过）');
    const st = A.WB.readState();
    assert.strictEqual(st.status, 'ready');
    assert.strictEqual(st.detail.injected, 1);
    assert.strictEqual(st.detail.pool, 2);
    assert.strictEqual(st.detail.trigger, true);
  });
  await T('B6 宿主无 getSortedEntries ⇒ unsupported（环境，不是读失败）', async function () {
    const A = boot({ host: hostUnsupported });
    A.WB.saveSelectedIds(['W::1']);
    const sec = await A.WB.buildPromptSection('灰港议会');
    assert.strictEqual(sec, '');
    const st = A.WB.readState();
    assert.strictEqual(st.status, 'unsupported', '被 catch 改写成 ' + st.status + ' 了');
    assert.ok(st.reason.indexOf('不支持') >= 0, '理由要是人话：' + st.reason);
  });
  await T('B7 读完抛错 ⇒ read-failed（真错误，带原因）', async function () {
    const A = boot({ host: hostThrow });
    A.WB.saveSelectedIds(['W::1']);
    const sec = await A.WB.buildPromptSection('灰港议会');
    assert.strictEqual(sec, '');
    const st = A.WB.readState();
    assert.strictEqual(st.status, 'read-failed');
    assert.ok(st.reason.indexOf('宿主模块装载失败') > 0, '真错误的原因必须留下：' + st.reason);
  });
  await T('B8 读期间切了聊天 ⇒ stale，结果不得采用（哪怕条目命中）', async function () {
    const holder = {};
    const A = boot({
      host: function () {
        return {
          getSortedEntries: async function () {
            holder.A.state.branch = 'b2';  // 读的中途切聊天
            return ENTRIES;
          }
        };
      }
    });
    holder.A = A;
    A.WB.saveSelectedIds(['W::1']);
    const sec = await A.WB.buildPromptSection('灰港议会');
    assert.strictEqual(sec, '', '旧聊天的条目被投进了新聊天');
    const st = A.WB.readState();
    assert.strictEqual(st.status, 'stale', 'stale 被改写成 ' + st.status + ' 了');
    assert.ok(st.reason.indexOf('聊天') > 0, '理由要说明是聊天变了：' + st.reason);
  });
  await T('B9 触发关闭 ⇒ 已选条目全量注入，仍是 ready（不是 no-active）', async function () {
    const A = boot({ host: hostOk, trigger: false });
    A.WB.saveSelectedIds(['W::1', 'W::2']);
    const sec = await A.WB.buildPromptSection('完全无关的一段话');
    assert.ok(sec.indexOf('W / 灰港议会') > 0 && sec.indexOf('W / 第七码头') > 0, '关触发时应全量');
    const st = A.WB.readState();
    assert.strictEqual(st.status, 'ready');
    assert.strictEqual(st.detail.injected, 2);
    assert.strictEqual(st.detail.trigger, false);
  });
  await T('B10 六种出口的状态两两不同（这是本节的全部意义）', async function () {
    const seen = [];
    let A = boot({ host: hostOk });
    await A.WB.buildPromptSection('x'); seen.push(A.WB.readState().status);

    A = boot({ host: hostOk }); A.WB.saveSelectedIds(['W::3']);
    await A.WB.buildPromptSection('码头'); seen.push(A.WB.readState().status);

    A = boot({ host: hostOk }); A.WB.saveSelectedIds(['W::1']);
    await A.WB.buildPromptSection('完全无关'); seen.push(A.WB.readState().status);

    A = boot({ host: hostUnsupported }); A.WB.saveSelectedIds(['W::1']);
    await A.WB.buildPromptSection('x'); seen.push(A.WB.readState().status);

    A = boot({ host: hostThrow }); A.WB.saveSelectedIds(['W::1']);
    await A.WB.buildPromptSection('x'); seen.push(A.WB.readState().status);

    const holder = {};
    A = boot({ host: function () { return { getSortedEntries: async function () { holder.A.state.branch = 'b9'; return ENTRIES; } }; } });
    holder.A = A; A.WB.saveSelectedIds(['W::1']);
    await A.WB.buildPromptSection('灰港议会'); seen.push(A.WB.readState().status);

    assert.strictEqual(new Set(seen).size, 6, '有状态塌成同一个值了：' + seen.join(' / '));
  });

  // ── C 段：接线 ────────────────────────────────────────────────────────
  await T('C1 backstage 不再用 hasSelection 当守卫（剥注释后零引用）', function () {
    assert.ok(BKS_CODE.indexOf('hasSelection') < 0, 'backstage 仍在用 hasSelection 当守卫');
  });
  await T('C2 backstage 真调 buildPromptSection，并读 readState()', function () {
    assert.ok(/await WA\.worldbook\.buildPromptSection\(/.test(BKS_CODE), '没调组装面');
    assert.ok(/WA\.worldbook\.readState\(\)/.test(BKS_CODE), '没读读数面');
  });
  await T('C3 非 ready / 非 idle 的状态必须进日志（不许静默）', function () {
    assert.ok(/wbRead\.status !== 'ready'/.test(BKS_CODE), 'ready 与 idle 之外没有分支');
    assert.ok(/世界书本轮未注入/.test(BKS_CODE) && /wbRead\.reason/.test(BKS_CODE), '日志里没有理由');
  });

  // ── D 段：负控制 ──────────────────────────────────────────────────────
  await mustRed('D1 八态少一态必须判红', statusOk,
    SRC.replace(/    NO_ACTIVE: 'no-active',[^\n]*\n/, ''));
  await mustRed('D2 两态同值必须判红', statusOk,
    SRC.replace("NO_ACTIVE: 'no-active'", "NO_ACTIVE: 'no-selection'"));
  await mustRed('D3 某个空出口不留痕必须判红', function (src) { return exitRecorded(src, 'NO_ACTIVE'); },
    SRC.replace(/noteRead\(READ_STATUS\.NO_ACTIVE,[^\n]*\n/, ''));
  await mustRed('D4 catch 去掉 prev 守卫必须判红', catchGuardOk,
    SRC.replace('prev !== READ_STATUS.STALE && prev !== READ_STATUS.UNSUPPORTED', 'true'));
  await mustRed('D5 不做读后比对必须判红', staleOrderOk,
    SRC.replace('getChatId() !== chatAtStart', 'false'));
  await mustRed('D6 删掉一条用法必须判红', declOk,
    SRC.replace(/\n· 这些条目不附带全知权[^\n]*/, ''));
  await mustRed('D7 旧口径（设定 = 事实）回潮必须判红', declOk,
    SRC.replace('（作者设定 · 非正文事实）', '（以下内容是当前聊天的世界观事实与约束）'));
  await mustRed('D8 导出面漏一名必须判红', function (src) { return exportOk(src, RUN_SRC); },
    SRC.replace('    readState, READ_STATUS,\n', ''));
}

if (require.main === module) {
  runAll().catch(function (e) {
    console.error(e && e.message ? e.message : e);
    process.exitCode = 1;
  });
}
module.exports = { runAll: runAll };
