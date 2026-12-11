'use strict';
/**
 * V40 OPV40-11 专项锁（v2.654.0）
 *   铺陈页（ui/pages/player-stitch-page.js）「支线发芽」段：
 *   以前只有 `threadSprout.stat()` 的三个计数，现在三栏逐条。
 *
 * 关注四件事：**四态分明、噪点只报数量、逐栏有界、零写**。
 * 特别钉住两条反向判据（这两条才是本段存在的理由）：
 *   ① 噪点标题**不得**出现在玩家面（被筛掉的引子不是世界里的线）；
 *   ② 读口抛错/返回非对象**不得**落成「现在没有枝」这种空态（把读不到说成没有）。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

function makeCtx() {
  return {
    esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '"' }[c];
    }); },
    sec: function (title, body) { return '<section><h3>' + title + '</h3>' + (body || '') + '</section>'; },
    empty: function (t) { return '<p class="empty">' + t + '</p>'; }
  };
}

/** 只装这一页；threadSprout 按用例注入。 */
function boot(sprout) {
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  if (sprout !== undefined) WA.threadSprout = sprout;
  vm.createContext(ctx);
  vm.runInContext(source('ui/pages/player-stitch-page.js'), ctx, { filename: 'ui/pages/player-stitch-page.js' });
  return { WA: WA, html: ctx.WorldAxis.playerStitchPage.page({}, makeCtx()) };
}

const ST = { sprouted: 4, hooked: 2, closed: 1, dropped: 0, refused: 0, lastReason: '' };
function sproutOf(view) {
  const ns = { stat: function () { return Object.assign({}, ST); }, getSettings: function () { return { enabled: true }; }, calls: 0 };
  if (view) ns.view = function () { ns.calls++; return view(); };
  return ns;
}
function sectOf(html) {
  const i = html.indexOf('<h3>支线发芽</h3>');
  if (i < 0) return '';
  const j = html.indexOf('</section>', i);
  return html.slice(i, j < 0 ? html.length : j);
}

// ── A 缺席：引擎没装 ──
const A = boot(undefined);
a(/支线发芽[\s\S]*未装载/.test(sectOf(A.html)), 'A1 引擎缺席时点名未装载');

// ── B 在场但缺 view ──
const B = boot(sproutOf(null));
a(sectOf(B.html).indexOf('明细读口缺席') >= 0, 'B1 缺 view 时明说读口缺席（不落空态）');
a(sectOf(B.html).indexOf('上面的计数不是明细') >= 0, 'B2 缺席时说明计数仍在、明细不在');

// ── C 读口抛错 ──
const C = boot(sproutOf(function () { throw new Error('boom-11'); }));
a(sectOf(C.html).indexOf('支线明细读数失败') >= 0, 'C1 抛错如实报');
a(sectOf(C.html).indexOf('boom-11') >= 0, 'C2 抛错带原因');
a(sectOf(C.html).indexOf('现在没有候着的枝。') < 0, 'C3 抛错不得落成「没有枝」');

// ── D 返回非对象 ──
const D = boot(sproutOf(function () { return null; }));
a(sectOf(D.html).indexOf('没给出三栏') >= 0, 'D1 返回非对象如实报');
a(sectOf(D.html).indexOf('现在没有候着的枝。') < 0, 'D2 返回非对象不得落成「没有枝」');

// ── E 读到空（三栏都在、都是空） ──
const E = boot(sproutOf(function () { return { candidates: [], live: [], noise: [] }; }));
a(sectOf(E.html).indexOf('现在没有候着的枝。') >= 0, 'E1 空候选说清是空的');
a(sectOf(E.html).indexOf('现在没有正在跑的枝。') >= 0, 'E2 空进行中');
a(sectOf(E.html).indexOf('还没有被筛掉的引子。') >= 0, 'E3 空噪点');

// ── F 正常：候选 2 / 进行中 1 / 噪点 3 ──
const F = boot(sproutOf(function () {
  return {
    candidates: [
      { id: 's1', title: '后巷的药箱', hook: '有人把药箱落在你门口', cost: '替人背事' },
      { id: 's2', title: '替李婆寻人', hook: '她孙子三天没回' }
    ],
    live: [{ id: 's3', title: '河埠的夜谈', hook: '船夜里靠岸却不卸货' }],
    noise: [{ id: 'n1', title: '噪点甲' }, { id: 'n2', title: '噪点乙' }, { id: 'n3', title: '噪点丙' }]
  };
}));
const fsect = sectOf(F.html);
a(fsect.indexOf('后巷的药箱') >= 0 && fsect.indexOf('替李婆寻人') >= 0, 'F1 候选逐条列');
a(fsect.indexOf('河埠的夜谈') >= 0, 'F2 进行中逐条列');
a(fsect.indexOf('钩子：有人把药箱落在你门口') >= 0, 'F3 带钩子');
a(fsect.indexOf('代价：替人背事') >= 0, 'F4 带代价');
a(fsect.indexOf('另有 3 条被筛掉的引子') >= 0, 'F5 噪点只报数量');
a(fsect.indexOf('噪点甲') < 0 && fsect.indexOf('噪点乙') < 0 && fsect.indexOf('噪点丙') < 0, 'F6 噪点标题不得出现在玩家面');

// ── G 逐栏有界：候选 7 条只列 5 ──
const many = [];
for (let i = 0; i < 7; i++) many.push({ id: 'c' + i, title: '候选' + i });
const G = boot(sproutOf(function () { return { candidates: many, live: [], noise: [] }; }));
const gsect = sectOf(G.html);
a((gsect.match(/<li>/g) || []).length === 5, 'G1 逐栏只列 5 条');
a(gsect.indexOf('另有 2 条未列出') >= 0, 'G2 超出如实报未列数');

// ── H 零写 / 只读一次 ──
const H = boot(sproutOf(function () { return { candidates: [], live: [], noise: [] }; }));
a(H.WA.threadSprout.calls === 1, 'H1 view() 每次渲染只读一次');
a(H.WA.store === undefined, 'H2 本页不碰 store（零写的前提）');
a(sectOf(H.html).indexOf('发出 4') >= 0, 'H3 原计数仍在（明细是追加不是替换）');

// ── I 静态接线 ──
const src = source('ui/pages/player-stitch-page.js');
a(/function sproutDetail\(ctx\)/.test(src), 'I1 sproutDetail 定义在');
a(/refusedLine\(ctx, st\) \+ sproutDetail\(ctx\)/.test(src), 'I2 blockSprout 末尾调 sproutDetail');
a(/WA\.threadSprout\.view\(\)/.test(src), 'I3 真读 threadSprout.view()');
a(src.indexOf('transact') < 0, 'I4 本页零 transact');
a(src.indexOf('Math.random') < 0, 'I5 零随机（读数可复算）');

console.log('V40 OPV40-11: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);
