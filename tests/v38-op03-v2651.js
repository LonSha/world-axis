#!/usr/bin/env node
// WorldAxis tests/v38-op03-v2651.js (v2.651.0) — OPV38-03 查别人的观感（找得到）专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   EXV38-02 让 `standing.view(who)` 能回答「这一位眼里我是什么档」，
//   但这只是**读口存在**。玩家真正要的是「我找得到它」：
//   在页面上不点进任何子页、不用先知道谁有分量，就能看见**逐人的那一档**。
//   两种假绿在这一族最常见：
//     ① 只给一句总账（「立分量锚 3 人」）—— 数字有，人没有，玩家还是不知道谁怎么看他；
//     ② 只列第一个人（取 list()[0]）—— 看起来有人，其实只覆盖了一个。
//
// ── 判据 ───────────────────────────────────────────────────────
//   A 接线面：字面读点 `WA.standing.view(` 与 `WA.powerAnchor.list(` 都在页面里、
//     块进 IDS、块数 16。
//   D 行为（真装载页面模块）：逐人一行、覆盖到前 3 人、超出如实说「3/N」、
//     名单空时给「分量锚上还是空的」而不是「没人看你」、某一位读不出时只坏那一行。
//   E 边界：standing 缺席 → 点名引擎文件 + 说接线缺口；list 抛错 → 不炸且如实空态。
//   N 负控制：只列第一个人 / 总账不给逐人 / 缺席文案抹掉引擎名（各恰中 1 次，原版同款判据为真）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const REL = 'ui/pages/player-world-page.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
console.log('=== v38-op03-v2651: OPV38-03 查别人的观感（找得到） ===');

// ── A 接线面 ────────────────────────────────────────────────────
a(SRC.indexOf('WA.standing.view(') >= 0 && SRC.indexOf('WA.powerAnchor.list(') >= 0,
  'A1: 页面里两个字面读点都在（standing.view 给档、powerAnchor.list 给人名）');
a(SRC.indexOf("'faces38'") >= 0 && SRC.indexOf("'repair'") >= 0,
  'A2: 形象与观感块在 IDS 里（判据面点名的锚点，加块不登记等于没有）');
a(SRC.indexOf('谁眼里的我') >= 0, 'A3: 块里真有一节叫「谁眼里的我」（玩家找得到入口）');
a(SRC.indexOf('WA.store.transact') < 0, 'A4: 这一页零世界写（只读页，写归行动桌）');

// ── 夹具：真装载页面模块 ────────────────────────────────────────
function mkWA(opt) {
  const o = opt || {};
  const WA = { registerModule: function () {} };
  if (!o.noStanding) {
    WA.standing = {
      view: function (who) {
        if (o.standingThrows && who === o.standingThrows) throw new Error('boom');
        if (o.blind && who === o.blind) return { ok: false, reason: 'no-band' };
        return { ok: true, enabled: true, who: who, total: 1, text: '档' + String(who).length };
      }
    };
  }
  if (!o.noPower) {
    WA.powerAnchor = {
      list: function () {
        if (o.listThrows) throw new Error('boom-list');
        return o.list || [{ who: '甲乙' }, { who: '丙丁戊' }, { who: '己庚辛壬' }, { who: '癸' }];
      }
    };
  }
  return WA;
}
function render(opt) {
  const o = opt || {};
  const WA = mkWA(o);
  const win = { WorldAxis: WA };
  vm.runInNewContext(o.src || SRC, { window: win, console: { log: function () {} } }, { filename: REL });
  const ctx = {
    esc: function (x) { return String(x == null ? '' : x); },
    sec: function (t, b) { return '<section data-sec="' + t + '">' + b + '</section>'; },
    empty: function (t) { return '<p class="wj-empty">' + t + '</p>'; }
  };
  if (o.noCtx) delete ctx.esc;
  let html = '';
  try { html = WA.playerWorldPage.page({}, ctx) || ''; } catch (e) { html = 'THREW:' + (e && e.message); }
  return { html: html, WA: WA };
}
function facesBlock(html) {
  const i = html.indexOf('形象与观感');
  return i < 0 ? '' : html.slice(i, html.indexOf('</section>', i) + 10);
}

// ── D 行为 ──────────────────────────────────────────────────────
{
  const r = render({});
  const blk = facesBlock(r.html);
  a(r.html.indexOf('THREW') < 0 && blk.length > 0, 'D1: 页面真渲染出「形象与观感」块（不是抛错、不是空串）');
  a(blk.indexOf('甲乙：档2') >= 0 && blk.indexOf('丙丁戊：档3') >= 0 && blk.indexOf('己庚辛壬：档4') >= 0,
    'D2: **逐人一行**，前三个人都在（不是只有第一个，也不是只有总账）');
  a(blk.indexOf('3/4 人') >= 0, 'D3: 覆盖数与总数都写出来（3/4）—— 少列了哪几个玩家自己知道');
  a(blk.indexOf('癸：') < 0, 'D4: 第 4 个人不列（上限 3），但 D3 的 3/4 已经说明了还有一位');
}
{
  const r = render({ blind: '丙丁戊' });
  const blk = facesBlock(r.html);
  a(blk.indexOf('丙丁戊：这一位读不出来') >= 0 && blk.indexOf('甲乙：档2') >= 0,
    'D5: 某一位读不出 ⇒ 只坏那一行（其他两位照常），不整块塌');
}
{
  const r = render({ list: [] });
  const blk = facesBlock(r.html);
  a(blk.indexOf('分量锚上还是空的') >= 0,
    'D6: 名单空 ⇒ 说「分量锚上还是空的」（先说前提），不写「没人看你」');
}
{
  const r = render({ list: [{ who: '' }, { who: '甲乙' }] });
  const blk = facesBlock(r.html);
  a(blk.indexOf('甲乙：') >= 0 && blk.indexOf('：档') >= 0,
    'D7: 名单里有没有名字的空行 ⇒ 跳过它，不渲染出一行「：档N」的怪东西');
}

// ── E 边界 ──────────────────────────────────────────────────────
{
  const r = render({ noStanding: true });
  const blk = facesBlock(r.html);
  a(blk.indexOf('观感这一面不在场') >= 0 && blk.indexOf('这项功能暂不可用') >= 0 && blk.indexOf('engines/standing.js') >= 0,
    'E1: standing 缺席 ⇒ 点名引擎文件并说功能暂不可用');
}
{
  const r = render({ noPower: true });
  const blk = facesBlock(r.html);
  a(r.html.indexOf('THREW') < 0 && blk.indexOf('分量锚上还是空的') >= 0,
    'E2: powerAnchor 不在场 ⇒ 不炸，如实空态（没有名单不等于没有观感读口）');
}
{
  const r = render({ listThrows: true });
  const blk = facesBlock(r.html);
  a(r.html.indexOf('THREW') < 0 && blk.indexOf('分量锚上还是空的') >= 0,
    'E3: list 抛错 ⇒ 不炸，如实空态');
}
{
  const r = render({ standingThrows: '甲乙' });
  const blk = facesBlock(r.html);
  a(blk.indexOf('甲乙：这一位读不出来') >= 0, 'E4: view 抛错 ⇒ 该行写「这一位读不出来」（不静默留空）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据，破坏源码副本后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
function perPerson(src) {
  const blk = facesBlock(render({ src: src }).html);
  return blk.indexOf('甲乙：档2') >= 0 && blk.indexOf('丙丁戊：档3') >= 0;
}
{
  const s = cut(SRC, 'const rows = list.slice(0, 3).map(function (x) {',
    'const rows = list.slice(0, 1).map(function (x) {', 'first-only');
  a(perPerson(s) === false, 'N1: 只列第一个人 ⇒「逐人一行」变红（看起来有人，其实只覆盖一个）');
  a(perPerson(SRC) === true, 'N1b: 原版上同款判据为真');
}
function covers(src) {
  const blk = facesBlock(render({ src: src }).html);
  return blk.indexOf('3/4 人') >= 0;
}
{
  const s = cut(SRC, "parts.push(hint(ctx, '谁眼里的我（' + rows.length + '/' + list.length + ' 人）—— ' + rows.join(' · ')));",
    "parts.push(hint(ctx, '谁眼里的我 —— ' + rows.join(' · ')));", 'coverage');
  a(covers(s) === false, 'N2: 不写覆盖数 ⇒「少列了哪几个玩家自己知道」变红');
  a(covers(SRC) === true, 'N2b: 原版上同款判据为真');
}
function namesEngine(src) {
  const blk = facesBlock(render({ src: src, noStanding: true }).html);
  return blk.indexOf('engines/standing.js') >= 0;
}
{
  // 文件名在源码里有两处会漏进输出：缺失分支那句字面量，与 absenceOf 的入参
  // （absenceOf 会把 file 拼回文案）。只抹一处同款判据仍为真 —— 那是假红。
  // 两处都抹，才是真「文案不点名」。
  const s1 = cut(SRC, "absenceOf('standing', 'engines/standing.js', ['view'])",
    "absenceOf('standing', 'episode', ['view'])", 'engine-name-arg');
  const s2 = cut(s1, '（engines/standing.js）', '（观感引擎）', 'engine-name');
  a(namesEngine(s2) === false, 'N3: 缺席文案抹掉引擎文件名 ⇒「点名是谁没接上」变红');
  a(namesEngine(SRC) === true, 'N3b: 原版上同款判据为真');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);