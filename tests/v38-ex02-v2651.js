#!/usr/bin/env node
// WorldAxis tests/v38-ex02-v2651.js (v2.651.0) — EXV38-02 观感/名声 专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `power-anchor` 只给「分量」（tier / lo~hi / band / 盲区），`spotlight` 只给「被谁
//   注视」，**没有一台回答「这份分量落到我身上，此时此刻是什么观感」**。
//   而这一族最容易出的假绿，是**拿派生冒充真评价**：把 powerAnchor 的 band 直接
//   改名叫「名声」，从此所有人的评价都等于战力档 —— 看起来有数，实际上没有来源。
//   本锁就把这条边界钉住：必须**明写 derivedFrom**、必须**明写真评价属 K3（V39）**。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：导出面 / 零 localStorage / 零 transact / 真 WA 调用 / 头注写派生边界。
//   D 引擎行为：六档分档 / 区间与盲区透传 / 派生标注 / 查无分量不编 / 未装载不编 /
//     总账 / 空账 / 关着如实报 / 写后回读 / 计数与清零。
//   E 边界：owner 抛错不炸 / band 未知用 tier 兜底 / 超长裁剪 / list 抛错不炸。
//   N 负控制：六档抹平 / 不写 derivedFrom / 查无分量编一档 / 未装载报在场 / note 抹掉 K3。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const SRC = fs.readFileSync(path.join(BASE, 'engines/standing.js'), 'utf8');
console.log('=== v38-ex02-v2651: EXV38-02 观感/名声 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(['view: view', 'getSettings: settings', 'setSettings: setSettings', 'reset: reset', 'stat: function ()']
  .every(function (k) { return SRC.indexOf(k) >= 0; }),
  'A1: 五个口各就各位（view / getSettings / setSettings / reset / stat）');
a(SRC.indexOf('localStorage') < 0, 'A2: 零 localStorage');
a(SRC.indexOf('transact(') < 0, 'A3: 零 transact —— 观感是派生读，不是第二处世界写');
a(SRC.indexOf('WA.powerAnchor.get') >= 0 && SRC.indexOf('WA.powerAnchor.list') >= 0,
  'A4: 只从**真 powerAnchor** 取分量（不是自记一份档位表）');
a(SRC.indexOf("derivedFrom: 'powerAnchor'") >= 0 && SRC.indexOf('K3') >= 0 && SRC.indexOf('V39') >= 0,
  'A5: 头注与返回值都写明「这是派生，不是真评价；真评价属 K3（V39）」');

// ── 夹具 ────────────────────────────────────────────────────────
function mkWA(opt) {
  const o = opt || {};
  const busData = {};
  const WA = {
    settingsBus: o.noBus ? undefined : {
      read: function (reg) { return busData[reg.key] || {}; },
      normalize: function (reg, v) { return Object.assign({}, reg.def, v || {}); },
      saveOrThrow: function (reg, v) { if (o.readBackBroken) { busData[reg.key] = { enabled: !v.enabled }; return; } busData[reg.key] = Object.assign({}, v); }
    },
    registerModule: function () {}
  };
  if (o.disabled) WA.settingsBus.read = function () { return { enabled: false }; };
  if (!o.noPower) {
    WA.powerAnchor = {
      get: function (who) {
        if (o.throwOn === 'get') throw new Error('boom-get');
        if (who === '查无') return { ok: false, reason: 'not-found', who: who };
        if (who.indexOf('band') === 0) {
          const b = Number(who.slice(4));
          return { ok: true, who: who, tier: b, lo: 10 + b, hi: 20 + b, band: b, style: 's' + b, weakpoints: [] };
        }
        if (who === '怪档') return { ok: true, who: '怪档', tier: 7, lo: 1, hi: 2, band: null };
        return { ok: true, who: who, tier: 3, lo: 40, hi: 60, band: 2, style: '重守', weakpoints: ['背身慢', '不擅群战'] };
      },
      list: function () {
        if (o.throwOn === 'list') throw new Error('boom-list');
        return o.list || [{ who: '阿岚', tier: 3, lo: 40, hi: 60 }];
      }
    };
  }
  return WA;
}
function load(src, WA) { vm.runInNewContext(src, { window: { WorldAxis: WA } }, { filename: 'standing.js' }); return WA; }
function scene(opt) { return load(SRC, mkWA(opt)); }

// ── D 引擎行为 ──────────────────────────────────────────────────
{
  const WA = scene({});
  const want = [
    [0, '无足轻重'], [1, '稍有名声'], [2, '举足轻重'],
    [3, '一方人物'], [4, '执牛耳者'], [5, '如日中天']
  ];
  let okAll = true, detail = [];
  want.forEach(function (p) {
    const r = WA.standing.view('band' + p[0]);
    const hit = r.ok === true && r.standing && r.standing.band === p[0] && r.standing.bandText === p[1] && r.text.indexOf(p[1]) === 0;
    if (!hit) { okAll = false; detail.push('band' + p[0] + '=>' + (r.standing && r.standing.bandText)); }
  });
  a(okAll, 'D1: 六个档位逐档给不同措辞（0 无足轻重 … 5 如日中天）' + (okAll ? '' : ' — ' + detail.join(',')));
}
{
  const WA = scene({});
  const r = WA.standing.view('阿岚');
  a(r.ok === true && r.standing.range === '40~60' && r.standing.style === '重守'
    && r.standing.weakpoints.join(',') === '背身慢,不擅群战',
    'D2: 区间 / 风格 / 盲区原样透传（观感不是只有一个档名）');
  a(r.text === '举足轻重（40~60）', 'D3: 一句话里档名与区间同时在场（可复算「凭什么这一档」）');
  a(r.sources.join(',') === 'powerAnchor' && r.rows.length === 1 && r.rows[0].source === 'powerAnchor',
    'D4: 出处逐条点名 powerAnchor（这个读数来自哪一台）');
}
{
  const WA = scene({});
  const r = WA.standing.view('阿岚');
  a(r.standing.derivedFrom === 'powerAnchor', 'D5: standing 明写 derivedFrom=powerAnchor（派生不许装成本源）');
  a(String(r.standing.note).indexOf('派生') >= 0 && String(r.standing.note).indexOf('K3') >= 0
    && String(r.standing.note).indexOf('V39') >= 0,
    'D6: note 里同时写出「这是派生」与「真评价属 K3（V39）」（留面写进读数，不写在注释里糊过去）');
}
{
  const WA = scene({});
  const r = WA.standing.view('查无');
  a(r.ok === true && r.text === '查无分量' && r.standing === null && r.total === 0,
    'D7: 查无此人 ⇒ 如实「查无分量」，standing=null（不补一档像样的评价）');
  a(String(r.note).indexOf('not-found') >= 0 && String(r.note).indexOf('不编') >= 0,
    'D8: 查无时把 owner 的 reason 带出来并写明「不编评价」');
}
{
  const WA = scene({ noPower: true });
  const r = WA.standing.view('阿岚');
  a(r.ok === true && r.text === '未装载' && r.total === 0 && r.standing === undefined,
    'D9: powerAnchor 不在场 ⇒ 「未装载」，不补默认档');
}
{
  const WA = scene({ list: [] });
  const r = WA.standing.view();
  a(r.text === '还没有人立分量锚（powerAnchor 尚无登记）' && r.total === 0,
    'D10: 空账 ⇒ 诚实空态（不写「观感良好」）');
}
{
  const WA = scene({ list: [{ who: 'a' }, { who: 'b' }, { who: 'c' }] });
  const r = WA.standing.view();
  a(r.total === 3 && r.text === '立分量锚 3 人', 'D11: 总账给人数（不传 who 时数得清）');
}
{
  const WA = scene({ disabled: true });
  const r = WA.standing.view('阿岚');
  a(r.enabled === false && r.reason === 'disabled' && r.text === '休眠' && r.total === 0,
    'D12: 关着时如实报 disabled + 休眠');
}
{
  const WA = scene({});
  const s = WA.standing.setSettings({ enabled: false });
  a(s.ok === true && s.settings.enabled === false, 'D13: setSettings 写后回读一致才报成功');
  a(WA.standing.view('阿岚').enabled === false, 'D14: 关掉后 view 立刻断（不是只写不生效）');
  WA.standing.setSettings({ enabled: true });
  a(WA.standing.view('阿岚').enabled === true, 'D15: 再开回来立刻恢复');
}
{
  const WA = scene({ readBackBroken: true });
  const s = WA.standing.setSettings({ enabled: false });
  a(s.ok === false && String(s.hint).indexOf('write-verify') === 0, 'D16: 写后回读不一致 ⇒ write-verify 失败');
}
{
  const WA = scene({});
  WA.standing.view('阿岚');
  WA.standing.view();
  WA.standing.view('查无');
  const st = WA.standing.stat();
  a(st.views === 3 && st.composites === 1, 'D17: 计数分开记 views / composites（查到人且派生成功才算合成）');
  WA.standing.reset();
  a(WA.standing.stat().views === 0 && WA.standing.stat().composites === 0, 'D18: reset 清零');
}

// ── E 边界 ──────────────────────────────────────────────────────
{
  const WA = scene({ throwOn: 'get' });
  let r = null, threw = false;
  try { r = WA.standing.view('阿岚'); } catch (e) { threw = true; }
  a(threw === false && r.ok === true && r.text === '查无分量',
    'E1: owner.get 抛错 ⇒ 不炸，按「查无分量」如实报（不编、不抛给调用方）');
}
{
  const WA = scene({});
  const r = WA.standing.view('怪档');
  a(r.standing.bandText === '档 7' && r.text.indexOf('档 7') === 0,
    'E2: band 未知 ⇒ 用 tier 兜底成「档 7」（不静默给「未知」忽悠过去）');
}
{
  const WA = scene({});
  const long = '这个名字很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长';
  const r = WA.standing.view(long);
  a(r.who.length === 60, 'E3: who 超长裁到 60 字');
}
{
  const WA = scene({ throwOn: 'list' });
  let r = null, threw = false;
  try { r = WA.standing.view(); } catch (e) { threw = true; }
  a(threw === false && r.ok === true && r.total === 0 && r.text.indexOf('还没有人立分量锚') >= 0,
    'E4: owner.list 抛错 ⇒ 总账不炸且如实空态');
}
{
  const WA = scene({ noBus: true });
  const r = WA.standing.view('阿岚');
  const s = WA.standing.setSettings({ enabled: false });
  a(r.ok === true && s.ok === false && String(s.hint).indexOf('settingsBus') >= 0,
    'E5: settingsBus 缺席时读照常、写如实失败');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
// 破坏副本可能直接抛错（判据被删掉后下游读到 null）——**抛错也算红**，
// 但必须由这条判据自己判红，不能把整份测试炸掉（炸掉 = 后面的判据全没跑，等于假绿）。
function safe(fn) { try { return fn(); } catch (e) { return false; } }
function bandsDiffer(src) {
  return safe(function () {
    const WA = load(src, mkWA({}));
    const t0 = WA.standing.view('band0').standing.bandText;
    const t5 = WA.standing.view('band5').standing.bandText;
    return t0 === '无足轻重' && t5 === '如日中天' && t0 !== t5;
  });
}
{
  const s = cut(SRC, "      case 0: bandText = '无足轻重'; break;", "      case 0: bandText = '如日中天'; break;", 'band');
  a(bandsDiffer(s) === false, 'N1: 首档抄成末档（档位抹平）⇒「六档各说各话」变红');
  a(bandsDiffer(SRC) === true, 'N1b: 原版上同款判据为真');
}
function derivedMarked(src) {
  return safe(function () {
    const WA = load(src, mkWA({}));
    return WA.standing.view('阿岚').standing.derivedFrom === 'powerAnchor';
  });
}
{
  const s = cut(SRC, "      derivedFrom: 'powerAnchor',", "      derivedFrom: 'self',", 'derived');
  a(derivedMarked(s) === false, 'N2: 不写 derivedFrom ⇒「派生不许装本源」变红');
  a(derivedMarked(SRC) === true, 'N2b: 原版上同款判据为真');
}
function notFoundHonest(src) {
  return safe(function () {
    const WA = load(src, mkWA({}));
    const r = WA.standing.view('查无');
    return r.text === '查无分量' && r.standing === null;
  });
}
{
  const s = cut(SRC, '      if (!r || r.ok === false) {', '      if (false) {', 'notfound');
  a(notFoundHonest(s) === false, 'N3: 查无分量编一档 ⇒「不编评价」变红');
  a(notFoundHonest(SRC) === true, 'N3b: 原版上同款判据为真');
}
function absentHonest(src) {
  return safe(function () {
    const WA = load(src, mkWA({ noPower: true }));
    return WA.standing.view('阿岚').text === '未装载';
  });
}
{
  const s = cut(SRC, "text: '未装载'", "text: '在场'", 'absent');
  a(absentHonest(s) === false, 'N4: 未装载当在场 ⇒「缺就不许报有」变红');
  a(absentHonest(SRC) === true, 'N4b: 原版上同款判据为真');
}
function k3Left(src) {
  return safe(function () {
    const WA = load(src, mkWA({}));
    return String(WA.standing.view('阿岚').standing.note).indexOf('K3') >= 0;
  });
}
{
  const s = cut(SRC, "      note: '这是由「分量」派生的观感，不是在背后怎么议论我；真评价属 K3（V39）'", "      note: ''", 'note');
  a(k3Left(s) === false, 'N5: note 抹掉 K3 留面 ⇒「真评价属 V39」变红');
  a(k3Left(SRC) === true, 'N5b: 原版上同款判据为真');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);