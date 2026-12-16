#!/usr/bin/env node
// WorldAxis tests/offstage-mood-v2665.js — 退场名册「心里」那一层的出处判据（v2.665.0 / R351 EV-1）
//
// 为什么有这把锁（起因是现场，不是补覆盖率）：
//   v2.660.0 / v2.661.0 / v2.662.0 三轮各写了一套探针（`/tmp/mood.js`、`/tmp/world.js`），
//   跑通了就报「7 项全过含 N1/N2」「6 项全过含 N5/N6」——而 `tests/` 里 `moodLine` / `worldHookOf`
//   的引用数是 **0**。那三份证据只活在对话记录里，任何人此后改坏这两段，
//   889 个测试文件里没有任何一条会红。本文件把它们搬进来，且**不读外部卡**（全部自造夹具）。
//
// 锁的是「出处可辨」，四条口径：
//   ① **禁用条目不算出处**：卡作者关掉的条目，注入时 AI 根本看不到；拿它当身份/牵挂展示，
//      等于让名册说出一句正文永远不会承认的设定 —— 比凭空编更坏。
//   ② **模板占位符不算出处**：`牵挂: 60字以内…` 是写给作者看的格式说明。
//   ③ **引擎自己的量必须标成「引擎节律」**：磨损是 `roundsAway % 5` 的纯周期推进 —— 定时器。
//   ④ **世界的事实没记录就是没记录**：零钱未记录不补默认值，**也不填 0**
//      （0 是「他已经没钱了」这个事实，null 是「不知道」）。
//
// 四组：A 出处面 / B 世界线面 / C 两向自证 / D 面板面。
'use strict';
const path = require('path');
const sync = require(path.join(__dirname, 'ui-gate-sync.js'));

/** 夹具条目。**只用它们验边界，不掺真实人物**。 */
function fixtures() {
  return [
    { id: 't::a', uid: 900001, world: '测试书', title: '测试甲·角色/NPC',
      content: '身份: 这条被作者关掉了', disabled: true },
    { id: 't::b', uid: 900002, world: '测试书', title: '测试乙·角色/NPC',
      content: '身份: 启用条目里的身份', disabled: false },
    { id: 't::c', uid: 900003, world: '测试书', title: '测试丙·角色/NPC',
      content: '身份: 只是个路人\n牵挂: 妹妹下个月的学费还没凑齐', disabled: false },
    { id: 't::d', uid: 900004, world: '测试书', title: '王建国',
      content: '牵挂: 60字以内，用他自己的话说最挂心的事', disabled: false }
  ];
}

const NAMES = ['测试甲', '测试乙', '测试丙', '王建国'];

/** 建世界 + 登记退场 + 推进 9 轮。可重入：同一 W 上改夹具后重算名册即可（roster 是纯读）。
 *  第二参 `names` 允许只登记一部分人 —— **最小夹具**是要紧的纪律：面板只渲染前 3 行
 *  （`ui/pages/overview-world-pulse.js` 的 `.slice(0, 3)`），塞四个人进去时第 4 个永远不会
 *  出现在面板上，那时的「面板没渲染出世界线」既可能是接错、也可能只是被 slice 掉了 ——
 *  两种结论长一样，那就不是一个判据（R349 的 N8 就是这么假绿过一次）。 */
function setup(entries, names, opts) {
  const W = sync.fresh(opts || {}).WA;
  W.worldbook.seedEntries(entries || fixtures());
  W.calendar.setClock('第1日', { dayIndex: 1, iso: '2026-07-01' });
  (names || NAMES).forEach(function (n, i) {
    W.elsewhere.open(n);
    W.offstageLife.markOffstage(n, {
      place: ['东街', '南巷', '西市', '北门'][i],
      weariness: 58,
      // 测试甲**不给**零钱（验证「未记录就不说」）；测试乙给 0（验证 0 与 null 不同）。
      spareCoins: n === '测试甲' ? undefined : (n === '测试乙' ? 0 : 2)
    });
  });

  // 两条世界线：一条点名「王建国」，一条**没记涉及谁**（actors 为空）。
  const now = Date.now();
  W.store.transact(function (d) {
    d.opportunity = { openings: [
      { id: 'op:t:1', key: 'k1', source: 'threads', sourceLabel: '暗线',
        from: '沈家老宅的房契被二姨经手过一手', actors: ['王建国'],
        severity: 'normal', stage: 'open', firstAt: now, due: 0, windowMs: 0, windowBasis: 'default' },
      { id: 'op:t:2', key: 'k2', source: 'market', sourceLabel: '商路',
        from: '码头封航，进货要绕远路', actors: [],
        severity: 'normal', stage: 'open', firstAt: now, due: 0, windowMs: 0, windowBasis: 'default' }
    ] };
  }, 'seed:opportunity');

  for (let i = 0; i < 9; i++) {
    W.calendar.advanceDay({ source: 'test' });
    W.stagePresence.tickOffstageAutonomy({ steps: 1 });
  }
  return W;
}

const pick = function (rows, n) {
  return (Array.isArray(rows) ? rows : []).filter(function (r) { return r.name === n; })[0] || {};
};
const moodOf = function (rows, n) { return String(pick(rows, n).moodLine || ''); };

function runAll(assert) {
  const W = setup();
  const rows = W.offstageLife.roster() || [];

  console.log('  ■ 名册（9 轮后）');
  NAMES.forEach(function (n) {
    console.log('    · ' + n + '：' + String(pick(rows, n).line || '(空)'));
    console.log('        心里：' + (moodOf(rows, n) || '(空)'));
  });

  // ── A 出处面 ──────────────────────────────────────
  assert(rows.length === NAMES.length, 'A0: 四个夹具角色全部进了名册（实 ' + rows.length + '）');
  assert(pick(rows, '测试甲').identity === '' || pick(rows, '测试甲').identity === undefined,
    'A1: 禁用条目里的身份**读不出来**（可见性边界）',
    'identity=' + JSON.stringify(pick(rows, '测试甲').identity));
  assert(pick(rows, '测试乙').identity === '启用条目里的身份',
    'A2: 启用条目里的身份读得出来', 'identity=' + JSON.stringify(pick(rows, '测试乙').identity));
  assert(moodOf(rows, '测试丙').indexOf('妹妹下个月的学费还没凑齐') >= 0,
    'A3: 卡里明写的牵挂被读出来');
  assert(/（卡里写着·牵挂）/.test(moodOf(rows, '测试丙')),
    'A3b: 牵挂句带出处与字段名（读者能自己回卡里核）', 'moodLine=' + JSON.stringify(moodOf(rows, '测试丙')));
  assert(moodOf(rows, '王建国').indexOf('字以内') < 0,
    'A4: 模板占位符**不被**当成牵挂', 'moodLine=' + JSON.stringify(moodOf(rows, '王建国')));
  assert(/（引擎节律·非事件）/.test(moodOf(rows, '测试乙')),
    'A5: 磨损标的是「引擎节律·非事件」（不是「读数」）', 'moodLine=' + JSON.stringify(moodOf(rows, '测试乙')));
  assert(moodOf(rows, '测试乙').indexOf('读数') < 0,
    'A5b: 全句不出现「读数」二字 —— 那是把它说成「从某处读来的事实」');
  assert(moodOf(rows, '测试甲').indexOf('零钱') < 0,
    'A6: 未记录零钱时**不提零钱**（不填默认值）', 'moodLine=' + JSON.stringify(moodOf(rows, '测试甲')));
  assert(/零钱 0（已记）/.test(moodOf(rows, '测试乙')),
    'A6b: 记录成 0 就照实说 0 —— 0 是事实，null 是不知道（`Number(null)=0` 曾把两者混成一个）',
    'moodLine=' + JSON.stringify(moodOf(rows, '测试乙')));
  assert(/零钱 2（已记）/.test(moodOf(rows, '测试丙')),
    'A6c: 记录成 2 就照实说 2', 'moodLine=' + JSON.stringify(moodOf(rows, '测试丙')));

  // ── B 世界线面 ────────────────────────────────────
  assert(/世界线·暗线/.test(moodOf(rows, '王建国')),
    'B1: `actors` 里点名的人挂上了那条世界线', 'moodLine=' + JSON.stringify(moodOf(rows, '王建国')));
  assert(moodOf(rows, '王建国').indexOf('房契') >= 0, 'B1b: 挂上的是那条事件的出处原文');
  assert(NAMES.filter(function (n) { return n !== '王建国' && /世界线/.test(moodOf(rows, n)); }).length === 0,
    'B2: 没被点名的人**一条都不挂**（N5）');
  assert(NAMES.every(function (n) { return moodOf(rows, n).indexOf('码头封航') < 0; }),
    'B3: `actors: []`（未记录涉及谁）的事件**不指派给任何人**（N6）');
  assert(rows.filter(function (r) { return r.worldHook; }).length === 1,
    'B4: worldHook 只落在一个人身上（实 ' + rows.filter(function (r) { return r.worldHook; }).length + '）');

  // ── C 两向自证（证明 A/B 不是恒空或恒真）────────────
  const open = fixtures();
  open[0].disabled = false;
  W.worldbook.seedEntries(open);
  const rowsOpen = W.offstageLife.roster() || [];
  assert(pick(rowsOpen, '测试甲').identity === '这条被作者关掉了',
    'C1: 两向 —— 禁用位一放开，**同一判据**就读出那句话（A1 不是「永远读不到」）',
    'identity=' + JSON.stringify(pick(rowsOpen, '测试甲').identity));

  const blank = fixtures();
  blank[2].content = '身份: 只是个路人';
  W.worldbook.seedEntries(blank);
  assert(moodOf(W.offstageLife.roster(), '测试丙').indexOf('妹妹') < 0,
    'C2: 两向 —— 把牵挂删掉，**同一判据**不再命中（A3 不是「永远命中」）');

  W.worldbook.seedEntries(fixtures());
  assert(moodOf(W.offstageLife.roster(), '测试丙').indexOf('妹妹') >= 0,
    'C2b: 复原夹具后牵挂又读得出来（同一份 World 上三态可逆）');

  // ── D 面板面 ──────────────────────────────────────
  // v2.665.0 在这里**绕行**过：那时判定的根因是「`fresh()` 非幂等，第二次拿到的 store 仍是第一份」，
  //   于是改成在同一份 World 上把前两人的 `roundsAway` 归零、再用 D0 断言目标角色在前 3 行内。
  // v2.665.0+1（R352）查清了根因并修在 harness 上（`fresh({ resetStore: true })`）：
  //   跨调用存活的不是 `WA.store`（它每次求值都是新对象），而是**宿主侧的存档**；
  //   `store.init()` 按 chatId 把它载回来 —— 那是产品的正确行为（切聊天重载存档），
  //   所以不能在产品侧「修」，只能给 harness 一个「这一趟不要上一趟的档」的开关。
  // 下面把这个开关本身变成判据：**不带开关必须残留（D3 负控制），带开关必须干净（D4）**。
  //   只验「带开关是干净的」是不够的 —— 若哪天 harness 变成「永远是干净的」，
  //   不带开关的那一支仍然绿，而这条判据就再也测不到它本要防的东西了。
  const Wcarry = setup(fixtures(), ['王建国']);
  const carried = (Wcarry.offstageLife.roster() || []).map(function (r) { return r.name; });
  assert(carried.length > 1 || carried.indexOf('测试甲') >= 0,
    'D3: 负控制 —— 不带 resetStore 的第二次 fresh() 会带上上一趟的档（v2.665.0 撞上的就是这个）',
    '名册=' + carried.join('/'));

  const W2 = setup(fixtures(), ['王建国'], { resetStore: true });
  const roster2 = (W2.offstageLife.roster() || []).map(function (r) { return r.name; });
  assert(roster2.length === 1 && roster2[0] === '王建国',
    'D4: 带 resetStore 的 fresh() 建出**干净世界**（名册只有本轮登记的人）', '名册=' + roster2.join('/'));

  const rowsPanel = W2.offstageLife.roster() || [];
  assert(rowsPanel.slice(0, 3).some(function (r) { return r.name === '王建国'; }),
    'D0: 目标角色确实落在面板可见的前 3 行里（否则 D1/D2 会因「被 slice 掉」而假红/假绿）');
  const pulse = W2.panelWorldPulse.worldPulseBlock();
  assert(/心里：/.test(pulse), 'D1: 面板真的渲染出「心里：」那一行');
  assert(/世界线·暗线/.test(pulse), 'D2: 面板把那句世界线也渲染出来了');

  return { names: rows.length };
}

module.exports = { runAll: runAll, fixtures: fixtures, setup: setup };

if (require.main === module) {
  let bad = 0, n = 0;
  const a = function (ok, name, extra) {
    n += 1;
    if (ok) console.log('  ✓ ' + name);
    else { bad++; console.log('  ✗ ' + name + (extra ? '  [' + extra + ']' : '')); }
  };
  try { runAll(a); } catch (e) { bad++; console.log('  ✗ 抛出：' + (e && e.message)); }
  console.log('\n' + (bad ? '失败 ' + bad : '全部通过'));
  console.log('OFFSTAGE-MOOD-V2665: pass (' + n + ')');
  process.exitCode = bad ? 1 : 0;
}