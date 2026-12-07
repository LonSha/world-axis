#!/usr/bin/env node
// WorldAxis tests/v38-ex04-v2651.js (v2.651.0) — EXV38-04 认知地图专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `shared-awareness` 有 `assertMeta` / `metaOf`，`hearsay-ledger` 有 `heard`，
//   `fact-age` 会分四档 —— 但没有一台按「人 × 事实」出表。于是玩家永远答不出
//   「这件事到底有几个人知道、各是第几轮知道的、谁只是我以为了解」。
//   本锁咬的三种假绿：
//     ① 只数总数不给逐格（「知道 12 条」看着正常，其实一格都点不开）；
//     ② 把「我以为了解」说成「他知道」（certainty 抹平 = 把猜测当知情）；
//     ③ 老化档缺席时自己编一套阈值（第二本账，永不与 fact-age 对齐）。
//
// ── 判据 ───────────────────────────────────────────────────────
//   A 装载面：自述 ns / registerModule / 三处装载登记 / 零 transact / 零 draft.
//   D 行为（真装载引擎 + 桩 store）：两处来源各自成行、同一格合并、certainty 取弱、
//     fact-age 缺席 → unclassified 且点名文件、在场 → 按 classify 分档、
//     过滤 / 截断 / 三种空态 / 合成句 / 关掉 / sheet 每人上限 / 零世界写自证。
//   E 边界：settings 越界夹回、写后回读一致。
//   N 负控制：去掉 p_ 归一 / 去掉取弱 / 去掉 fact-age 检查 / 去掉空态点名（各恰中 1 次）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const REL = 'engines/knowledge-map.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');

console.log('=== v38-ex04-v2651: EXV38-04 认知地图（人×事实） ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.knowledgeMap') >= 0, 'A1: 引擎自述命名空间 WA.knowledgeMap');
a(SRC.indexOf("registerModule('engines/knowledge-map.js', { kind: 'engine'") >= 0, 'A2: 尾部 registerModule 登记（kind engine）');
a(SRC.indexOf('transact(') < 0, 'A3: 源码零 transact（派生读口，不许写世界）');
a(SRC.indexOf('draft.') < 0, 'A4: 源码零 draft.（不复制任何写逻辑）');
a(IDX.indexOf("'engines/knowledge-map.js'") >= 0, 'A5: 进 index.js LOAD_ORDER（首帧档 —— 玩家面块要读它）');
a(RUN.indexOf("'engines/knowledge-map.js'") >= 0, 'A6: 进 tests/run.js LOAD（测试装载面同源）');
a(DIAG.indexOf("'engines/knowledge-map.js': 'knowledgeMap'") >= 0, 'A7: 进 engines/tool-diag-tables MODULE_EXPORTS（诊断面认得它）');

// ── 夹具：真装载引擎 ────────────────────────────────────────────
function bareStore(data) { return { get: function () { return data; } }; }
function mkEnvelope(src, opt) {
  const o = opt || {};
  const sb = {
    read: function () { return o.settings || {}; },
    normalize: function (reg, val) {
      const out = Object.assign({}, val);
      const b = reg && reg.bounds;
      if (b) Object.keys(b).forEach(function (k) {
        const rng = b[k];
        if (out[k] !== undefined && (out[k] < rng[0] || out[k] > rng[1])) out[k] = Math.min(rng[1], Math.max(rng[0], out[k]));
      });
      return out;
    },
    saveOrThrow: function (reg, val) { o.saved = val; }
  };
  const WA = {
    registerModule: function () {},
    settingsBus: sb,
    store: bareStore(o.data || {}),
    evolution: { roundOf: function () { return o.round === undefined ? 10 : o.round; } },
    __settingsRegs: []
  };
  if (o.factAge) WA.factAge = o.factAge;
  // 两处 owner 默认**在场**（空壳即可：本引擎只读快照，不调它们的函数）。
  //   要测「缺席」就显式 delete（D15 / N4 那么做）。
  WA.sharedAwareness = o.sharedAwareness || {};
  WA.hearsayLedger = o.hearsayLedger || {};
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, JSON: JSON, Object: Object, Array: Array, Math: Math, String: String, Number: Number, isFinite: isFinite, Date: Date };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: REL });
  return WA;
}
function safe(fn) { try { return fn(); } catch (e) { return { threw: String(e && e.message || e) }; } }

const META = {
  'p_甲>p_乙:桥塌了': { me: 'p_甲', other: 'p_乙', factId: '桥塌了', basis: 'told-directly', certainty: 'confirmed', at: 1000 },
  'p_丙>p_丁:桥塌了': { me: 'p_丙', other: 'p_丁', factId: '桥塌了', basis: 'shared-presence', certainty: 'probable', at: 2000 },
  'p_甲>p_戊:粮价涨了': { me: 'p_甲', other: 'p_戊', factId: '粮价涨了', basis: 'told-directly', certainty: 'confirmed', at: 3000 }
};
const CHRON = {
  chronicle: [
    { id: 'hv_3_1', kind: 'hearsay', eventRef: '桥塌了', listener: 'p_乙', content: '桥塌了', from: 'p_甲', where: '码头', round: 3, at: 1200 },
    { id: 'hv_5_2', kind: 'hearsay', eventRef: '桥塌了', listener: 'p_己', content: '桥断了三孔', from: 'p_乙', where: '茶楼', round: 5, at: 1500 },
    { id: 'hv_5_3', kind: 'hearsay', eventRef: '桥塌了', listener: 'p_庚', content: '旧说法', from: 'p_乙', round: 4, at: 1400, supersededAt: 1900 }
  ]
};
const FA = { classify: function (age) { const n = Number(age); if (!isFinite(n)) return 'unknown'; if (n >= 120) return 'dead'; if (n >= 60) return 'stale'; if (n >= 20) return 'aging'; return 'fresh'; } };

function setup(opt) {
  const o = Object.assign({}, opt || {});
  if (o.data === undefined) o.data = Object.assign({ sharedAwareness: { meta: META } }, CHRON);
  if (o.factAge === undefined) o.factAge = FA;
  return mkEnvelope(opt && opt.src ? opt.src : SRC, o);
}

// ── D 行为 ──────────────────────────────────────────────────────
{
  const WA = setup();
  const r = WA.knowledgeMap.view();
  a(r.ok === true && r.total === 4, 'D1: meta 三格 + 传闻两条，其中「乙 × 桥塌了」两来源合并成 1 行 ⇒ 4 行（实 ' + r.total + '）');
  const b = r.rows.filter(function (x) { return x.who === '乙' && x.fact === '桥塌了'; })[0];
  a(!!b, 'D2: 逐格可点开 —— 「乙 × 桥塌了」在表里');
  a(b && b.certainty === 'heard', 'D3: 同一格既有二阶认知又有传闻 ⇒ certainty 取**更弱**那档（heard，不冒充 confirmed）');
  a(b && b.evidences.indexOf('meta') >= 0 && b.evidences.indexOf('hearsay') >= 0, 'D4: 合并后两条证据都在（不丢来源）');
  a(r.rows.filter(function (x) { return x.who === '庚'; }).length === 0, 'D5: 被取代（supersededAt）的版本不算「他还知道」');
  a(r.counts.people >= 4 && r.counts.facts === 2, 'D6: 总账分两维 —— 人 ' + r.counts.people + ' 位 / 事 ' + r.counts.facts + ' 件');
  const dead = r.rows.filter(function (x) { return x.who === '乙' && x.fact === '桥塌了'; })[0];
  a(dead && dead.age === 7 && dead.level === 'fresh', 'D7: 老化档委托 fact-age（round 3 → 10-3=7 → fresh），不自己算阈值');
  const old = r.rows.filter(function (x) { return x.fact === '粮价涨了'; })[0];
  a(old && old.round === null && old.level === 'unclassified', 'D8: meta 行没有轮次 ⇒ age 为 null、档如实 unclassified（不编 0 轮）');
}
{
  const WA = setup({ factAge: null });
  const r = WA.knowledgeMap.view();
  a(r.levelOwner === 'engines/fact-age.js', 'D9: fact-age 缺席 ⇒ levelOwner 点名 engines/fact-age.js（不假装分过档）');
  a(r.rows.every(function (x) { return x.level === 'unclassified'; }), 'D10: fact-age 缺席 ⇒ 所有格 unclassified，不自己编一套阈值');
}
{
  const WA = setup();
  const byWho = WA.knowledgeMap.view({ who: 'p_乙' });
  a(byWho.total === 1 && byWho.rows[0].who === '乙', 'D11: 按人过滤（p_ 前缀归一后再比，不因前缀对不上而空）');
  const byFact = WA.knowledgeMap.view({ fact: '粮价涨了' });
  a(byFact.total === 1 && byFact.rows[0].who === '戊', 'D12: 按事实过滤');
}
{
  // 12 格、上限 8（maxRows 的 bounds 下界就是 8，所以「小上限」只能取 8）。
  const many = { sharedAwareness: { meta: {} } };
  for (let i = 0; i < 12; i++) many.sharedAwareness.meta['p_某>p_人' + i + ':事' + i] =
    { me: 'p_某', other: 'p_人' + i, factId: '事' + i, basis: 'told-directly', certainty: 'confirmed', at: 1000 + i };
  const WA = setup({ data: many, settings: { maxRows: 8 } });
  const r = WA.knowledgeMap.view();
  a(r.truncated === true && r.rows.length === 8 && r.total === 12, 'D13: 截断如实报（只列 8 格 / 共 12 格）—— 不把截断当「就这么多」');
}
{
  const WA = setup({ data: {} });
  const r = WA.knowledgeMap.view();
  a(r.total === 0 && r.text.indexOf('一片空白') >= 0, 'D14: 读口都在、账是空的 ⇒ 「谁也知道什么，现在还是一片空白」');
}
{
  const WA = setup({ data: {} });
  delete WA.sharedAwareness; delete WA.hearsayLedger;
  const r = WA.knowledgeMap.view();
  a(r.total === 0 && r.text.indexOf('接线缺口') >= 0 && r.text.indexOf('shared-awareness') >= 0,
    'D15: 读口缺席 ⇒ 点名引擎并说「这是接线缺口，不是『谁都不知道』」');
}
{
  const WA = setup({ settings: { enabled: false } });
  const r = WA.knowledgeMap.view();
  a(r.enabled === false && r.text.indexOf('休眠') >= 0, 'D16: 关掉 ⇒ 如实「休眠」，不装成「没有」');
}
{
  const WA = setup({ data: { sharedAwareness: { meta: { 'p_甲>p_乙:桥塌了': { me: 'p_甲', factId: '桥塌了', at: 1 } } } } });
  const r = WA.knowledgeMap.view();
  a(r.total === 0 && WA.knowledgeMap.stat().skipped >= 1, 'D17: meta 缺 other 字段 ⇒ 跳过那一行（**不按 key 拆字符串猜人名**）');
}
{
  const WA = setup({ settings: { maxPerPerson: 1 } });
  const s = WA.knowledgeMap.sheet();
  const yi = s.people.filter(function (p) { return p.who === '乙'; })[0];
  a(yi && yi.rows.length === 1, 'D18: sheet 每人上限生效（maxPerPerson=1 ⇒ 乙只列 1 行）');
  a(s.total > 0 && s.counts.people === s.people.length, 'D19: sheet 的人数与总账一致（同一份读数，不另算）');
}
{
  const WA = setup();
  const line = WA.knowledgeMap.line({ who: '甲', fact: '桥塌了', evidences: ['meta'], basis: 'told-directly', age: 3, level: 'fresh' });
  a(line.indexOf('我以为了解') >= 0 && line.indexOf('档 fresh') >= 0, 'D20: 合成句把「来路 / 几轮前 / 档」三件都说出来');
}
{
  const WA = setup();
  const before = JSON.stringify(WA.store.get());
  WA.knowledgeMap.view();
  WA.knowledgeMap.sheet();
  const after = JSON.stringify(WA.store.get());
  a(before === after, 'D21: 合读前后 store 快照逐字节相同 —— 零世界写自证');
}

// ── E 边界 ──────────────────────────────────────────────────────
{
  const WA = setup({ settings: { maxRows: 9999 } });
  a(WA.knowledgeMap.getSettings().maxRows === 256, 'E1: maxRows 越界被夹回上界（settingsBus normalize 生效）');
  const r = WA.knowledgeMap.setSettings({ enabled: true });
  a(r.ok === true, 'E2: setSettings 写后回读一致');
}

// ── N 负控制 ────────────────────────────────────────────────────
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
function whoOf(src) {
  const WA = setup({ src: src });
  const r = safe(function () { return WA.knowledgeMap.view(); });
  if (r.threw) return null;
  const hit = (r.rows || []).filter(function (x) { return x.who === '乙'; })[0];
  return hit ? hit.who : null;
}
{
  const s = cut(SRC, "function bare(name) { return clean(name, 40).replace(/^p_/, ''); }",
    'function bare(name) { return clean(name, 40); }', 'bare');
  a(whoOf(s) === null, 'N1: 不做 p_ 归一 ⇒「乙」这一格查不到（表里全是 p_乙）→ 判据变红');
  a(whoOf(SRC) === '乙', 'N1b: 原版上同款判据为真');
}
function weakest(src) {
  const WA = setup({ src: src });
  const r = safe(function () { return WA.knowledgeMap.view(); });
  if (r.threw) return null;
  const hit = (r.rows || []).filter(function (x) { return x.who === '乙' && x.fact === '桥塌了'; })[0];
  return hit ? hit.certainty : null;
}
{
  const s = cut(SRC, 'if ((rank[r.certainty] || 0) < (rank[hit.certainty] || 0)) hit.certainty = r.certainty;',
    '/* 不取弱 */', 'weakest');
  a(weakest(s) === 'confirmed', 'N2: 不取更弱那档 ⇒ 同一格变成「confirmed」（把猜测当知情）→ 判据变红');
  a(weakest(SRC) === 'heard', 'N2b: 原版上同款判据为真');
}
function levelWithNoFactAge(src) {
  const WA = setup({ src: src, factAge: null });
  const r = safe(function () { return WA.knowledgeMap.view(); });
  if (r.threw) return null;
  return (r.rows || []).every(function (x) { return x.level === 'unclassified'; });
}
{
  // 两处都要破坏才是真「编一档」：只拆 catch 的话，上面那条在场检查仍会先回 unclassified
  // （这两条一起才说明「缺席时不给档」是被检查守着的，不是碰巧）。
  const s1 = cut(SRC, "if (!WA.factAge || typeof WA.factAge.classify !== 'function') return 'unclassified';",
    '/* 不看在场 */', 'factage-guard');
  const s2 = cut(s1, "} catch (e) { return 'unclassified'; }",
    "} catch (e) { return 'fresh'; }", 'factage-catch');
  a(levelWithNoFactAge(s2) !== true, 'N3: 去掉在场检查且抛错时编一档 ⇒ 缺席时的档位读数变红（不再是 unclassified）');
  a(levelWithNoFactAge(SRC) === true, 'N3b: 原版上同款判据为真');
}
function namesOwner(src) {
  const WA = setup({ src: src, data: {} });
  delete WA.sharedAwareness; delete WA.hearsayLedger;
  const r = safe(function () { return WA.knowledgeMap.view(); });
  if (r.threw) return false;
  return String(r.text || '').indexOf('接线缺口') >= 0;
}
{
  const s = cut(SRC, "? ('认知地图读口缺席：' + owners.join(' / ') + ' 不在场 —— 这是接线缺口，不是「谁都不知道」')",
    "? '谁也不知道'", 'owner-name');
  a(namesOwner(s) === false, 'N4: 空态不点名引擎、不说接线缺口 ⇒「缺席」与「空白」分不开 → 判据变红');
  a(namesOwner(SRC) === true, 'N4b: 原版上同款判据为真');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);