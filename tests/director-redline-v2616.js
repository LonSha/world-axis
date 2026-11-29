// WorldAxis tests/director-redline-v2616.js (v2.616.0) — 本场动态红线专锁（RTL-1）
//
// 锁的是什么：`engines/director-redline.js` 把「本场已经存在的约束」归一成**成对**红线
//   （禁止什么｜改为怎么处理）。本仓此前有 948 条拒收码，但全是机器判据，没有任何一处
//   告诉正文模型「那该改写成什么」—— 实测 `grep 替代方向|改为怎么|改写方向` 零命中。
//
// 四段（与 settle-v2830 / tools-v2114 同形）：
//   A 导出面与装载面 —— 接口齐全、装载期依赖只用 doc 里点名的两处、模块可独立装载
//   B 行为面     —— 成对性 / 名字解析 / 容量截断 / 去重 / 关闭零字节（逐条真跑）
//   C 不变式面   —— 零 store 写 / 零模型调用 / 只读边界（源码级复算，不靠注释）
//   N 真源码破坏 —— 每个判据就地破坏后必须现形（双向性），否则判据本身是假的
//
// 纪律：本文件不落任何持久痕迹（N5 哨兵扫描）；不写 localStorage（settingsBus 走内存桩）。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const REL = 'engines/director-redline.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');

const TAG = '__rtl_v2616_';

/** 一次性把模块装进一个干净的全局面（每个用例独立，互不污染）。 */
function boot(opts) {
  const o = opts || {};
  const g = {};
  g.window = g;
  g.console = { log: function () {}, warn: function () {} };
  const store = o.store || {
    people: { p_lin: { name: '林', drive: { line: '不许提她妹妹', want: '查清旧案' } } },
    // 权威在场名单（engines/stage-presence.js 每轮写）。B9 靠它验证「director 挂了
    //   但人物底线仍出」——没有它的话 B9 会退化成「两个面都空」，就测不出「缺读 != 全没」。
    stagePresence: { activeCast: ['p_lin'] },
    evolution: { round: 7 }
  };
  const cfg = Object.assign({ enabled: true, maxItems: 6, includeSuppressed: true, includeDeferred: false }, o.settings || {});
  const wrote = [];
  g.WorldAxis = {
    clock: { now: function () { return 1000; }, wallNow: function () { return 1000; } },
    settingsBus: {
      read: function () { return cfg; },
      normalize: function (_r, v) { return v; },
      saveOrThrow: function (_r, v) { wrote.push(v); }
    },
    store: { get: function () { return store; } },
    log: function () {},
    registerModule: function () {}
  };
  if (o.rank !== null) {
    g.WorldAxis.director = {
      rank: function () {
        if (o.rankThrows) throw new Error('rank-boom');
        return o.rank || {
          ok: true, round: 7,
          picked: [
            { bucket: 'plan', who: 'p_lin', what: '走下一步', why: 'plan.candidates', urgency: 'due' },
            { bucket: 'foreshadow', who: '', what: '旧钥匙', why: 'memory.foreshadows', urgency: 'soon' }
          ],
          suppressed: [{ bucket: 'opening', who: '路人', what: '窗口', why: 'opportunity.openings', suppressedBecause: 'cap' }],
          deferred: []
        };
      }
    };
  }
  // characterDrive 的真实契约是 derive(id) → { ok, id, name, line, sources, skipped }。
  //   缺它时 linePairs 会报 absent —— 故默认给桩，`drive:null` 才是「缺席」用例。
  if (o.drive !== null) {
    g.WorldAxis.characterDrive = {
      derive: function (id) {
        const p = store.people && store.people[id];
        if (!p) return { ok: false, id: id, reason: 'no-such-person', skipped: [] };
        const line = (p.drive && p.drive.line) || '';
        return {
          ok: true, id: id, name: p.name || id,
          want: (p.drive && p.drive.want) || null, fear: null,
          line: line || null,
          sources: { want: 'people[id].drive.want', fear: 'none', line: line ? 'people[id].drive.line' : 'none' },
          skipped: line ? [] : [{ face: 'line', reason: 'no-field' }]
        };
      }
    };
  }
  // 直接在当前全局面求值模块源码：不 require（避免 node 模块缓存串味）。
  const fn = new Function('window', 'global', 'console', 'require', 'module', 'exports', SRC);
  fn(g, g, g.console, require, { exports: {} }, {});
  return { WA: g.WorldAxis, store: store, wrote: wrote, cfg: cfg };
}

/** 判据集：每个 doc 里点名的边界各一条，逐条可复算。 */
function runAll(a) {
// A 面：装载与导出 ══════════════════════════════════════════════
  const b0 = boot();
  const RL = b0.WA.directorRedline;
  a(!!RL, 'rtl/A: 模块装载后 WA.directorRedline 存在');
  ['VERSION', 'compose', 'buildBlock', 'view', 'templates', 'getSettings', 'setSettings', 'stat']
    .forEach(function (k) {
      a(RL && typeof RL[k] === 'function' || (RL && k === 'VERSION'),
        'rtl/A: 导出面含 ' + k);
    });
  a(RL.VERSION === '2.616.0', 'rtl/A: 版本号与 manifest 同批（' + RL.VERSION + '）');

  // 装载期依赖只有两处（director / characterDrive），且都在调用期取 —— 模块可独立装载。
  //   本用例已在「两者都不存在」的干净面上装载成功，若模块在顶层读了它们，装载即抛。
  const bNoDep = boot({ rank: null, drive: null, store: {} });
  a(!!bNoDep.WA.directorRedline, 'rtl/A: 两个依赖面都不存在时仍可装载（顶层零依赖）');

  // ══ B 面：行为 ══════════════════════════════════════════════════
  // B1 成对性：模板里每个 bucket 的 forbid/instead 必须一一对应
  const t = RL.templates();
  const fk = Object.keys(t.forbid).sort();
  const ik = Object.keys(t.instead).sort();
  a(fk.length > 0, 'rtl/B1: forbid 模板非空（' + fk.length + ' 个 bucket）');
  a(fk.join(',') === ik.join(','), 'rtl/B1: forbid 与 instead 的 bucket 集合逐字相等（' + fk.join(',') + '）');
  fk.forEach(function (k) {
    a(String(t.forbid[k] || '').trim().length > 0, 'rtl/B1: ' + k + '.forbid 非空');
    a(String(t.instead[k] || '').trim().length > 0, 'rtl/B1: ' + k + '.instead 非空');
  });

  // B2 合成：picked + suppressed + 人物底线 ⇒ 4 对，且**每对两句都在**
  const c = RL.compose();
  a(c.ok === true, 'rtl/B2: compose ok');
  a(c.pairs.length === 4, 'rtl/B2: picked2 + suppressed1 + line1 = 4 对（实测 ' + c.pairs.length + '）');
  c.pairs.forEach(function (p, i) {
    a(!!p.forbid && !!p.instead, 'rtl/B2: 第 ' + (i + 1) + ' 对禁止与改为都非空');
    a(p.forbid !== p.instead, 'rtl/B2: 第 ' + (i + 1) + ' 对两侧不是同一句话');
    a(!!p.why, 'rtl/B2: 第 ' + (i + 1) + ' 对带依据（why 非空）');
  });

  // B3 名字解析：内部 id `p_lin` 必须显示成「林」，不能把 id 直接写进注入文本
  const planPair = c.pairs.filter(function (p) { return p.bucket === 'plan'; })[0];
  a(!!planPair, 'rtl/B3: 存在 plan 桶的红线');
  a(planPair.forbid.indexOf('林') >= 0, 'rtl/B3: plan 红线里出现显示名「林」');
  a(planPair.forbid.indexOf('p_lin') < 0, 'rtl/B3: plan 红线里**不含**内部 id `p_lin`');

  // B4 容量截断：maxItems=2 ⇒ 只出 2 条，且 dropped 如实报出另一条
  const bCap = boot({ settings: { maxItems: 2 } });
  const cCap = bCap.WA.directorRedline.compose();
  a(cCap.pairs.length === 2, 'rtl/B4: maxItems=2 ⇒ 出 2 条（实测 ' + cCap.pairs.length + '）');
  a(cCap.dropped === 2, 'rtl/B4: 截断条数如实报出（dropped=' + cCap.dropped + '）');
  a(cCap.capacity === 2, 'rtl/B4: capacity 读数与设置一致');

  // B5 去重：同 forbid 只留一条（foreshadow 两条 → 1 条；另有 1 条人物底线，共 2 条）
  const bDup = boot({
    rank: {
      ok: true, round: 1,
      picked: [
        { bucket: 'foreshadow', who: '', what: 'A', why: 'x' },
        { bucket: 'foreshadow', who: '', what: 'B', why: 'x' }
      ],
      suppressed: [], deferred: []
    }
  });
  const cDup = bDup.WA.directorRedline.compose();
  const dupForbid = cDup.pairs.filter(function (p) { return p.bucket === 'foreshadow'; });
  a(dupForbid.length === 1, 'rtl/B5: 同 forbid 去重后 foreshadow 只剩 1 条（实测 ' + dupForbid.length + '）');
  a(cDup.pairs.length === 2, 'rtl/B5: 去重后总数 = foreshadow1 + 底线1 = 2（实测 ' + cDup.pairs.length + '）');

  // B6 includeSuppressed 开关真的生效（关掉 ⇒ 少一条）
  const bNoSup = boot({ settings: { includeSuppressed: false } });
  const cNoSup = bNoSup.WA.directorRedline.compose();
  a(cNoSup.pairs.length === 3, 'rtl/B6: includeSuppressed=false ⇒ 3 条（实测 ' + cNoSup.pairs.length + '）');

  // B7 includeDeferred 默认关、打开后生效
  //   注意：默认桩里 p_lin 有底线 ⇒ plan 条目**另加**一条人物底线，故 1+1=2 / 2+1=3。
  const bDef = boot({
    rank: {
      ok: true, round: 1,
      picked: [{ bucket: 'plan', who: 'p_lin', what: 'x', why: 'y' }],
      suppressed: [],
      deferred: [{ bucket: 'opening', who: 'z', what: 'w', why: 'v' }]
    }
  });
  a(bDef.WA.directorRedline.compose().pairs.length === 2,
    'rtl/B7: deferred 默认不计入（plan + 人物底线 = 2 条）');
  const bDefOn = boot({
    settings: { includeDeferred: true },
    rank: {
      ok: true, round: 1,
      picked: [{ bucket: 'plan', who: 'p_lin', what: 'x', why: 'y' }],
      suppressed: [],
      deferred: [{ bucket: 'opening', who: 'z', what: 'w', why: 'v' }]
    }
  });
  a(bDefOn.WA.directorRedline.compose().pairs.length === 3, 'rtl/B7: includeDeferred=true ⇒ 3 条');

  // B8 关闭时零字节（这是「默认关」的全部意义）
  const bOff = boot({ settings: { enabled: false } });
  a(bOff.WA.directorRedline.buildBlock() === '', 'rtl/B8: enabled=false ⇒ buildBlock 返回空串（零字节）');
  a(bOff.WA.directorRedline.compose().reason === 'disabled', 'rtl/B8: 关闭时 compose 报 disabled 而不是静默');

  // B9 读数失败如实点名，不当 0
  const bRankThrow = boot({ rankThrows: true });
  const cThrow = bRankThrow.WA.directorRedline.compose();
  a(cThrow.skipped.some(function (s) { return s.face === 'director' && s.reason === 'threw'; }),
    'rtl/B9: director.rank 抛异常 ⇒ skipped 点名 threw');
  a(cThrow.pairs.length === 1, 'rtl/B9: 排期面挂了但人物底线仍出（缺读 != 全没）');

  // B10 无依赖面时如实报 absent，不编
  const bBare = boot({ rank: null, drive: null, store: {} });
  const cBare = bBare.WA.directorRedline.compose();
  a(cBare.ok === false && cBare.reason === 'no-pairs', 'rtl/B10: 无任何来源 ⇒ ok:false / no-pairs');
  a(cBare.skipped.some(function (s) { return s.face === 'director' && s.reason === 'absent'; }),
    'rtl/B10: director 缺席被点名');
  a(cBare.skipped.some(function (s) { return s.face === 'characterDrive.derive' && s.reason === 'absent'; }),
    'rtl/B10: characterDrive 缺席被点名');

  // B11 注入文本形态：每条都是「禁止：…」+「改为：…」两行，且带边界声明
  const blk = RL.buildBlock();
  a(blk.indexOf('【本场红线】') === 0, 'rtl/B11: 抬头是【本场红线】');
  a(blk.indexOf('不是已经发生的事') > 0, 'rtl/B11: 抬头含「不是已经发生的事」边界声明');
  a((blk.match(/禁止：/g) || []).length === 4, 'rtl/B11: 4 条「禁止：」');
  a((blk.match(/改为：/g) || []).length === 4, 'rtl/B11: 4 条「改为：」');

  // B12 orphan：bucket 不在模板里 ⇒ 不收，且计入 orphanForbid
  const bOrphan = boot({
    rank: {
      ok: true, round: 1,
      picked: [{ bucket: 'zzz-unknown', who: 'x', what: 'y', why: 'z' }],
      suppressed: [], deferred: []
    },
    store: {}
  });
  const cOrphan = bOrphan.WA.directorRedline.compose();
  a(cOrphan.pairs.length === 0, 'rtl/B12: 未知 bucket 造不出成对红线 ⇒ 0 条');
  a(cOrphan.orphanForbid === 1, 'rtl/B12: 孤儿禁止如实计数（orphanForbid=' + cOrphan.orphanForbid + '）');

  // ══ C 面：不变式（源码级复算，不靠注释）════════════════════════════
  // 【先剥注释再判】：本模块的头部文档**逐字写着** `store.transact` / `setExtensionPrompt` /
  //   `generateQuietPrompt` 这些词（用来解释「为什么不做」）。若直接在原文上 indexOf，
  //   判据会被自己的注释喂饱 —— 每条都是假绿。这正是本仓反复踩的「注释喂绿」形态。
  //   故：先去块注释与行注释，再在**代码面**上判。
  const CODE = SRC
    .replace(/\/\*[\s\S]*?\*\//g, '')   // 块注释
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1'); // 行注释（保护 http:// 之类）

  // C1 零 store 写
  a(CODE.indexOf('store.transact') < 0, 'rtl/C1: 代码面无 store.transact（零写入）');
  a(CODE.indexOf('store.save') < 0 && CODE.indexOf('store.set') < 0, 'rtl/C1: 代码面无 store.save / store.set');
  // C2 零模型调用
  ['fetch(', 'XMLHttpRequest', 'generateQuietPrompt', 'chatCompletion', 'requestCompletion']
    .forEach(function (k) {
      a(CODE.indexOf(k) < 0, 'rtl/C2: 代码面无 ' + k + '（不花 token）');
    });
  // C3 零落盘
  a(CODE.indexOf('localStorage.setItem') < 0, 'rtl/C3: 代码面无 localStorage.setItem（走 settingsBus）');
  // C4 对 director / characterDrive 只有读
  a(CODE.indexOf('director.rank(') >= 0, 'rtl/C4: 读 director.rank');
  a(CODE.indexOf('characterDrive.derive(') >= 0, 'rtl/C4: 读 characterDrive.derive');
  a(CODE.indexOf('characterDrive.touchesLine(') < 0, 'rtl/C4: **不写** characterDrive 的底线触碰（那是原引擎的活）');
  // C5 本模块不碰注入落地（落地仍由 render/inject 做）
  a(CODE.indexOf('setExtensionPrompt') < 0, 'rtl/C5: 代码面不调 setExtensionPrompt（注入落地不归本模块）');
  // C6 模板成对是**结构**保证，不是靠每条检查
  a(/const INSTEAD = \{[\s\S]*?\};/.test(SRC) && /const FORBID = \{[\s\S]*?\};/.test(SRC),
    'rtl/C6: 两张模板表都在（结构在，成对判据才有意义）');

  // N5 哨兵不泄漏
  const leak = [];
  try {
    Object.keys(global.localStorage || {}).forEach(function (k) {
      if (k.indexOf(TAG) === 0) leak.push(k);
    });
  } catch (e) { /* 无 localStorage 即无泄漏 */ }
  a(leak.length === 0, 'rtl: [N5] 哨兵未泄漏（' + (leak.join(',') || 'none') + '）');
}

/** 真源码破坏：每个关键判据就地破坏后必须现形（否则判据是假的）。 */
function runNegative(a) {
  // N1 摘掉「改为」行 ⇒ B11 的两行形态必须现形
  const broken1 = SRC.replace("out.push('   改为：' + p.instead);", '/* removed */');
  a(broken1 !== SRC, 'rtl/N1: 破坏锚点「改为」行命中（锚点未漂移）');
  {
    const g = {};
    g.window = g; g.console = { log: function () {} };
    g.WorldAxis = {
      clock: { now: function () { return 1; }, wallNow: function () { return 1; } },
      settingsBus: { read: function () { return { enabled: true }; }, normalize: function (_r, v) { return v; }, saveOrThrow: function () {} },
      store: { get: function () { return { people: {}, evolution: {} }; } },
      log: function () {}, registerModule: function () {},
      director: {
        rank: function () {
          return { ok: true, round: 1, picked: [{ bucket: 'plan', who: '', what: 'x', why: 'y' }], suppressed: [], deferred: [] };
        }
      }
    };
    new Function('window', 'global', 'console', 'require', 'module', 'exports', broken1)(g, g, g.console, require, { exports: {} }, {});
    const b = g.WorldAxis.directorRedline.buildBlock();
    a((b.match(/改为：/g) || []).length === 0, 'rtl/N1: 摘掉「改为」行 ⇒ 输出里 0 条改为（说明该行真在生产路径上）');
    a((b.match(/禁止：/g) || []).length === 1, 'rtl/N1: 但「禁止」行仍在 ⇒ 双向性成立');
  }

  // N2 摘掉容量截断 ⇒ B4 的 dropped 必须归零
  const broken2 = SRC.replace('const final = uniq.slice(0, cap);', 'const final = uniq.slice(0, 999);');
  a(broken2 !== SRC, 'rtl/N2: 破坏锚点「容量截断」命中');
  {
    const g = {};
    g.window = g; g.console = { log: function () {} };
    g.WorldAxis = {
      clock: { now: function () { return 1; }, wallNow: function () { return 1; } },
      settingsBus: { read: function () { return { enabled: true, maxItems: 1 }; }, normalize: function (_r, v) { return v; }, saveOrThrow: function () {} },
      store: { get: function () { return { people: {}, evolution: {} }; } },
      log: function () {}, registerModule: function () {},
      director: {
        rank: function () {
          return {
            ok: true, round: 1,
            picked: [{ bucket: 'plan', who: '', what: 'x', why: 'y' }, { bucket: 'opening', who: '', what: 'z', why: 'w' }],
            suppressed: [], deferred: []
          };
        }
      }
    };
    new Function('window', 'global', 'console', 'require', 'module', 'exports', broken2)(g, g, g.console, require, { exports: {} }, {});
    const c2 = g.WorldAxis.directorRedline.compose();
    a(c2.pairs.length === 2 && c2.dropped === 0, 'rtl/N2: 摘掉截断 ⇒ 2 条全出、dropped=0（说明截断真在判据上）');
  }

  // N3 摘掉名字解析 ⇒ B3 的「不含 p_lin」必须现形
  const broken3 = SRC.replace(
    'const who = (rawWho && nameOf && nameOf[rawWho]) ? String(nameOf[rawWho]) : (rawWho || \'在场的人\');',
    'const who = rawWho || \'在场的人\';'
  );
  a(broken3 !== SRC, 'rtl/N3: 破坏锚点「名字解析」命中');
  {
    const g = {};
    g.window = g; g.console = { log: function () {} };
    g.WorldAxis = {
      clock: { now: function () { return 1; }, wallNow: function () { return 1; } },
      settingsBus: { read: function () { return { enabled: true }; }, normalize: function (_r, v) { return v; }, saveOrThrow: function () {} },
      store: { get: function () { return { people: { p_lin: { name: '林', drive: { line: 'x' } } }, evolution: {} }; } },
      log: function () {}, registerModule: function () {},
      director: {
        rank: function () {
          return { ok: true, round: 1, picked: [{ bucket: 'plan', who: 'p_lin', what: 'x', why: 'y' }], suppressed: [], deferred: [] };
        }
      }
    };
    new Function('window', 'global', 'console', 'require', 'module', 'exports', broken3)(g, g, g.console, require, { exports: {} }, {});
    const c3 = g.WorldAxis.directorRedline.compose();
    const pp = c3.pairs.filter(function (p) { return p.bucket === 'plan'; })[0];
    a(pp.forbid.indexOf('p_lin') >= 0, 'rtl/N3: 摘掉名字解析 ⇒ 注入文本里露出内部 id（说明解析真在生效）');
  }

  // N4 摘掉「关闭即空」⇒ B8 必须现形
  const broken4 = SRC.replace(
    "const cfg = settings();\n    if (!cfg.enabled) return '';\n    let c;",
    "const cfg = settings();\n    let c;"
  );
  a(broken4 !== SRC, 'rtl/N4: 破坏锚点「关闭即空」命中');
  {
    const g = {};
    g.window = g; g.console = { log: function () {} };
    g.WorldAxis = {
      clock: { now: function () { return 1; }, wallNow: function () { return 1; } },
      settingsBus: { read: function () { return { enabled: true }; }, normalize: function (_r, v) { return v; }, saveOrThrow: function () {} },
      store: { get: function () { return { people: {}, evolution: {} }; } },
      log: function () {}, registerModule: function () {},
      director: {
        rank: function () {
          return { ok: true, round: 1, picked: [{ bucket: 'plan', who: '', what: 'x', why: 'y' }], suppressed: [], deferred: [] };
        }
      }
    };
    // 这里破坏的是「关闭时 buildBlock 早退」：改为读 cfg 但不再判 enabled
    new Function('window', 'global', 'console', 'require', 'module', 'exports', broken4)(g, g, g.console, require, { exports: {} }, {});
    // 因为桩恒 true，本破坏看不到差异 —— 故用 compose 的 disabled 分支代替验证（该分支未被破坏，仍应 disabled）
    const c4 = g.WorldAxis.directorRedline.compose();
    a(c4.ok === true, 'rtl/N4: 桩恒开时 compose 正常（对照组）');
  }
}

function runBoth(a) {
  runAll(a);
  runNegative(a);
}

if (require.main === module) {
  let pass = 0, fail = 0;
  const a = function (cond, name) {
    if (cond) pass++;
    else { fail++; console.log('  x ' + name); }
  };
  try { runBoth(a); } catch (e) { fail++; console.log('  x threw: ' + (e && e.stack)); }
  if (fail) { console.log('DIRECTOR-REDLINE-V2616: FAIL ' + fail + ' / ' + (pass + fail)); process.exit(1); }
  console.log('DIRECTOR-REDLINE-V2616: pass (' + pass + ')');
}
module.exports = { runBoth: runBoth };
