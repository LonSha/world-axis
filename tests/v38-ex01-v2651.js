#!/usr/bin/env node
// WorldAxis tests/v38-ex01-v2651.js (v2.651.0) — EXV38-01 形象合读 专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `appearance`（体貌分层）/ `attire-state`（衣着）/ `masks`（假面口径 vs 露馅）/
//   `persona-anchor`（人设锚）四台各自成文，**没有一台替玩家回答一句话**：
//   「我此刻在别人眼里是什么样」。玩家看到的是几个孤立数字，看不到这张脸+这身衣+
//   这层面具的合成像。K1「读不到」在这一族上的具体形态就是这个。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：导出面齐全 / 零 localStorage / 零 transact（只读）/ 四台读口都是真 WA 调用。
//   D 引擎行为：合读四段 / 段缺席点名 / 查无点名 / 总账分项 / 空态诚实 / 关不上编 /
//     写后回读 / 只读不改账 / 计数 / 清零。
//   E 边界：owner 抛错不炸 / 超长裁剪 / store 不可用不编。
//   N 负控制：缺席不点名 / 空态编像 / 出处不点名 / 计数抹平 / 关着不拦（各恰中 1 次）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const SRC = fs.readFileSync(path.join(BASE, 'engines/identity-read.js'), 'utf8');
console.log('=== v38-ex01-v2651: EXV38-01 形象合读 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(['view: view', 'compose: compose', 'getSettings: settings', 'setSettings: setSettings', 'reset: reset', 'stat: function ()']
  .every(function (k) { return SRC.indexOf(k) >= 0; }),
  'A1: 六个口各就各位（view / compose / getSettings / setSettings / reset / stat）');
a(SRC.indexOf('localStorage') < 0, 'A2: 零 localStorage（设置走 settingsBus，不自己开一个存储面）');
a(SRC.indexOf('store.transact') < 0 && SRC.indexOf('transact(') < 0,
  'A3: 零 transact —— 这是一台**只读**合读口（它不 own 任何键）');
a(['WA.appearance.read', 'WA.attireState.read', 'WA.masks.read', 'WA.personaAnchor.getAnchor']
  .every(function (k) { return SRC.indexOf(k) >= 0; }),
  'A4: 四台读口都是**真 WA 调用**（不是读一份自写的快照拼图）');
a(SRC.indexOf('WA.store.get(') >= 0, 'A5: 总账走 store 快照读（数「谁立了像」靠现场，不靠自记）');

// ── 夹具 ────────────────────────────────────────────────────────
function mkWA(opt) {
  const o = opt || {};
  const drop = o.drop || [];
  const throwOn = o.throwOn || [];
  const data = o.data ? JSON.parse(JSON.stringify(o.data)) : {};
  const busData = {};
  function guardThrow(tag) { if (throwOn.indexOf(tag) >= 0) throw new Error('boom-' + tag); }
  const WA = {
    settingsBus: o.noBus ? undefined : {
      read: function (reg) { return busData[reg.key] || {}; },
      normalize: function (reg, v) { return Object.assign({}, reg.def, v || {}); },
      saveOrThrow: function (reg, v) { if (o.readBackBroken) { busData[reg.key] = { enabled: !v.enabled }; return; } busData[reg.key] = Object.assign({}, v); }
    },
    registerModule: function () {}
  };
  const store = {
    get: function () { return data; },
    transact: function (fn) {
      const draft = JSON.parse(JSON.stringify(data));
      if (fn(draft) === false) return false;
      Object.keys(data).forEach(function (k) { delete data[k]; });
      Object.keys(draft).forEach(function (k) { data[k] = draft[k]; });
      return true;
    }
  };
  if (!o.noStore) WA.store = store;
  if (drop.indexOf('appearance') < 0) {
    WA.appearance = {
      read: function (who) {
        guardThrow('appearance');
        if (who === '阿岚') return { ok: true, who: '阿岚', formLabel: '清瘦', tier: 3, at: 5 };
        if (who === '无名') return { ok: false, reason: 'missing', who: who };
        return { ok: true, who: who, formLabel: '平常', tier: 1, at: 2 };
      }
    };
  }
  if (drop.indexOf('attireState') < 0) {
    WA.attireState = {
      read: function (who) {
        guardThrow('attireState');
        if (who === '阿岚') return { ok: true, who: '阿岚', outfitStyle: '短褐', at: 7 };
        return { ok: false, reason: 'unknown', who: who };
      }
    };
  }
  if (drop.indexOf('masks') < 0) {
    WA.masks = {
      read: function (who) {
        guardThrow('masks');
        if (who === '阿岚') return { ok: true, person: '阿岚', face: '商队伙计', tell: '左手旧伤' };
        return { ok: false, reason: 'missing', person: who };
      }
    };
  }
  if (drop.indexOf('personaAnchor') < 0) {
    WA.personaAnchor = {
      getAnchor: function (who) {
        guardThrow('personaAnchor');
        if (who === '阿岚') return { note: '护短', at: 3 };
        return null;
      }
    };
  }
  if (o.lexicon) WA.appearanceLexicon = { LEXICON: { eyes: [] } };
  return WA;
}
function load(src, WA) { vm.runInNewContext(src, { window: { WorldAxis: WA } }, { filename: 'identity-read.js' }); return WA; }
function scene(opt) { return load(SRC, mkWA(opt)); }

// ── D 引擎行为 ──────────────────────────────────────────────────
{
  const WA = scene({});
  const r = WA.identityRead.view('阿岚');
  a(r.ok === true && r.who === '阿岚' && r.total === 4 && r.card.sources.join(',') === 'appearance,attireState,masks,personaAnchor',
    'D1: 四段全在场 ⇒ total=4 且 sources 逐台点名（合读不是「有一堆字段」）');
  a(r.text === '清瘦 · 口径「商队伙计」 · 短褐',
    'D2: 合成像按材质排序拼一句话（脸 → 面具 → 衣），不是把四个读数原样倒出来');
  a(r.card.missing.length === 0, 'D3: 四段都在时 missing 必须为空（不许「点了名又说缺」）');
}
{
  const WA = scene({ drop: ['personaAnchor'] });
  const r = WA.identityRead.view('阿岚');
  a(r.card.missing.indexOf('personaAnchor') >= 0 && r.card.sources.indexOf('personaAnchor') < 0 && r.total === 3,
    'D4: 人设锚缺席 ⇒ 在 missing 里点名，且不计入 sources（不拿空串冒充有）');
}
{
  const WA = scene({});
  const r = WA.identityRead.view('无名');
  a(r.card.missing.indexOf('appearance') >= 0 && r.card.missing.indexOf('attireState') >= 0
    && r.card.missing.indexOf('masks') >= 0,
    'D5: 查无此人 ⇒ 三段都如实点名（四台各说各话，缺哪段报哪段）');
  a(r.text === '此人暂无可合读的形象段', 'D6: 一段都读不到时如实说「暂无可合读的形象段」，不编一句像样的描述');
}
{
  const WA = scene({ data: { appearance: { rows: [{ who: 'a' }, { who: 'b' }] }, attire: { rows: [{ who: 'a' }] }, masks: { rows: [{ person: 'a' }] }, personaAnchor: { anchors: { a: {} } } }, lexicon: true });
  const r = WA.identityRead.view();
  a(r.counts.appearance === 2 && r.counts.attire === 1 && r.counts.masks === 1 && r.counts.personaAnchor === 1 && r.counts.lexicon === true,
    'D7: 不传 who ⇒ 总账分项给数（各台立像人数分别可复算）');
  a(r.total === 2 && r.text.indexOf('立像 2 人') >= 0 && r.text.indexOf('换装 1 人') >= 0
    && r.text.indexOf('假面 1 张') >= 0 && r.text.indexOf('人设锚 1 条') >= 0,
    'D8: 总账一句话里每一档都写出来（不是只给一个最大数）');
}
{
  const WA = scene({});
  const r = WA.identityRead.view();
  a(r.total === 0 && r.text === '还没有人立像（appearance 尚无登记）',
    'D9: 空 store ⇒ 诚实空态（不编「已有 0 人」以外的任何像）');
}
{
  const WA = mkWA({});
  WA.settingsBus.saveOrThrow = function (reg, v) { WA.__saved = v; };
  WA.settingsBus.read = function () { return { enabled: false }; };
  const W2 = load(SRC, WA);
  const r = W2.identityRead.view('阿岚');
  a(r.enabled === false && r.reason === 'disabled' && r.text === '休眠' && r.total === 0,
    'D10: 关着时如实报 disabled + 休眠（不是默默给一个空像）');
}
{
  const WA = scene({});
  const w1 = WA.identityRead.view('阿岚');
  const w2 = WA.identityRead.view();
  a(w1.ok === true && w2.ok === true, 'D11: 带 who 不带 who 两个口都通');
  const st = WA.identityRead.stat();
  a(st.views === 2 && st.composites === 1, 'D12: 计数分开记 views / composites（合读了几次、几次是真的合成了像）');
  WA.identityRead.reset();
  a(WA.identityRead.stat().views === 0, 'D13: reset 清零');
}
{
  const WA = scene({ data: { appearance: { rows: [{ who: 'a' }] } } });
  const before = JSON.stringify(WA.store.get());
  WA.identityRead.view('阿岚');
  WA.identityRead.view();
  const after = JSON.stringify(WA.store.get());
  a(before === after, 'D14: 合读前后 store 快照逐字节相同（**零世界写**，头注说的就是它）');
}
{
  const WA = scene({});
  const s = WA.identityRead.setSettings({ enabled: false });
  a(s.ok === true && s.settings.enabled === false, 'D15: setSettings 写后回读一致才报成功');
  const s2 = WA.identityRead.setSettings({ enabled: true });
  a(s2.ok === true && WA.identityRead.view('阿岚').enabled === true, 'D16: 写回 true 后 view 立刻恢复（不是只写不生效）');
}
{
  const WA = scene({ readBackBroken: true });
  const s = WA.identityRead.setSettings({ enabled: false });
  a(s.ok === false && String(s.hint).indexOf('write-verify') === 0,
    'D17: 写后回读不一致 ⇒ 报 write-verify 失败（不假装写成功了）');
}

// ── E 边界 ──────────────────────────────────────────────────────
{
  const WA = scene({ throwOn: ['appearance', 'masks'] });
  let r = null, threw = false;
  try { r = WA.identityRead.view('阿岚'); } catch (e) { threw = true; }
  a(threw === false && r.ok === true && r.card.missing.indexOf('appearance') >= 0 && r.card.missing.indexOf('masks') >= 0,
    'E1: 两台 owner 抛错 ⇒ 不炸，且把这两台记进 missing（缺就要说缺）');
}
{
  const WA = scene({});
  const long = '这个人名字很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长';
  const r = WA.identityRead.view(long);
  a(r.who.length === 40, 'E2: who 超长裁到 40 字（不把 200 字的名字塞进读数）');
}
{
  const WA = scene({ noStore: true });
  let r = null, threw = false;
  try { r = WA.identityRead.view(); } catch (e) { threw = true; }
  a(threw === false && r.ok === true && r.total === 0 && r.text === '还没有人立像（appearance 尚无登记）',
    'E3: store 不可用时总账不炸且如实空态（不编一个「立像 0 人」以外的结论）');
}
{
  const WA = scene({ noBus: true });
  const r = WA.identityRead.view('阿岚');
  const s = WA.identityRead.setSettings({ enabled: false });
  a(r.ok === true && s.ok === false && String(s.hint).indexOf('settingsBus') >= 0,
    'E4: settingsBus 缺席时读口照常、写口如实失败（读不该被写的接线拖累）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
function missingNamed(src) {
  const WA = load(src, mkWA({ drop: ['personaAnchor'] }));
  const r = WA.identityRead.view('阿岚');
  return r.card.missing.indexOf('personaAnchor') >= 0;
}
{
  const s = cut(SRC, '    out.missing = missing;', '    out.missing = [];', 'missing');
  a(missingNamed(s) === false, 'N1: 缺席不点名 ⇒「缺哪段报哪段」变红');
  a(missingNamed(SRC) === true, 'N1b: 原版上同款判据为真（判据非恒假）');
}
function honestEmpty(src) {
  const WA = load(src, mkWA({}));
  return WA.identityRead.view().text === '还没有人立像（appearance 尚无登记）';
}
{
  const s = cut(SRC, "'还没有人立像（appearance 尚无登记）'", "'已经立好像了'", 'empty');
  a(honestEmpty(s) === false, 'N2: 空 store 编一个像 ⇒「空态必须诚实」变红');
  a(honestEmpty(SRC) === true, 'N2b: 原版上同款判据为真');
}
function sourcesNamed(src) {
  const WA = load(src, mkWA({}));
  const r = WA.identityRead.view('阿岚');
  return r.card.sources.length === 4 && r.total === 4;
}
{
  const s = cut(SRC, '    out.sources = sources;', '    out.sources = [];', 'sources');
  a(sourcesNamed(s) === false, 'N3: 不出处点名 ⇒「这个值来自哪几台」变红');
  a(sourcesNamed(SRC) === true, 'N3b: 原版上同款判据为真');
}
function countedRight(src) {
  const WA = load(src, mkWA({ data: { appearance: { rows: [{ who: 'a' }, { who: 'b' }] } } }));
  return WA.identityRead.view().counts.appearance === 2;
}
{
  const s = cut(SRC, '      appearance: appRows.length,', '      appearance: 0,', 'count');
  a(countedRight(s) === false, 'N4: 总账计数抹平 ⇒「分项人数可复算」变红');
  a(countedRight(SRC) === true, 'N4b: 原版上同款判据为真');
}
function disabledBlocked(src) {
  const WA = mkWA({});
  WA.settingsBus.read = function () { return { enabled: false }; };
  const W2 = load(src, WA);
  return W2.identityRead.view('阿岚').enabled === false;
}
{
  const s = cut(SRC, '    if (!cfg.enabled) { stat.refused++;', '    if (false) { stat.refused++;', 'disabled');
  a(disabledBlocked(s) === false, 'N5: 关着不拦 ⇒「关着如实报 disabled」变红');
  a(disabledBlocked(SRC) === true, 'N5b: 原版上同款判据为真');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);
