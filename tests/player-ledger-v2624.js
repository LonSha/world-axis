// WorldAxis tests/player-ledger-v2624.js (v2.624.0) — 玩家簿子跨簿翻阅器专锁（MY-1）
//
// 锁的是什么：`engines/player-ledger.js` 把 V35/V36 的 32 本玩家簿子合成一条时间线，
//   并把删除**转发**给各簿自己的 remove()。这条线上有五个必须钉住的边界
//   （每一条都对应本仓已付过代价的形态）：
//     ① 不建第二真源 —— 册数/标签/批次只从 WA.playerDeck.books() 取；本文件不写死清单。
//     ② 零 store 写 —— 全文没有 transact；删除转发，落盘走各簿自己的写路径。
//     ③ 不猜正文 —— text/content/what/note/body 都没有 ⇒ 跳过该行（不拿 id/at 冒充）。
//     ④ 不改写回执 —— remove 的 reason 原样返回（no-such-todo 不许被翻成「删除失败」）。
//     ⑤ 不崩、不静默 —— deck 缺席 ⇒ engine-absent；某本读失败 ⇒ 进 failed 并如实报。
//
// 五段（与 char-forge-v2624 同形）：
//   A 导出面与装载面 —— 四个成员齐全、可独立装载、源码级不变式（零落盘/零时间/零随机）
//   B 行为面        —— 用桩真跑：排序 / 过滤 / 分页 / 跳过无正文 / 转发删除 / 三种拒收
//   C 清单同源面    —— deck 的 32 个 key 与 ACCESS 适配表**双向相等**，且每本真有 list/remove
//   D 页面段        —— 缺注入即如实报（不静默降级）、条目与删除按钮上屏、正文转义
//   N 真源码破坏    —— 三条核心判据就地破坏后必须现形，否则判据本身是假的
//
// 纪律：本文件不落任何持久痕迹、不写 localStorage、不留临时文件（N 段的破坏只发生在字符串上）。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const REL = 'engines/player-ledger.js';
const PAGE_REL = 'ui/pages/journal-ledger-page.js';

/** 去掉注释但保留字符串：判「源码里有没有某个调用」必须在这个面上取。 */
function codeFace(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  let mode = null;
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

function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

/** 在一个干净的全局面里装一次模块（每次独立，互不污染）。 */
function boot(src, seed) {
  const g = {};
  g.window = g;
  g.console = { log: function () {} };
  const regs = [];
  g.WorldAxis = { registerModule: function (rel, meta) { regs.push({ rel: rel, meta: meta }); } };
  if (seed) {
    Object.keys(seed).forEach(function (k) {
      if (k === 'registerModule') return;
      g.WorldAxis[k] = seed[k];
    });
  }
  new Function('window', 'global', 'console', src)(g, g, g.console);
  return { L: g.WorldAxis.playerLedger, WA: g.WorldAxis, regs: regs };
}

// ── B 段用的桩：三本形状不同的簿子（含 playerKnowledge 这个形状特例）──────────
function makeStub() {
  const store = {
    playerTodo: [
      { id: 't1', at: 100, text: '回程前买药', done: false },
      { id: 't2', at: 300, text: '给张掌柜还伞', done: true }
    ],
    playerClue: [
      { id: 'c1', at: 200, text: '东家袖口的墨', about: '张掌柜', solved: false }
    ],
    playerKnowledge: {
      rows: [{ id: 'k1', at: 250, text: '怕黑', who: '李三', about: '软肋' }]
    }
  };
  const deck = {
    books: function () {
      return [
        { key: 'playerTodo', label: '待办', batch: 'V35' },
        { key: 'playerClue', label: '线索', batch: 'V35' },
        { key: 'playerKnowledge', label: '了解', batch: 'OLD' }
      ];
    }
  };
  function listOf(key, o) {
    const rows = (store[key] || []).slice();
    rows.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    const cap = Math.max(1, Math.min(200, Number((o && o.limit)) || 20));
    return { ok: true, rows: rows.slice(0, cap), total: rows.length, shapeOk: true };
  }
  const stub = {
    playerDeck: deck,
    playerTodo: {
      list: function (o) { return listOf('playerTodo', o); },
      remove: function (id) {
        const i = store.playerTodo.findIndex(function (x) { return x.id === id; });
        if (i < 0) return { ok: false, reason: 'no-such-todo' };
        store.playerTodo.splice(i, 1);
        return { ok: true, id: id };
      }
    },
    playerClue: {
      list: function (o) { return listOf('playerClue', o); },
      remove: function (id) {
        const i = store.playerClue.findIndex(function (x) { return x.id === id; });
        if (i < 0) return { ok: false, reason: 'no-such-clue' };
        store.playerClue.splice(i, 1);
        return { ok: true, id: id };
      }
    },
    playerKnowledge: {
      view: function () {
        const rows = store.playerKnowledge.rows.slice();
        return { ok: true, total: rows.length, rows: rows, count: rows.length };
      },
      forget: function (spec) {
        const id = (spec && spec.id) || '';
        const i = store.playerKnowledge.rows.findIndex(function (x) { return x.id === id; });
        if (i < 0) return { ok: false, reason: 'unknown-entry' };
        store.playerKnowledge.rows.splice(i, 1);
        return { ok: true, id: id };
      }
    }
  };
  return { stub: stub, store: store };
}

/** 转义桩（与 ui/journal.js 的同义；D8 只验 < 被转义）。 */
function escStub(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '"', "'": '&#39;' }[c]);
  });
}

// ═══════════ A 导出面与装载面 ═══════════
function runA(a) {
  const SRC = read(REL);
  const CODE = codeFace(SRC);
  const r = boot(SRC, null);
  const L = r.L;
  a(!!L, 'A1 装载后 WA.playerLedger 存在');
  ['VERSION', 'stats', 'entries', 'remove'].forEach(function (k) {
    a(L && k in L, 'A2 导出面含 ' + k);
  });
  a(Object.keys(L || {}).length === 4, 'A3 导出面恰 4 项（实 ' + Object.keys(L || {}).length + '）');
  a(r.regs.length === 1 && r.regs[0].rel === REL, 'A4 自报装载登记一次且路径正确');
  a(r.regs[0].meta.kind === 'engine', 'A5 登记 kind=engine');
  // 源码级不变式（去注释面）
  a(CODE.indexOf('transact') < 0, 'A6 零 store 写（无 transact）');
  a(CODE.indexOf('localStorage') < 0, 'A7 零 localStorage');
  a(!/\bDate\.now\s*\(/.test(CODE), 'A8 零裸调 Date.now()');
  a(CODE.indexOf('Math.random') < 0, 'A9 零 Math.random');
  a(CODE.indexOf('__settingsRegs') < 0, 'A10 不注册设置面（阅读器不造开关）');
  a(/TEXT_KEYS\s*=\s*\[/.test(SRC), 'A11 TEXT_KEYS 声明在');
  a(/EXTRA_KEYS\s*=\s*\[/.test(SRC), 'A12 EXTRA_KEYS 声明在');
}

// ═══════════ B 行为面（桩真跑）═══════════
function runB(a) {
  const SRC = read(REL);
  const mk = makeStub();
  const r = boot(SRC, mk.stub);
  const L = r.L;

  const st = L.stats();
  a(st.ok === true, 'B1 stats ok');
  a(st.total === 4, 'B2 stats.total = 4（实 ' + st.total + '）');
  a(st.filled === 3, 'B3 stats.filled = 3（实 ' + st.filled + '）');
  a(st.rows.length === 3 && st.rows.every(function (x) { return x.reason === ''; }), 'B4 三本均无读失败');

  const e = L.entries({});
  a(e.ok === true, 'B5 entries ok');
  a(e.total === 4, 'B6 entries.total = 4（实 ' + e.total + '）');
  const ats = e.rows.map(function (x) { return x.at; });
  a(JSON.stringify(ats) === JSON.stringify([300, 250, 200, 100]), 'B7 按 at 倒序（实 ' + ats.join(',') + '）');
  a(e.rows.every(function (x) { return x.book && x.label && x.id && x.text; }), 'B8 每行有四要素');
  const kRow = e.rows.filter(function (x) { return x.book === 'playerKnowledge'; })[0];
  a(!!kRow && kRow.text === '怕黑', 'B9 形状特例（playerKnowledge）经 view() 进来');
  a(!!kRow && kRow.extra.who === '李三' && kRow.extra.about === '软肋', 'B10 侧栏 who/about 原样搬');

  const onlyTodo = L.entries({ book: 'playerTodo' });
  a(onlyTodo.total === 2, 'B11 book 过滤生效（实 ' + onlyTodo.total + '）');
  const onlyOld = L.entries({ batch: 'OLD' });
  a(onlyOld.total === 1 && onlyOld.rows[0].book === 'playerKnowledge', 'B12 batch 过滤生效');

  const p1 = L.entries({ limit: 2 });
  a(p1.rows.length === 2 && p1.total === 4, 'B13 limit 只截行、total 仍是全量');
  const p2 = L.entries({ limit: 2, offset: 2 });
  a(p2.rows.length === 2 && p2.rows[0].at === 200, 'B14 offset 分页正确（实 ' + (p2.rows[0] || {}).at + '）');

  // 无正文的行必须被跳过（不拿 id/at 冒充）
  mk.store.playerTodo.push({ id: 't3', at: 400, done: false });
  const e2 = L.entries({});
  a(e2.total === 4, 'B15 无正文的行被跳过（实 total ' + e2.total + '）');

  const del1 = L.remove('playerTodo', 't1');
  a(del1.ok === true && del1.book === 'playerTodo', 'B16 remove 转发成功');
  a(mk.store.playerTodo.every(function (x) { return x.id !== 't1'; }), 'B17 删除真落到簿子里');
  // ⚠ 口径差异（本条就是用来钉住它的）：stats.total 数的是**簿子里有几条**
  //   （各簿 list() 的 total，含 B15 塞进去的那条无正文记录），
  //   而 entries.total 数的是**能上屏的行**（已滤掉无正文）。两者不必相等。
  //   t1 删掉后：todo 2（t2 + 无正文的 t3）+ clue 1 + knowledge 1 = 4。
  a(L.stats().total === 4, 'B18 删后 stats.total = 4（簿内条数，含无正文行；实 ' + L.stats().total + '）');

  const del2 = L.remove('playerTodo', 'nope');
  a(del2.ok === false && del2.reason === 'no-such-todo', 'B19 不存在的条目：reason 原样（实 ' + del2.reason + '）');
  const del3 = L.remove('noSuchBook', 'x');
  a(del3.ok === false && del3.reason === 'unknown-book', 'B20 未知簿子：unknown-book');
  const del4 = L.remove('playerTodo', '');
  a(del4.ok === false && del4.reason === 'missing-id', 'B21 空 id：missing-id');
  const del5 = L.remove('playerKnowledge', 'k1');
  a(del5.ok === true, 'B22 形状特例的删走 forget()');

  const r1 = JSON.stringify(L.entries({}));
  const r2 = JSON.stringify(L.entries({}));
  a(r1 === r2, 'B23 连调两次结果一致（纯读）');

  // B' 缺席与失败
  const r0 = boot(SRC, {});
  a(r0.L.stats().ok === false && r0.L.stats().reason === 'engine-absent', 'B24 deck 缺席 ⇒ stats engine-absent');
  a(r0.L.entries({}).ok === false && r0.L.entries({}).reason === 'engine-absent', 'B25 deck 缺席 ⇒ entries engine-absent');

  const stub2 = {
    playerDeck: { books: function () { return [{ key: 'playerTodo', label: '待办', batch: 'V35' }, { key: 'playerClue', label: '线索', batch: 'V35' }]; } },
    playerTodo: { list: function () { throw new Error('boom'); }, remove: function () { return { ok: true }; } },
    playerClue: { list: function () { return { ok: true, rows: [{ id: 'c1', at: 1, text: '好行' }], total: 1 }; }, remove: function () { return { ok: true }; } }
  };
  const r3 = boot(SRC, stub2);
  const e3 = r3.L.entries({});
  a(e3.ok === true, 'B26 一本读抛不拖垮整张台账');
  a(e3.failed.length === 1 && e3.failed[0].book === 'playerTodo' && e3.failed[0].reason === 'threw', 'B27 读抛的那本进 failed[threw]');
  a(e3.total === 1 && e3.rows[0].book === 'playerClue', 'B28 其余照常返回');
}

// ═══════════ C 清单同源面 ═══════════
function runC(a) {
  const SRC = read(REL);
  const deckSrc = read('engines/player-deck.js');
  const books = [];
  const re = /\{ key: '([A-Za-z]+)', label: '([^']+)', batch: '([A-Za-z0-9]+)' \}/g;
  let m;
  while ((m = re.exec(deckSrc)) !== null) books.push({ key: m[1], label: m[2], batch: m[3] });
  a(books.length === 32, 'C1 deck BOOKS 读到 32 本（实 ' + books.length + '）');

  const accKeys = [];
  const reAcc = /^\s{4}(player[A-Z][A-Za-z]*):\s*\{/gm;
  while ((m = reAcc.exec(SRC)) !== null) accKeys.push(m[1]);
  a(accKeys.length === 32, 'C2 ACCESS 表 32 行（实 ' + accKeys.length + '）');
  const deckKeys = books.map(function (b) { return b.key; }).sort();
  const sorted = accKeys.slice().sort();
  const missing = deckKeys.filter(function (k) { return sorted.indexOf(k) < 0; });
  const extra = sorted.filter(function (k) { return deckKeys.indexOf(k) < 0; });
  a(missing.length === 0, 'C3 deck 有而适配表缺（no-adapter 风险）: ' + (missing.join(',') || '无'));
  a(extra.length === 0, 'C4 适配表有而 deck 无（死适配）: ' + (extra.join(',') || '无'));

  const kebab = function (k) { return 'engines/' + k.replace(/([A-Z])/g, function (c) { return '-' + c.toLowerCase(); }) + '.js'; };
  const bad = [];
  books.forEach(function (b) {
    const rel = kebab(b.key);
    if (!fs.existsSync(path.join(BASE, rel))) { bad.push(b.key + '(缺文件)'); return; }
    const s = codeFace(read(rel));
    if (b.key === 'playerKnowledge') {
      if (!/forget\s*:/.test(s) || !/view\s*:/.test(s)) bad.push(b.key + '(缺 forget/view)');
      return;
    }
    if (!/\blist\s*:/.test(s)) bad.push(b.key + '(缺 list)');
    if (!/\bremove\s*:/.test(s)) bad.push(b.key + '(缺 remove)');
  });
  a(bad.length === 0, 'C5 每本簿子真有被转发的口: ' + (bad.join(',') || '无'));
}

// ═══════════ D 页面段（缺注入即如实报，不静默降级）═══════════
function runD(a) {
  const SRC = read(REL);
  const PAGE_SRC = read(PAGE_REL);
  const g = {};
  g.window = g;
  g.console = { log: function () {} };
  g.WorldAxis = { registerModule: function () {} };
  new Function('window', 'global', 'console', PAGE_SRC)(g, g, g.console);
  const P = g.WorldAxis.journalLedgerPage;
  a(!!P && typeof P.page === 'function', 'D1 页面导出 page');
  const de = P.page({}, null);
  a(typeof de === 'string' && de.includes('「我的」暂时打不开') && !/缺注入|esc\/sec/.test(de), 'D2 缺注入 ⇒ 可见降级行（不是空串）');

  const ctx = {
    esc: escStub,
    sec: function (t, i, e) { return '<section><h3>' + t + '</h3>' + i + (e || '') + '</section>'; },
    empty: function (t) { return '<div>' + t + '</div>'; }
  };
  const noEng = P.page({}, ctx);
  a(noEng.includes('暂时读不到你的簿子') && !/\.js|你还没记下什么/.test(noEng), 'D3 引擎缺席 ⇒ 区分加载失败和空簿子');

  const mk = makeStub();
  const r = boot(SRC, mk.stub);
  g.WorldAxis = Object.assign(g.WorldAxis, r.WA);
  const html = P.page({}, ctx);
  a(html.indexOf('我的簿子') >= 0, 'D4 抬头在');
  a(html.indexOf('回程前买药') >= 0, 'D5 条目正文上屏');
  a(html.indexOf('data-pl="playerTodo|t1"') >= 0, 'D6 条目带删除按钮（data-pl=簿|id）');
  a(html.indexOf('共 4 条') >= 0, 'D7 总条数上屏');
  mk.store.playerClue.push({ id: 'c9', at: 999, text: '<img onerror=x>', about: 'a' });
  const html2 = P.page({}, ctx);
  a(html2.indexOf('<img onerror') < 0 && html2.indexOf('&lt;img') >= 0, 'D8 正文被转义');
}

// ═══════════ N 真源码破坏（判据必须现形）═══════════
function runN(a) {
  const SRC = read(REL);

  // N1：破坏「跳过无正文的行」⇒ B15 的判据必须为假
  const anchor1 = 'if (!text) return;                  // 没正文 ⇒ 不显示（不用 id/at 冒充）';
  const broken1 = SRC.replace(anchor1, '');
  a(broken1 !== SRC, 'N1a 破坏锚点 1 打中（锚点没漂）');
  const d1 = (function () {
    const mk = makeStub();
    mk.store.playerTodo.push({ id: 't3', at: 400, done: false });
    const r = boot(broken1, mk.stub);
    return r.L.entries({}).total;
  })();
  a(d1 === 5, 'N1b 破坏「跳过无正文」后 total 变 5（现形，实 ' + d1 + '）');

  // N2：破坏 unknown-book 拒收 ⇒ 未知簿子会静默成功
  const anchor2 = "if (!a) return { ok: false, reason: 'unknown-book', book: key, id: String(id || '') };";
  const broken2 = SRC.replace(anchor2, 'if (!a) return { ok: true };');
  a(broken2 !== SRC, 'N2a 破坏锚点 2 打中（锚点没漂）');
  const mk2 = makeStub();
  const r2 = boot(broken2, mk2.stub);
  a(r2.L.remove('noSuchBook', 'x').ok === true, 'N2b 破坏 unknown-book 拒收后静默成功（现形）');

  // N3：破坏排序成升序 ⇒ B7 的倒序判据必须为假
  const anchor3 = 'return (b.at || 0) - (a.at || 0);';
  const broken3 = SRC.replace(anchor3, 'return (a.at || 0) - (b.at || 0);');
  a(broken3 !== SRC, 'N3a 破坏锚点 3 打中（锚点没漂）');
  const mk3 = makeStub();
  const r3 = boot(broken3, mk3.stub);
  const ats = r3.L.entries({}).rows.map(function (x) { return x.at; });
  a(ats[0] === 100, 'N3b 破坏排序后首行为最小 at（现形，实 ' + ats[0] + '）');
}

function runBoth(a) {
  runA(a); runB(a); runC(a); runD(a); runN(a);
}

if (require.main === module) {
  let pass = 0, fail = 0;
  const a = function (cond, name) {
    if (cond) pass++;
    else { fail++; console.log('  x ' + name); }
  };
  try { runBoth(a); } catch (e) { fail++; console.log('  x threw: ' + (e && e.stack)); }
  if (fail) { console.log('PLAYER-LEDGER-V2624: FAIL ' + fail + ' / ' + (pass + fail)); process.exit(1); }
  console.log('PLAYER-LEDGER-V2624: pass (' + pass + ')');
}
module.exports = { runAll: runA, runBehavior: runB, runInventory: runC, runPage: runD, runNegative: runN, runBoth: runBoth };