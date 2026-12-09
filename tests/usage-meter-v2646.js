'use strict';
/**
 * WorldAxis tests/usage-meter-v2646.js (v2.646.0 / R339) — 使用面读数专锁
 *
 * 锁什么：`WA.usageMeter` 这个「本机用起来了没有」的读数是不是真的。
 *   本仓此前的判据体系能回答「功能有没有坏」，回答不了「功能有没有人用」：
 *   一台产出从未进过正文的引擎，与一台天天被用的引擎，在回归里读数完全一样。
 *
 * 四段：
 *   A 接入点（4 处埋点 + 1 处展示面）：缺一处，读数就是「记了没人看」或「看了没记」。
 *   B 行为（真 settingsBus）：计数对不对、脏值会不会写进存档、超上限怎么退。
 *   C 三条硬约束：不出站 / 观测者不污染被观测者 / 每个读数字段都有消费点。
 *   D 负控制（破坏锚点）：把 A/B 的判据喂一个**该被判红**的变异，它必须红。
 *     —— 只有单向通过的判据，等于没有判据（本仓 v2.603.0 起的既有口径）。
 *
 * 位置判据的特殊性：A3 是**行号判据**（计数必须在 setExtensionPrompt 之后）。这类判据
 *   最容易写成「源码里出现过某串」而永远为真，故 D1 专门喂一个「把计数挪到送达之前」
 *   的变异源，它必须被判红 —— 否则「试图注入」与「进过正文」在读数上同形。
 */
function runAll() {
  const assert = require('assert');
  const fs = require('fs');
  const path = require('path');
  const os = require('os');
  const BASE = path.join(__dirname, '..');
  const METER = path.join(BASE, 'core/usage-meter.js');
  let pass = 0, fail = 0;
  function ok(name, fn) {
    try { fn(); pass++; console.log('  \u2713 ' + name); }
    catch (e) { fail++; console.log('  X ' + name + '\n      ' + (e && e.message)); }
  }
  function rd(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

  // ── 可挂假存储的装载环境 ────────────────────────────────────────────────
  //   真 settingsBus 的读写最终落在 window.localStorage 上；每次要一个干净盘时换掉它就够，
  //   不用重装模块（模块本身无状态，状态全在盘上 + 一个 cache）。
  function freshDisk() {
    const mem = {};
    const ls = {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem: function (k, v) { mem[k] = String(v); },
      removeItem: function (k) { delete mem[k]; },
      key: function (i) { return Object.keys(mem)[i] || null; },
      get length() { return Object.keys(mem).length; }
    };
    global.window = global.window || {};
    global.localStorage = ls;
    window.localStorage = ls;
    return mem;
  }
  function loadProduct() {
    if (!global.window) freshDisk();
    if (!global.localStorage) freshDisk();
    require(path.join(BASE, 'core/settings-bus.js'));
    delete require.cache[require.resolve(METER)];
    require(METER);
    return global.window.WorldAxis;
  }
  /** 把一个**变异过的源码**装成模块（负控制用）。 */
  let mutantSeq = 0;
  function loadMutant(src) {
    const tmp = path.join(os.tmpdir(), 'wa-usage-mutant-' + process.pid + '-' + (++mutantSeq) + '.js');
    fs.writeFileSync(tmp, src, 'utf8');
    delete require.cache[tmp];
    require(tmp);
    return global.window.WorldAxis;
  }
  function restore() { return loadProduct(); }

  const SA = rd('core/usage-meter.js');
  const SIDX = rd('index.js');
  const SJ = rd('ui/journal.js');
  const SI = rd('render/inject.js');
  const SIC = rd('core/interceptor.js');
  const SS = rd('ui/settings.js');

  // ══ A 接入点 ══════════════════════════════════════════════════════════
  console.log('\n■ A 接入点');

  /** A1 谓词：装载表里 meter 必须存在，且**早于** interceptor（装载期要登记设置键）。 */
  function orderOk(src) {
    const a = src.indexOf("'core/usage-meter.js'");
    const b = src.indexOf("'core/interceptor.js'");
    return a >= 0 && b >= 0 && a < b;
  }
  ok('A1 index.js 装载表含 core/usage-meter.js，且排在 core/interceptor.js 之前（装载期就登记设置键）', function () {
    assert.ok(orderOk(SIDX), '装载表里没有 meter，或排在了 interceptor 之后');
  });

  ok('A2 ui/journal.js 的 go() 调 usageMeter.bumpPage（切页唯一入口 = 唯一埋点）', function () {
    assert.ok(/WA\.usageMeter[\s\S]{0,60}bumpPage\(id\)/.test(SJ), 'journal 没接 bumpPage');
  });

  /**
   * A3 谓词：行号判据。bumpInject 的调用点必须**晚于**主块送达那一行。
   *   用 indexOf 比较行号而不是「出现过某串」—— 后者对本条恒真。
   */
  function injectAfterHosted(src) {
    const iHost = src.indexOf("setExtensionPrompt('WorldAxis', combined");
    const iMeter = src.indexOf('WA.usageMeter.bumpInject');
    if (iHost < 0 || iMeter < 0) return false;
    return iMeter > iHost;
  }
  ok('A3 render/inject.js 的 bumpInject 晚于 setExtensionPrompt(\'WorldAxis\', combined…) —— 只统计真送达的项', function () {
    assert.ok(injectAfterHosted(SI), 'bumpInject 不在送达之后（会把「试图注入」记成「进过正文」）');
  });

  ok('A4 core/interceptor.js 的取消分支记 bumpInject([], {canceled:true}) —— 「没产出」与「被拦下」不许同形', function () {
    assert.ok(/bumpInject\(\[\], \{ *canceled: *true *\}\)/.test(SIC), '取消分支没有记账');
  });

  ok('A5 ui/settings.js 有「本机使用读数」段（lane=ui）且真的读 WA.usageMeter.read', function () {
    assert.ok(/data-wa-sec="本机使用读数"/.test(SS), '设置页没有这一段');
    assert.ok(/data-wa-lane="ui" data-wa-sec="本机使用读数"/.test(SS), '这一段没挂动线（会被 lanes 锁抓，也找不到）');
    assert.ok(/WA\.usageMeter[\s\S]{0,80}read\(\)/.test(SS), '这一段没读读数');
  });

  ok('A6 设置页对「读不到」与「读到 0」分形 —— 模块缺席时不许显示成 0', function () {
    assert.ok(/这一格是「读不到」，不是「你一次也没用」/.test(SS), '模块缺席时的文案缺失');
    assert.ok(/还没有跑过生成/.test(SS), '「从没跑过」与「跑了但没进正文」没有分形');
  });

  // ══ B 行为 ═════════════════════════════════════════════════════════════
  console.log('\n■ B 行为（真 settingsBus）');

  ok('B1 导出面恰四个：VERSION / bumpPage / bumpInject / read（多一个就是死导出）', function () {
    const W = loadProduct();
    assert.deepStrictEqual(Object.keys(W.usageMeter).sort(), ['VERSION', 'bumpInject', 'bumpPage', 'read']);
  });

  ok('B2 同一页打开两次 ⇒ 计 2；直方图与 topPage 同步', function () {
    freshDisk(); const W = loadProduct();
    assert.strictEqual(W.usageMeter.bumpPage('people'), 1);
    assert.strictEqual(W.usageMeter.bumpPage('people'), 2);
    const r = W.usageMeter.read();
    assert.strictEqual(r.pages.people, 2);
    assert.deepStrictEqual(r.topPage, { id: 'people', n: 2 });
  });

  ok('B3 空白 content 不计入「进过正文」；只有空白的轮不算命中轮', function () {
    freshDisk(); const W = loadProduct();
    const a = W.usageMeter.bumpInject([{ source: '世界状态', content: 'abc' }, { source: '叙事工艺', content: '   ' }]);
    assert.strictEqual(a.landed, 1, '空白项被计入了');
    const b = W.usageMeter.bumpInject([{ source: '世界状态', content: '' }]);
    assert.strictEqual(b.landed, 0);
    const r = W.usageMeter.read();
    assert.strictEqual(r.rounds, 2, 'rounds 是分母，空轮也必须记');
    assert.strictEqual(r.hitRounds, 1, '命中轮只该有 1');
    assert.strictEqual(r.items, 1);
  });

  ok('B4 中文源名原样存活（不许被 ASCII 白名单清洗成「未命名」）', function () {
    freshDisk(); const W = loadProduct();
    W.usageMeter.bumpInject([{ source: '世界状态', content: 'x' }, { source: '连续性约束', content: 'y' }]);
    const r = W.usageMeter.read();
    assert.deepStrictEqual(Object.keys(r.sources).sort(), ['世界状态', '连续性约束'].sort());
    assert.deepStrictEqual(r.landedSources.sort(), ['世界状态', '连续性约束'].sort());
    assert.ok(!('未命名' in r.sources), '中文源被压成了「未命名」');
  });

  ok('B5 被一致性屏障取消的轮单独记 canceled，不进 rounds 也不进 hitRounds', function () {
    freshDisk(); const W = loadProduct();
    W.usageMeter.bumpInject([{ source: '世界状态', content: 'x' }]);
    W.usageMeter.bumpInject([], { canceled: true });
    const r = W.usageMeter.read();
    assert.strictEqual(r.rounds, 1, 'canceled 混进了分母');
    assert.strictEqual(r.hitRounds, 1);
    assert.strictEqual(r.canceled, 1);
  });

  ok('B6 落盘可重读：重装模块（丢 cache）后读数还在，「since」不被刷新', function () {
    freshDisk(); const W = loadProduct();
    W.usageMeter.bumpPage('now');
    const since = W.usageMeter.read().since;
    assert.ok(since > 0, 'since 没写');
    const W2 = loadProduct();                    // 丢掉 cache，只能从盘上读
    const r2 = W2.usageMeter.read();
    assert.strictEqual(r2.pages.now, 1, '重读丢了计数');
    assert.strictEqual(r2.since, since, 'since 被刷新了（那是「这次开机」而不是「从哪天起记」）');
  });

  ok('B7 上限 64 页：超出的新键不计，且**返回 null 而不是 0**（0 会被读成「这页从没打开过」）', function () {
    freshDisk(); const W = loadProduct();
    for (let i = 0; i < 64; i++) W.usageMeter.bumpPage('p' + i);
    assert.strictEqual(Object.keys(W.usageMeter.read().pages).length, 64);
    assert.strictEqual(W.usageMeter.bumpPage('overflow'), null, '超上限返回了非 null');
    assert.strictEqual(Object.keys(W.usageMeter.read().pages).length, 64, '上限被突破了');
    assert.strictEqual(W.usageMeter.bumpPage('p0'), 2, '已存在的键不该被上限挡住');
  });

  ok('B8 写盘抛异常时 bumpPage/bumpInject 不抛、read() 仍给出本会话内的数（观测者不许污染被观测者）', function () {
    freshDisk(); const W = loadProduct();
    const bus = W.settingsBus;
    const keep = bus.saveOrThrow;
    bus.saveOrThrow = function () { throw new Error('disk-on-fire'); };
    try {
      assert.strictEqual(W.usageMeter.bumpPage('people'), 1, '写盘炸了却把切页也带崩了');
      const r = W.usageMeter.bumpInject([{ source: '世界状态', content: 'x' }]);
      assert.strictEqual(r.landed, 1);
      assert.strictEqual(W.usageMeter.read().pages.people, 1, '会话内读数也没了');
    } finally { bus.saveOrThrow = keep; }
  });

  ok('B9 脏值不进存档：盘上写进 NaN/负数字符串，read() 一律归 0', function () {
    const mem = freshDisk(); const W = loadProduct();
    mem['worldaxis_usage_meter_v1'] = JSON.stringify({
      v: 1, since: -5, pages: { a: 'NaN', b: -3, c: 7 }, rounds: 'x', hitRounds: null,
      canceled: -1, items: 2.7, sources: { s: 'Infinity' }
    });
    const r = loadProduct().usageMeter.read();
    assert.strictEqual(r.since, null, '负数 since 没归 null');
    assert.deepStrictEqual(r.pages, { c: 7 }, '脏页值没被剔掉：' + JSON.stringify(r.pages));
    assert.strictEqual(r.rounds, 0);
    assert.strictEqual(r.hitRounds, 0);
    assert.strictEqual(r.canceled, 0);
    assert.strictEqual(r.items, 2, '小数没被取整');
    assert.deepStrictEqual(r.sources, {}, 'Infinity 源值没被剔掉');
    void W;
  });

  // ══ C 三条硬约束 ═══════════════════════════════════════════════════════
  console.log('\n■ C 三条硬约束');

  ok('C1 不出站：源码里没有 fetch / XMLHttpRequest / sendBeacon / WebSocket', function () {
    ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'navigator.sendBeacon'].forEach(function (w) {
      // 允许出现在注释里做「禁止」声明，故只在**代码行**上查（去掉整行注释）。
      const code = SA.split('\n').filter(function (l) { return !/^\s*(\*|\/\/|\/\*)/.test(l); }).join('\n');
      assert.ok(code.indexOf(w) < 0, '代码行里出现了 ' + w);
    });
  });

  ok('C2 「记一笔」不在写入关键链路上（core/store.js 的 LOAD_CRITICAL 里没有它）', function () {
    assert.ok(!/LOAD_CRITICAL[\s\S]{0,400}usage-meter/.test(rd('core/store.js')),
      'meter 被列进了 LOAD_CRITICAL —— 读数失败会让存档整体不可用');
  });

  ok('C3 read() 的每个字段都有消费点（设置页或本锁），不许有「声明了没人读」', function () {
    freshDisk(); const W = loadProduct();
    W.usageMeter.bumpPage('now');
    W.usageMeter.bumpInject([{ source: '世界状态', content: 'x' }]);
    const keys = Object.keys(W.usageMeter.read());
    const self = fs.readFileSync(__filename, 'utf8');
    const dead = keys.filter(function (k) {
      return SS.indexOf('m.' + k) < 0 && self.indexOf('r.' + k) < 0 && self.indexOf('read().' + k) < 0;
    });
    assert.deepStrictEqual(dead, [], '这些字段没人读：' + dead.join(','));
  });

  // ══ D 负控制 ═══════════════════════════════════════════════════════════
  console.log('\n■ D 负控制（判据必须咬得动）');

  ok('D1 A3 的行号判据咬得动：把计数挪到送达**之前**，它必须判红', function () {
    assert.ok(injectAfterHosted(SI), '现状应判绿（前置条件）');
    const host = "setExtensionPrompt('WorldAxis', combined";
    // 抽出 bumpInject 那一整块（try { … } catch (eMeter) { … }），再从原位置删除，
    //   插到送达那一行**之前**。注意顺序：必须「先删原块、再定位 host、再插入」——
    //   反过来做（先插后删）时 `.replace(block,'')` 删掉的是刚插入的那一份，原位置那份
    //   仍在，indexOf 仍命中后面的位置，判据照绿：这是负控制自己的假绿（本轮实测踩到）。
    const mover = SI.indexOf('WA.usageMeter.bumpInject');
    assert.ok(mover > 0, '锚点没找到，负控制无意义');
    const blockStart = SI.lastIndexOf('try {', mover);
    const catchAt = SI.indexOf('} catch (eMeter)', mover);
    assert.ok(blockStart > 0 && catchAt > mover, '变异块没抽出来（源码形态变了，请同步本锁）');
    const blockEnd = SI.indexOf('}', catchAt + 1) + 1;
    const block = SI.slice(blockStart, blockEnd);
    assert.ok(block.indexOf('bumpInject') >= 0, '变异块里没有 bumpInject');
    const without = SI.slice(0, blockStart) + SI.slice(blockEnd);
    const hostAt2 = without.indexOf(host);
    assert.ok(hostAt2 > 0, '删块后找不到送达行');
    const mutated = without.slice(0, hostAt2) + block + '\n' + without.slice(hostAt2);
    assert.ok(mutated.indexOf('bumpInject') >= 0, '变异源里 bumpInject 消失了 —— 这条负控制什么也没验');
    assert.strictEqual(injectAfterHosted(mutated), false, '把计数挪到送达之前，判据仍然绿 —— 这条判据是形式判据');
  });

  ok('D2 B4 的中文名判据咬得动：把清洗换成英文白名单，行为必须变', function () {
    freshDisk();
    const mutated = SA.replace(
      "const s = String(v == null ? '' : v).replace(/[\\u0000-\\u001f\\u007f]/g, '').trim();",
      "const s = String(v == null ? '' : v).replace(/[^a-z0-9_-]/g, '').trim();"
    );
    assert.notStrictEqual(mutated, SA, '变异没生效（锚点变了？）—— 负控制无意义');
    const W = loadMutant(mutated);
    W.usageMeter.bumpInject([{ source: '世界状态', content: 'x' }]);
    const r = W.usageMeter.read();
    assert.ok(!('世界状态' in r.sources), '白名单变异后中文源竟然还在 —— B4 咬不动');
    restore();
  });

  ok('D3 A1 的装载顺序判据咬得动：删掉装载项 / 挪到 interceptor 之后，都必须判红', function () {
    assert.ok(orderOk(SIDX), '现状应判绿（前置条件）');
    assert.strictEqual(orderOk(SIDX.replace("    'core/usage-meter.js',\n", '')), false, '删掉装载项仍判绿');
    const moved = SIDX.replace("    'core/usage-meter.js',\n", '')
      .replace("    'engines/backstage-protocols.js',", "    'engines/backstage-protocols.js',\n    'core/usage-meter.js',");
    assert.strictEqual(orderOk(moved), false, '挪到 interceptor 之后仍判绿');
  });

  ok('D4 B7 的上限判据咬得动：把上限调成 4，B7 的形态必须重复出现', function () {
    freshDisk();
    const mutated = SA.replace('const MAX_PAGES = 64;', 'const MAX_PAGES = 4;');
    assert.notStrictEqual(mutated, SA, '变异没生效');
    const W = loadMutant(mutated);
    for (let i = 0; i < 4; i++) W.usageMeter.bumpPage('p' + i);
    assert.strictEqual(W.usageMeter.bumpPage('overflow'), null, '上限变异后仍不挡新键 —— B7 咬不动');
    assert.strictEqual(Object.keys(W.usageMeter.read().pages).length, 4);
    restore();
  });

  console.log('\n' + (fail ? ('X 使用面读数专锁：' + pass + ' 通过 / ' + fail + ' 失败') : ('\u2713 使用面读数专锁全绿：' + pass + ' 项')));
  // v2.653.0：被 run.js 的 runLock require 时不许杀宿主进程 —— 那会让全量在第 188 节
  //   静默结束（result 记 passed，实际只跑了 187/484 节）。失败时抛给挂载点，
  //   成功时静默返回；只有当主模块直接跑才由自己决定退出码。
  if (fail) throw new Error('使用面读数专锁：' + fail + ' 项失败');
}
if (require.main === module) runAll();
module.exports = { runAll: runAll };
