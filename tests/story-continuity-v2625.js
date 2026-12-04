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

// ── D R306 债清（①失约账上的「你」 / ②外部直改不留痕 / ③两套阶段口径）──
// D1 账上的人名来自身份 owner，不再是写死的「你」
ok('D1 失约记账的 target 取真实宿主玩家名（身份 owner 口）', function () {
  W.worldBridge.setSettings({ playerName: '阿川' });
  mkAppt('ap3', '码头', 4);
  const r = W.appointment.echoMissed({});
  assert.strictEqual(r.target, '阿川', 'target=​' + r.target + ' source=' + r.targetSource);
  assert.strictEqual(r.targetSource, 'identity', '来源不对：' + r.targetSource);
  const g = W.humanRealism.listGrudges('阿福');
  // 注意：listGrudges 新到旧排，且 A1 那笔「你」的旧账还在 —— 不能用 pop() 取「最新一笔」。
  assert.ok(g.some(function (x) { return x && x.kind === 'breach_trust' && x.target === '阿川'; }),
    '记恨里没有一条指向真名阿川：' + JSON.stringify(g.map(function (x) { return x.target; })));
});
ok('D2 拿不到身份就退回「你」，不编名字（负控）', function () {
  const saved = W.worldBridge;
  W.worldBridge = null;
  mkAppt('ap4', '徽馆', 6);
  let r;
  try { r = W.appointment.echoMissed({}); } finally { W.worldBridge = saved; }
  assert.strictEqual(r.target, '你', '拿不到身份就不得编名字：' + r.target);
  assert.strictEqual(r.targetSource, 'fallback', '来源：' + r.targetSource);
});
// D3 外部直改 stage （绕过调度器）也要留痕
function tracesOf() {
  return (store.get().chronicle || []).filter(function (x) { return x && x.kind === 'trace'; });
}
ok('D3 绕过调度器直接改 stage → 下一轮结算留痕（来源区分）', function () {
  setCurrents([{ id: 'cur-ext', title: '港口走私', visibility: 'public', stage: '延展',
    autoAdvance: true, advanceAtRound: 99, advanceLast: { from: '起线', to: '延展', round: 30, tracedKey: '起线>延展' } }], 30);
  store.transact(function (d) { d.currents[0].stage = '成形'; }, 'test:external-stage');   // 绕过调度器直接改
  const before = tracesOf().length;
  const r = W.storylineAdvance.tick();
  assert.strictEqual(r.moved, 0, '调度器本轮不应推进：' + r.moved);
  assert.strictEqual(r.traced, 1, '外部直改应留一条痕：' + r.traced);
  const added = tracesOf().slice(before);
  assert.ok(added.some(function (x) { return String(x.source || '').indexOf('external') >= 0; }),
    '痕迹来源没区分外部改写：' + JSON.stringify(added.map(function (x) { return x.source; })));
});
ok('D4 隐藏暗流被外部推进不留痕，但记账位置跟上（避免后来倒账）', function () {
  setCurrents([{ id: 'cur-hid', title: '密室换人', visibility: 'hidden', stage: '延展',
    autoAdvance: true, advanceAtRound: 99, advanceLast: { from: '起线', to: '延展', round: 30, tracedKey: '起线>延展' } }], 30);
  store.transact(function (d) { d.currents[0].stage = '成形'; }, 'test:external-hidden');
  const before = tracesOf().length;
  const r = W.storylineAdvance.tick();
  assert.strictEqual(r.traced, 0, '隐藏暗流不得留痕：' + r.traced);
  assert.strictEqual(tracesOf().length, before, '隐藏暗流留了痕');
  const c = store.get().currents[0];
  assert.strictEqual(c.advanceLast.to, '成形', '记账位置没跟上：' + JSON.stringify(c.advanceLast));
});
// D5 两套阶段口径落到同一张表：旧拼写不再落入通用兜底
ok('D5 latent / active 不再落入「持续推演」通用兜底', function () {
  const T = W.undercurrentCalendar.STAGE_WINDOWS;
  assert.ok(T['latent'], 'latent 未登记');
  assert.ok(T['active'], 'active 未登记');
  assert.strictEqual(T['latent'].etaDays, T['潜伏'].etaDays, 'latent 不应落入通用兜底：' + T['latent'].etaDays);
  assert.strictEqual(T['active'].etaDays, T['激化'].etaDays, 'active 不应落入通用兜底：' + T['active'].etaDays);
  assert.notStrictEqual(T['latent'].name, '持续推演', '潜伏期暗流被报成「持续推演」');
});
// D6 托管暗流被旧口径改过 stage 之后仍能推进，且写回正式名
ok('D6 被旧口径改过 stage 的托管暗流仍能推进（自愈）', function () {
  setCurrents([{ id: 'cur-legacy', title: '旧口径暗流', visibility: 'public', stage: '延展',
    autoAdvance: true, advanceAtRound: 0, advanceLast: { from: '起线', to: '延展', round: 1, tracedKey: '起线>延展' } }], 3);
  store.transact(function (d) { d.currents[0].stage = 'developing'; }, 'test:legacy-stage');
  const r = W.storylineAdvance.tick();
  assert.strictEqual(r.moved, 1, '被旧口径改过 stage 的托管暗流应该能推进：' + r.moved);
  const c = store.get().currents[0];
  assert.strictEqual(c.stage, '成形', '推进后应写回正式名：' + c.stage);
  assert.strictEqual(c.advanceLast.from, '延展', 'advanceLast.from 应落正式名：' + c.advanceLast.from);
});
ok('D7 映射不得变成通配符：认不出的阶段仍然拒绝托管', function () {
  setCurrents([{ id: 'cur-odd', title: '不知阶段', visibility: 'public', stage: '奇奇叠口', autoAdvance: false }], 3);
  const r = W.backstage.setCurrentAdvance('cur-odd', true);
  assert.strictEqual(r.ok, false, '拿不出的阶段不得被托管：' + JSON.stringify(r));
});
// ── E R307 玩家面（控件层）：收件箱 / 底账 / 别处 / 角标 / 问一句 ──
//   共同纪律：**只读** —— 页面不许替玩家确认（act() 的参数是各来源自己的语义），
//   也不许把「模块没开」写成「没事办」（unavailable / emptyAll / allClear 三态必须可分）。
ok('E1 「等你决定」：待办中心关着不渲染；开着且没待办要说清楚是哪种没有', function () {
  W.store.transact(function (d) { d.clock = d.clock || {}; d.clock.label = '第1日'; }, 'test:clock');
  W.pendingCenter.setSettings({ enabled: false });
  const off = String(W.panelNowPage.render() || '');
  assert.ok(off.indexOf('等你决定') < 0, '待办中心关着时不该出现这张卡（关着≠没事办）');
  W.pendingCenter.setSettings({ enabled: true });
  const it = W.pendingCenter.items({ limit: 3 });
  const on = String(W.panelNowPage.render() || '');
  assert.ok(on.indexOf('等你决定') >= 0, '开着就该有这张卡（当前 total=' + (it && it.total) + '）');
});
ok('E2 「别处」：只给已可见痕迹；hidden 与过期一律不出现', function () {
  // 先把场上清空：tracePost.find() 的 blockLimit 只截前 N 条，而「无地点」的痕迹会无条件通过
  //   地点过滤（`!x.place` 那一支）—— 不清场的话这条交叉校验会被前面的痕迹挤出窗口，
  //   变成「测试自己没读到」，不是「判据不同源」。
  W.store.transact(function (d) { d.chronicle = []; }, 'test:clear-traces');
  W.tracePost.setSettings({ enabled: true });
  const seen = W.tracePost.post({ what: '渡口的灯一夜没灭', kind: '遗留', place: '渡口', life: 6 });
  W.tracePost.post({ what: '密室换人正在进行', kind: '暗流', place: '密室', life: 6, hidden: true });
  const page = String(W.panelNowPage.render() || '');
  assert.ok(page.indexOf('渡口的灯') >= 0, '可见痕迹该出现在「别处」');
  assert.ok(page.indexOf('密室换人') < 0, 'hidden 痕迹不得出现在玩家面');
  // 判据同源：本卡列出的每一条，都必须也能被 tracePost 自己的读口认领（不是第二套可见性）。
  const found = W.tracePost.find({ place: '渡口', atRound: W.evolution.roundOf() });
  assert.ok(found && found.ok && (found.items || []).some(function (x) { return x && x.id === seen.id; }),
    '页面给的痕迹 tracePost 认领不了（可见性变成第二套判据了）');
});
ok('E3 健康角标：常态不占版面；真有降级才出现（常绿角标等于没有角标）', function () {
  const plain = String(W.panelNowPage.render() || '');
  assert.ok(plain.indexOf('这一轮要留个心') < 0, '一切正常时不该出现健康卡');
  const saved = W.storyWindow.playerEvidence;
  W.storyWindow.playerEvidence = function () {
    return { rows: [{ key: 'health', label: '现场健康', text: '有降级', ok: false }] };
  };
  let flagged = '';
  try { flagged = String(W.panelNowPage.render() || ''); } finally { W.storyWindow.playerEvidence = saved; }
  assert.ok(flagged.indexOf('这一轮要留个心') >= 0 && flagged.indexOf('有降级') >= 0,
    '有降级时该出现在「此刻」页');
});
ok('E4 「账上记着的」：记恨与没兑现的约第一次上人物脸', function () {
  W.store.transact(function (d) {
    d.people = d.people || {};
    d.people['a9'] = { name: '阿福' };
  }, 'test:person');
  W.humanRealism.recordGrudge({ who: '阿福', target: '阿川', kind: 'breach_trust', intensity: 40,
    reason: '约在客栈见面，没等到人' });
  const page = String(W.panelPeoplePage.render() || '');
  assert.ok(page.indexOf('账上记着的') >= 0, '底账块没出现');
  assert.ok(page.indexOf('约在客栈见面') >= 0, '记恨的理由没跟着人出现');
});
ok('E5 「问一句」：bind 真跑，点击后只回账里的东西（本地查账，不叫模型）', function () {
  mkAppt('ap7', '客栈', 2);
  const out = { textContent: '' };
  const handlers = [];
  const btn = { dataset: { contactAction: 'ask-ledger' },
    addEventListener: function (t, fn) { handlers.push(fn); } };
  const chat = W.store.chatId();
  const box = { dataset: { contact: 'a9', chat: chat },
    querySelector: function (sel) {
      if (sel === '[data-ask-input]') return { value: '客栈' };
      if (sel === '[data-ask-out]') return out;
      return null;
    },
    querySelectorAll: function (sel) { return sel === '[data-contact-action]' ? [btn] : []; } };
  const root = { querySelectorAll: function (sel) { return sel === '[data-contact]' ? [box] : []; } };
  W.panelPeoplePage.bindContacts(root);
  assert.ok(handlers.length >= 1, 'ask-ledger 按钮没被绑上');
  handlers.forEach(function (fn) { fn(); });
  assert.ok(out.textContent.indexOf('客栈') >= 0 || out.textContent.indexOf('没兑现') >= 0,
    '查账没答上来：' + out.textContent);
});
// R308 exercises the rendered buttons against a real pending aftermath record.
ok('F1 修复、放弃与过期按钮按实际待办执行', function () {
  W.aftermath.setSettings({ enabled: true });
  W.region.setSettings({ enabled: true });
  W.region.register('北桥', { distanceDays: 1, lane: 'road' });
  const effect = W.aftermath.register({ placeId: '北桥', eventId: 'r308_bridge', effectType: 'damage', repairTime: 4 });
  assert.ok(effect.ok);
  assert.ok(W.aftermath.repair(effect.id).ok);
  const root = env.dom.createElement('div');
  function draw() {
    root.innerHTML = W.panelNowPage.render();
    W.panelNowPage.bindFerry(root, draw);
  }
  function button(action) {
    return Array.from(root.querySelectorAll('[data-pending-action]')).find(b => b.dataset.ref === effect.id && b.dataset.pendingAction === action);
  }
  draw();
  W.panelNowPage.bindFerry(root, draw);
  const repair = button('repair');
  assert.ok(repair && button('cancel'));
  const original = repair.dataset.chat;
  repair.dataset.chat = 'another-chat';
  repair.click();
  assert.strictEqual(W.aftermath.view(effect.id).repairProgress, 1);
  repair.dataset.chat = original;
  repair.click();
  repair.click();
  assert.strictEqual(W.aftermath.view(effect.id).repairProgress, 2);
  assert.ok(root.querySelector('[data-pending-status]').textContent.includes('北桥'));
  const cancel = button('cancel'), stale = button('repair');
  const win = env.ctx.window, saved = win.confirm;
  try {
    win.confirm = () => false;
    cancel.click();
    assert.strictEqual(W.aftermath.view(effect.id).status, 'active');
    win.confirm = msg => msg.includes('北桥');
    cancel.click();
    assert.ok(!button('cancel'));
    assert.strictEqual(W.aftermath.view(effect.id).status, 'cancelled');
    let calls = 0;
    const act = W.pendingCenter.act;
    try { W.pendingCenter.act = () => { calls++; }; stale.click(); }
    finally { W.pendingCenter.act = act; }
    assert.strictEqual(calls, 0);
  } finally { win.confirm = saved; }
});
ok('F2 缺参和受阻项保持只读，委托、项目分别提供取消', function () {
  const saved = W.pendingCenter.items;
  const rows = [
    { kind: 'commission', ref: 'c1', title: '护送', actions: ['cancel'] },
    { kind: 'operations', ref: 'o1', title: '铺路', actions: ['cancel'] },
    { kind: 'storyChoice', ref: 's1', title: '选一条路', actions: [] }
  ];
  W.pendingCenter.items = () => ({ ok: true, rows });
  try {
    const root = env.dom.createElement('div');
    root.innerHTML = W.panelNowPage.render();
    const labels = Array.from(root.querySelectorAll('[data-pending-action]')).map(b => b.textContent);
    assert.deepStrictEqual(labels, ['取消委托', '取消项目']);
    rows[0].blocked = '暂停';
    root.innerHTML = W.panelNowPage.render();
    assert.strictEqual(root.querySelectorAll('[data-pending-action]').length, 1);
    const act = W.pendingCenter.act;
    const confirm = env.ctx.window.confirm;
    try {
      env.ctx.window.confirm = () => true;
      W.pendingCenter.act = () => ({ ok: true, data: { persisted: false } });
      W.panelNowPage.bindFerry(root);
      root.querySelector('[data-pending-action]').click();
      const status = root.querySelector('[data-pending-status]').textContent;
      assert.ok(status.includes('待提交') && !status.includes('已处理'));
    } finally { W.pendingCenter.act = act; env.ctx.window.confirm = confirm; }
  } finally { W.pendingCenter.items = saved; }
});console.log('\nstory-continuity-2625: pass (' + pass + ' 段：失约回声 / 推进留痕 / 玩家视图)');