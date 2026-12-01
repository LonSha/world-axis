'use strict';
// WorldAxis tests/lens-knows-v33.js — V33 EX5（人物页「他知道什么」）+ EX6（此刻页镜头切换）
//   EX5 完成标志：同一事件，切换角色后可见内容不同，且与该人单人镜头下的注入正文一致。
//   EX6 完成标志：切换后下一次注入按新镜头读取，切换本身不推进世界。
//   单独跑：node tests/lens-knows-v33.js
require('./mock');
const fs = require('fs');
const path = require('path');
const W = require('./ui-gate-sync').fresh().WA;
const host = W.mainWin.SillyTavern.getContext();

let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log('  ✗ ' + name); } }
function eq(a, b, name) { ok(a === b, name + '（得到 ' + JSON.stringify(a) + '，期望 ' + JSON.stringify(b) + '）'); }
function need(c, what) { if (!c) throw new Error('setup failed: ' + what); }

W.store.init();
const A = '大师傅', B = '青年学徒', C = '边境守林人';
const ID = 'evt_lens_01';
W.store.transact(d => {
  d.people = d.people || {};
  for (const [name, loc] of [[A, '青石桥工坊'], [B, '青石桥工坊'], [C, '荒野营地']]) {
    d.people['p_' + name] = { id: 'p_' + name, name, location: loc, status: 'active', life: {} };
  }
  d.region = { currentPlace: '青石桥工坊', places: [{ id: 'town_workshop', name: '青石桥工坊', active: true }] };
  d.chronicle = [
    { id: ID, horizon: true, title: '仓门失守', summary: '守卫把钥匙递给内应', witnesses: ['p_' + B], at: 50 },
    { id: 'evt_hidden', horizon: true, title: '密会', summary: '不该出现', visibility: 'hidden', witnesses: ['p_' + A] }
  ];
  d.people['p_' + A].inbox = [{ ref: ID, text: '明早暂缓交货', stage: 'delivered', at: 60 }];
  return true;
});
W.epistemicView.registerBelief(C, ID, { source: 'rumor', summary: '听说商队改道', certainty: 'tentative', faithful: false });

const slots = new Map(), oldSet = host.setExtensionPrompt;
host.setExtensionPrompt = (key, text) => slots.set(key, text);
const prompt = () => { slots.clear(); W.render.applyInjections({ chat: [], injections: [] }); return Array.from(slots.values()).join('\n'); };
const people = () => W.panelPeoplePage.render();
// V34 EX5：卡片内层按来源分组也是 <details>，因此不能靠「第一个 </details>」截断；
// 这里按嵌套深度找到与 wa-people-knows 配对的那个闭合标签。
const knows = (html, who) => {
  const needle = '<details class="wa-people-knows" data-wa-knows="' + who + '">';
  const start = html.indexOf(needle);
  if (start < 0) return '';
  const from = start + needle.length;
  let i = from, depth = 1;
  while (depth > 0) {
    const nextOpen = html.indexOf('<details', i);
    const nextClose = html.indexOf('</details>', i);
    if (nextClose < 0) return html.slice(from);
    if (nextOpen >= 0 && nextOpen < nextClose) { depth += 1; i = nextOpen + 8; }
    else { depth -= 1; i = nextClose + 10; }
  }
  return html.slice(from, i - 10);
};
const strip = s => s.replace(/<[^>]+>/g, '');

try {
  // ── A：读口与标签同源 ──
  const AO = W.antiOmniscience;
  ok(typeof AO.perceivedLines === 'function', 'A1 antiOmniscience.perceivedLines 在位');
  const la = AO.perceivedLines(A), lb = AO.perceivedLines(B), lc = AO.perceivedLines(C);
  ok(la.some(l => l.basis === 'inbox' && l.text.includes('明早暂缓交货')), 'A2 大师傅：收到传讯');
  ok(!la.some(l => /守卫把钥匙/.test(l.text)), 'A3 大师傅看不到纪事原文');
  ok(!la.concat(lb, lc).some(l => /不该出现|密会/.test(l.text)), 'A4 hidden 纪事谁也看不到');
  ok(lc.some(l => l.label.includes('听到的传闻') && l.label.includes('待核') && l.text === '听说商队改道'), 'A5 守林人：传闻（待核）');
  ok(!lc.some(l => l.text.includes('明早暂缓交货')), 'A6 守林人看不到大师傅的信');
  eq(AO.perceivedLines('').length, 0, 'A7 无名 ⇒ 空');

  // ── B：人物页「他知道什么」随人而异 ──
  const html = people();
  const ka = strip(knows(html, A)), kc = strip(knows(html, C));
  ok(ka.includes('他知道什么') && ka.includes('明早暂缓交货'), 'B1 大师傅卡片列出收到的传讯');
  ok(kc.includes('听说商队改道') && !kc.includes('明早暂缓交货'), 'B2 守林人卡片只列他的传闻');
  ok(ka !== kc, 'B3 同一事件，换个人看到的不同');
  ok(!/守卫把钥匙递给内应/.test(ka + kc), 'B4 卡片不泄纪事原文给非目击者');

  // ── C：与注入正文一致（每人在单人限知镜头下的正文含其卡片的每一条）──
  W.render.setVisibility('antiOmniscience', true);
  W.render.setVisibility('letterPost', true);
  for (const who of [A, B, C]) {
    need(W.perspective.assign('工坊', 'limited', [who], { replace: true }).ok, 'assign ' + who);
    const text = prompt();
    const lines = AO.perceivedLines(who);
    ok(lines.every(l => text.includes('本视角' + l.label + '：' + l.text)), 'C1 ' + who + '：读口每条都在正文里');
    const cardItems = (knows(people(), who).match(/<li data-basis="[^"]*">[\s\S]*?<\/li>/g) || []).map(li => ({ letter: /data-basis="letter"/.test(li), text: strip(li) }));
    ok(cardItems.length > 0 || !lines.length, 'C1b ' + who + '：卡片有条目');
    ok(cardItems.every(it => text.includes(it.letter ? it.text : '本视角' + it.text)), 'C1c ' + who + '：卡片原文逐条出现在正文里（同一措辞）');
    const others = [A, B, C].filter(x => x !== who).flatMap(x => AO.perceivedLines(x)).filter(l => !lines.some(m => m.text === l.text));
    ok(others.every(l => !text.includes(l.text)), 'C2 ' + who + '：别人的条目不进正文');
  }

  // ── D：信 —— 经手的进卡片，在途标出，丢失只在全知面 ──
  const P = W.letterPost;
  const roundTo = n => W.store.transact(d => { d.evolution.round = n; return true; });
  const r0 = W.evolution.roundOf();
  const s1 = P.send({ from: C, to: B, content: '桥板换了新的', delay: 2 });
  const s2 = P.send({ from: A, to: B, content: '账本在我这', delay: 1 });
  ok(s1.ok && s2.ok, 'D0 两封信寄出');
  const pend = P.pendingFor(B);
  eq(pend.rows.filter(x => x.state === 'in-transit').length, 2, 'D1 学徒名下两封在途');
  let kb2 = knows(people(), B);
  ok(/还没到他手里的信/.test(kb2) && /在路上/.test(kb2), 'D2 卡片标出在途');
  ok(!/桥板换了新的|账本在我这/.test(kb2), 'D3 在途信的内容不进卡片');
  roundTo(r0 + 2);
  ok(P.deliver({ id: s1.id }).ok, 'D4 第一封送到');
  ok(P.deliver({ id: s2.id, verdict: 'lost' }).ok, 'D5 第二封丢了');
  kb2 = knows(people(), B);
  ok(kb2.includes('本人收到的信写道：桥板换了新的'), 'D6 收到的信进卡片（与 letterPost.buildBlock 同句）');
  ok(/data-omniscient="letter"[^>]*>[^<]*路上丢了/.test(kb2), 'D7 丢失的信标 data-omniscient');
  ok(!kb2.includes('账本在我这'), 'D8 丢失信的内容不进卡片');
  need(W.perspective.assign('工坊', 'limited', [B], { replace: true }).ok, 'assign B');
  const tb = prompt();
  ok(tb.includes('本人收到的信写道：桥板换了新的') && !tb.includes('账本在我这'), 'D9 学徒正文与卡片一致：收到的进、丢的不进');
  eq(P.pendingFor('').reason, 'missing-fields', 'D10 无名拒收');

  // ── E：perspective.reach 判据 ──
  const PL = W.perspective;
  ok(typeof PL.reach === 'function', 'E1 perspective.reach 在位');
  eq(PL.reach({ ok: true, lens: 'omniscient', persons: [A], scene: 's' }).omniscient, true, 'E2 全知放行');
  eq(PL.reach({ ok: true, lens: 'first', persons: [A], scene: 's' }).viewer, A, 'E3 第一人称单人 ⇒ viewer');
  eq(PL.reach({ ok: true, lens: 'limited', persons: [A, B], scene: 's' }).viewer, '', 'E4 多人限知不放私信');
  eq(PL.reach({ ok: true, lens: 'ensemble', persons: [A], scene: 's' }).viewer, '', 'E5 群像不放私信');
  eq(PL.reach({ ok: false, reason: 'no-scene' }).omniscient, false, 'E6 未登记不等于全知');

  // ── F：此刻页镜头卡与切换 ──
  const NP = W.panelNowPage;
  ok(/<h3>镜头<\/h3>/.test(NP.render()), 'F1 此刻页有镜头卡');
  const card0 = NP.lensCard();
  ok(/data-wa-lens="first"/.test(card0) && /data-wa-lens="limited"/.test(card0) && /data-wa-lens="omniscient"/.test(card0), 'F2 三档按钮');
  const roundBefore = W.evolution.roundOf();
  const chronBefore = JSON.stringify(W.store.get().chronicle);
  const sw = NP.switchLens('first', A, '工坊');
  ok(sw.ok && sw.lens === 'first', 'F3 切到第一人称·大师傅');
  eq(W.evolution.roundOf(), roundBefore, 'F4 切换不推进轮次');
  eq(JSON.stringify(W.store.get().chronicle), chronBefore, 'F5 切换不改纪事');
  ok(/当前镜头：第一人称 · 大师傅/.test(NP.lensCard()), 'F6 卡片显示当前镜头');
  ok(/只放大师傅本人/.test(NP.lensCard()), 'F7 卡片说明放行范围');
  let t = prompt();
  ok(t.includes('明早暂缓交货') && !t.includes('听说商队改道'), 'F8 下一次注入按新镜头（大师傅）读取');
  NP.switchLens('limited', C, '工坊');
  t = prompt();
  ok(t.includes('听说商队改道') && !t.includes('明早暂缓交货'), 'F9 切到守林人后注入随之改变');
  NP.switchLens('omniscient', C, '工坊');
  ok(/当前镜头：全知/.test(NP.lensCard()), 'F10 全知档显示');
  t = prompt();
  ok(/仓门失守|守卫把钥匙递给内应/.test(t), 'F11 全知档放行场外纪事');
  eq(W.evolution.roundOf(), roundBefore, 'F12 三次切换后轮次仍未动');
  eq(NP.switchLens('camera', A, '工坊').reason, 'missing-fields', 'F13 三档以外不经此卡切');
  eq(NP.switchLens('first', '', '工坊').reason, 'missing-fields', 'F14 无人不切');

  // ── G：按钮真绑 ──
  const nowSrc = fs.readFileSync(path.join(__dirname, '..', 'ui/pages/now-page.js'), 'utf8');
  ok(/function bindFerry\(root, onPromise\) \{\s*bindLens\(root\);/.test(nowSrc), 'G1 面板绑此刻页时连带绑镜头按钮');
  ok(/WA\.perspective\.assign\(/.test(nowSrc) && !/d\.perspective|draft\.perspective/.test(nowSrc), 'G2 切换只走 perspective.assign');

  // ── H：转义与关闭 ──
  W.store.transact(d => { d.people.p_x = { id: 'p_x', name: '<img src=x>', status: 'active', life: {} }; return true; });
  ok(!NP.lensCard().includes('<img src=x>') && !people().includes('<img src=x>'), 'H1 人名经转义');
  W.store.transact(d => { delete d.people.p_x; return true; });
  PL.setSettings({ enabled: false });
  eq(NP.lensCard(), '', 'H2 视角锁关闭 ⇒ 不出镜头卡');
  PL.setSettings({ enabled: true });

  // ── I：源码同源 ──
  const inj = fs.readFileSync(path.join(__dirname, '..', 'render/inject.js'), 'utf8');
  ok(inj.includes('WA.perspective.reach(pov)'), 'I1 注入链读 perspective.reach');
  ok(!/pov\.lens === 'limited' \|\| pov\.lens === 'first'/.test(inj), 'I2 注入链不再自写放行判据');
  const ao = fs.readFileSync(path.join(__dirname, '..', 'engines/anti-omniscience.js'), 'utf8');
  eq((ao.match(/本人判断/g) || []).length, 1, 'I3 来源标签表只有一份');
  const pp = fs.readFileSync(path.join(__dirname, '..', 'ui/pages/people-page.js'), 'utf8');
  ok(pp.includes('WA.antiOmniscience.perceivedLines(name)') && !/亲见|本人判断/.test(pp), 'I4 人物页不自写标签');
  // ── J：V34 EX5 知情来源分组（目击 / 收信 / 事实 / 判断 各自折叠）──
  //   分组只是排版：不改读口、不改镜头权限、不写存档。
  const snapJ = JSON.stringify(W.store.get());
  const kj = strip(knows(people(), A));
  const kjb = strip(knows(people(), B));
  eq(JSON.stringify(W.store.get()), snapJ, 'J0 分组渲染不写存档');
  ok(/收信（\d+）/.test(kj) && kj.includes('明早暂缓交货'), 'J1 收到的消息归到「收信」并带条数');
  ok(/目击（\d+）/.test(kjb) && kjb.includes('亲见'), 'J2 亲眼所见归到「目击」（标签仍是读口那份「亲见」）');
  ok(!kjb.includes('明早暂缓交货'), 'J3 分组不串人（目击者看不到别人的收信）');
  const kc2 = strip(knows(people(), C));
  ok(/判断（\d+）/.test(kc2) && !kc2.includes('明早暂缓交货'), 'J4 分组后仍随人而异（守林人看不到别人的信）');
  const beforeJ = JSON.stringify(AO.perceivedLines(A));
  people();
  eq(JSON.stringify(AO.perceivedLines(A)), beforeJ, 'J5 渲染不改变读口（权限只由读口决定）');
} finally {
  host.setExtensionPrompt = oldSet;
}

console.log(fail ? 'LENS-KNOWS-V33: FAIL ' + fail + ' / pass ' + pass : 'LENS-KNOWS-V33: pass（' + pass + ' 项）');
if (fail) process.exitCode = 1;
