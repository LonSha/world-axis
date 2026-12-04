'use strict';
/**
 * tests/story-continuity-v2625.js — R305 叙事闭环三件专锁（SNS-2 / SNS-3 / SNS-4）
 *
 * 三件是一条链上的三个断点，缺任一就等于没接：
 *   A（EX-8 失约回声）：失约过去只留匿名环境痕迹 + 每轮临时文本，**没有账指向等的人**；
 *     于是重逢时「他记得你放过鸽子」没有依据。锁：失约 → breach_trust 记恨 → 幂等 →
 *     owner 缺席如实 refused（不伪造记恨）。
 *   B（EX-1→EX-3 推进留痕）：stage 推进只在推演提示里写一行，玩家侧零痕迹；
 *     于是「世界在动」与「世界没动」在正文里长得一样。锁：可见暗流推进必留痕 →
 *     同轮不重复 → **hidden 推进不留痕**（留痕等于剧透）。
 *   C（OP-8·OP-9 玩家视图）：三组证据读数都在，但玩家看不到。锁：三行固定顺序 →
 *     读数必须翻译成中文词（不许漏英文 verdict）→ 「我的」页真渲染出这一段。
 *
 * 负控（人工做，做完还原）：
 *   ① 删掉 echoMissed 里 recordGrudge 那几行 ⇒ A1 红；
 *   ② 去掉 echoMissed 的 `x.echoAt` 判断 ⇒ A2 红（同一笔反复记恨）；
 *   ③ 把 emitTraces 的 VISIBLE 判断删掉 ⇒ B3 红（hidden 暗流被剧透）；
 *   ④ 把 playerEvidence 从 journal-ledger-page 删掉 ⇒ C3 红。
 */
const assert = require('assert');
const env = require('./ui-gate-sync.js').fresh();
const W = env.WA;
const store = W.store;
store.init();

let pass = 0;
function ok(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { console.log('  ✗ ' + name + ' :: ' + e.message); throw e; }
}
function mkAppt(id, place, roundNo) {
  store.transact(function (d) {
    d.actors = d.actors || {};
    const a = d.actors['阿福'] || (d.actors['阿福'] = { name: '阿福', appointments: [] });
    a.name = '阿福';
    if (!Array.isArray(a.appointments)) a.appointments = [];
    a.appointments.push({ id: id, who: '阿福', withWhom: '你', place: place, from: roundNo, to: roundNo + 1, result: '失约', atRound: roundNo });
  }, 'test:appt');
}
function setCurrents(rows, roundNo) {
  store.transact(function (d) {
    d.currents = rows;
    d.evolution = d.evolution || {};
    if (roundNo != null) d.evolution.round = roundNo;
  }, 'test:currents');
}

// ── A 失约回声（EX-8）
ok('A1 失约 → 记到「等的那个人」身上（breach_trust）', function () {
  mkAppt('ap1', '客栈', 2);
  const r = W.appointment.echoMissed({ player: '你' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.echoed, 1, '现场 echoed=' + r.echoed);
  const g = W.humanRealism.listGrudges('阿福');
  assert.ok(g.some(function (x) { return x && x.kind === 'breach_trust'; }),
    '没有 breach_trust：' + JSON.stringify(g.map(function (x) { return x.kind; })));
});
ok('A2 同一笔失约永不回声第二次（幂等）', function () {
  const r = W.appointment.echoMissed({ player: '你' });
  assert.strictEqual(r.echoed, 0, '重复回声=' + r.echoed);
});
ok('A3 记账 owner 缺席 ⇒ 如实 refused，不伪造记恨', function () {
  mkAppt('ap2', '渡口', 3);
  const saved = W.humanRealism;
  W.humanRealism = null;
  let r;
  try { r = W.appointment.echoMissed({ player: '你' }); }
  finally { W.humanRealism = saved; }
  assert.strictEqual(r.echoed, 0);
  assert.ok(r.refused >= 1, 'refused=' + r.refused);
});
ok('A4 没有失约时零回声零拒绝（不空转）', function () {
  store.transact(function (d) { d.actors = {}; }, 'test:reset');
  const r = W.appointment.echoMissed({ player: '你' });
  assert.strictEqual(r.echoed + r.refused, 0);
});

// ── B 推进留痕（EX-1→EX-3）
ok('B1 可见暗流推进 ⇒ 留下一条可发现的痕迹', function () {
  setCurrents([{ id: 'cur1', title: '码头踩点', visibility: 'public', stage: '起线', autoAdvance: true, advanceAtRound: 0 }], 9);
  const before = W.tracePost.view().total || 0;
  const r = W.storylineAdvance.tick();
  assert.strictEqual(r.moved, 1, 'moved=' + r.moved);
  assert.strictEqual(r.traced, 1, 'traced=' + r.traced);
  const after = W.tracePost.view().total || 0;
  assert.ok(after > before, '痕迹总数没变：' + before + '→' + after);
});
ok('B2 同一轮不重复留痕（tracedRound 幂等）', function () {
  const r = W.storylineAdvance.tick();
  assert.strictEqual(r.moved, 0, '同一轮不该再推进');
  assert.ok(!r.traced, '不该再留痕：' + r.traced);
});
ok('B3 隐藏暗流推进不留痕（留痕=剧透）', function () {
  setCurrents([{ id: 'cur2', title: '密室换人', visibility: 'hidden', stage: '起线', autoAdvance: true, advanceAtRound: 0 }], 20);
  const r = W.storylineAdvance.tick();
  assert.strictEqual(r.moved, 1, 'hidden 也该推进（世界照样在动）：' + r.moved);
  assert.strictEqual(r.traced, 0, 'hidden 不该留痕：' + r.traced);
});

// ── C 玩家视图（OP-8·OP-9）
ok('C1 playerEvidence 三行、key 顺序固定', function () {
  const pe = W.storyWindow.playerEvidence();
  assert.strictEqual(pe.rows.length, 3);
  assert.strictEqual(pe.rows.map(function (r) { return r.key; }).join(','), 'health,routing,stability');
  pe.rows.forEach(function (r) { assert.ok(r.text && r.text.length, '空读数：' + r.key); });
});
ok('C2 读数翻译成中文词，不许漏英文 verdict（未知就写未知）', function () {
  const CN = ['正常', '有降级', '未知', '有漂移', '对齐'];
  W.storyWindow.playerEvidence().rows.forEach(function (r) {
    assert.ok(CN.some(function (k) { return r.text.indexOf(k) >= 0; }), '未翻译的读数：' + r.key + '=' + r.text);
  });
});
ok('C3 「我的」页真渲染出这一段（不是只在引擎里）', function () {
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); };
  const sec = function (l, h, x) { return '<section>' + l + h + (x || '') + '</section>'; };
  const html = W.journalLedgerPage.page({}, { esc: esc, sec: sec, empty: function (t) { return '<div>' + t + '</div>'; } });
  assert.ok(String(html).indexOf('叙事现场') >= 0, '页面没有渲染这一段：' + String(html).slice(0, 200));
});

console.log('\nstory-continuity-2625: pass (' + pass + ' 段：失约回声 / 推进留痕 / 玩家视图)');