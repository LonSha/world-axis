'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const row = (key, subject = null, extra = {}) => ({ key, subject, observer: subject, visible: true, basis: 'fixture-evidence', value: true, ...extra });
const player = mes => ({ is_user: true, mes });
const late = [player('凌晨3点，我打电话邀请她出去。')];
const ride = [player('她坐在我的仿赛后座，我开到150。')];
function runAll(a) {
  let cfg = {};
  let themes = [];
  let writes = 0;
  let storageBlocked = false;
  const w = { WorldAxis: { settingsBus: { read: () => cfg, saveOrThrow: (_, x) => {
    if (storageBlocked) return { ok: false };
    cfg = x; writes++; return { ok: true };
  } },
    theme: { statView: () => ({ themes }) }, store: new Proxy({}, { get: () => { throw Error('unexpected store access'); } }) } };
  const src = fs.readFileSync(path.join(__dirname, '../engines/reality-engine.js'), 'utf8');
  vm.runInNewContext(src, { window: w });
  const r = w.WorldAxis.realityEngine;
  a(r.buildBlock(late) === '', '默认关闭：不产生提示');
  a(!r.setSettings({ mode: 'invent' }).ok && !writes, '非法设置不得落盘');
  storageBlocked = true;
  a(!r.setSettings({ enabled: true }).ok && r.buildBlock(late) === '', '存储拒绝不报成功，也不改变生效值');
  storageBlocked = false;
  a(r.setSettings({ enabled: true }).ok && r.getSettings().mode === 'world', '开启默认随世界观');
  const l = r.buildBlock(late), v = r.buildBlock(ride);
  a(l.includes('接通、听懂、愿去、现在能去、实际出门') && l.includes('事先约好') && !l.includes('凌晨3点，我打'), '深夜邀约带例外，不把玩家原文重发');
  a(v.includes('支撑姿势') && v.includes('不指定她必须害怕或搂人') && !v.includes('若是邀约'), '仿赛差异，不代写情绪');
  const hints = [['答应付钱', '承诺付款不是已到账'], ['现在出发', '不默认已经到场'], ['她偷听到半句', '谁实际接触'],
    ['请他批准', '身份不自动等于授权'], ['就此发誓', '别把誓言提前兑现'], ['打电话求助', '不等于能来'],
    ['她和家人争吵', '沉默不等于认同'], ['他开始施法', '触发条件、范围和代价']];
  for (const [cue, hint] of hints) a(r.buildBlock([player(cue)]).includes(hint), '类型提示：' + cue);
  const generic = r.buildBlock([player('老板把钥匙推到柜台边。')]);
  a(generic.includes('权限资源') && !generic.includes('若是邀约') && !generic.includes('若是载人骑行'), '未知类型保留跨领域约束，不错套样本');
  a(r.buildBlock([{ is_user: true, is_system: true, mes: '我邀请她出去' }]) === '', '不从系统楼提取线索');
  themes = ['xianxia'];
  a(r.buildBlock(late).includes('题材不是能力证明'), '世界观档承认超常条件，但不把题材当能力');
  r.setSettings({ mode: 'manual', detail: 'detailed' });
  a(r.buildBlock(late).includes('不因换视角') && !r.buildBlock(late).includes('题材不是能力证明'), '手动详细覆盖题材呈现策略');
  r.setSettings({ detail: 'light' });
  a(r.buildBlock(late).includes('只交代足以改变结果') && !r.buildBlock(late).includes('不因换视角'), '手动精简真实改变正文块');
  const participants = [{ id: 'player', role: 'inviter' }, { id: 'npc', role: 'recipient' }];
  const base = [row('channel'), row('timeWindow'), row('canContact', 'player'), row('informed', 'npc'), row('available', 'npc')];
  const invite = evidence => ({ type: 'invitation', participants, evidence, visible: true });
  const state = (v, key, subject) => v.checks.find(c => c.key === key && c.subject === subject).state;
  a(r.review(invite(base)).status === 'unknown', '联系成功不代表已同意');
  a(r.review(invite([...base, row('willing', 'npc', { observer: 'player' })])).status === 'unknown', '邀请者的猜想不是对方意愿');
  a(r.review(invite([...base, row('willing', 'npc', { visible: false })])).status === 'unknown', '隐藏证据不参与');
  a(r.review(invite([...base, row('willing', 'npc', { basis: '' })])).status === 'unknown', '无来源记录不参与');
  const agreed = invite([...base, row('willing', 'npc', { basis: 'prearranged-meeting' })]);
  a(r.review(agreed).status === 'supported', '本人有据的事先约好可以支持省略追问');
  a(!r.review(agreed).executed && !('response' in r.review(agreed)), '有据不是执行，也不产出角色答复');
  const rejected = invite([...agreed.evidence, row('willing', 'npc', { value: false, basis: 'SECRET-DO-NOT-ECHO' })]);
  a(r.review(rejected).status === 'conflict' && r.review(invite([...rejected.evidence].reverse())).status === 'conflict', '反证不会被正证或列表顺序抹去');
  a(r.review({ ...agreed, participants: participants.slice(0, 1) }).status === 'unknown', '不能漏掉被邀请者并放行');
  a(r.review({ ...agreed, participants: [...participants, participants[0]] }).reason === 'invalid-participant', '重复角色 ID 不合并粉饰');
  a(r.review(invite(Array(257).fill(base[0]))).reason === 'input-limit', '超量按未知处理，不截断反证');
  const riders = [{ id: 'driver', role: 'driver' }, { id: 'rear', role: 'passenger' }];
  const rv = r.review({ type: 'ride', participants: riders, evidence: [row('vehicleReady'), row('route'), row('canControl', 'driver'), row('feedback', 'driver'), row('support', 'rear'), row('canCope', 'rear')] });
  a(state(rv, 'feedback', 'driver') === 'supported' && state(rv, 'feedback', 'rear') === 'unknown', '驾驶员体感不能替代后座');
  a(!rv.checks.some(c => c.key === 'canControl' && c.subject === 'rear'), '后座不被套驾驶员的检查');
  const rideBase = [row('vehicleReady'), row('route'), row('canControl', 'driver'), row('feedback', 'driver'), row('support', 'rear'), row('feedback', 'rear')];
  const riderVerdict = canCope => r.review({ type: 'ride', participants: riders, evidence: [...rideBase, row('canCope', 'rear', { value: canCope })] }).status;
  a(riderVerdict(true) === 'supported' && riderVerdict(false) === 'conflict', '同车同路：后座本人的能力证据改变判断');
  a(r.buildBlock([player('她坐在仿赛后座，我开到60。')]).includes('支撑姿势'), '后座不是到150才有处境差异');
  const cases = { travel: 'duration', trade: 'resources', knowledge: 'observed', authority: 'scope', promise: 'commitment', care: 'canHelp', conflict: 'aftermath', extraordinary: 'worldRule', newType: 'prerequisite' };
  for (const [type, key] of Object.entries(cases)) {
    const q = r.review({ type, participants: ['p'], evidence: [] });
    a(q.status === 'unknown' && q.checks.some(c => c.key === key), '结构化检查项：' + type);
  }
  const projected = r.buildBlock([], [rejected]);
  a(projected.includes('已知冲突') && !projected.includes('SECRET-DO-NOT-ECHO'), '正文只收固定冲突提示，不回显证据');
  a(r.buildBlock([], [{ ...rejected, visible: false }]) === '', '不可见事件不切入正文');
}

function runHost(a) {
  const { WA, dom } = require('./ui-gate-sync.js').fresh();
  const host = WA.mainWin.SillyTavern.getContext();
  WA.ui.open();
  WA.ui.goPage('inject');
  const on = dom.querySelector('#wa-reality-enabled');
  const mode = dom.querySelector('#wa-reality-mode');
  const detail = dom.querySelector('#wa-reality-detail');
  a(on && mode && detail && typeof on.onchange === 'function' && detail.disabled, '真实面板控件有绑定；世界观模式禁用手动粒度');
  if (on && mode && detail) {
    on.checked = true; on.onchange();
    mode.value = 'manual'; mode.onchange();
    detail.value = 'detailed'; detail.onchange();
    const cfg = WA.realityEngine.getSettings();
    a(cfg.enabled && cfg.mode === 'manual' && cfg.detail === 'detailed' && !detail.disabled, '面板变更实际经 settingsBus 保存');
  }
  const sent = [];
  const oldPrompt = host.setExtensionPrompt;
  host.setExtensionPrompt = function (_key, text) { sent.push(text); };
  try {
    WA.realityEngine.setSettings({ enabled: false });
    WA.render.setVisibility("realityEngine", true);
    const inject = chat => {
      sent.length = 0;
      WA.render.applyInjections({ chat, injections: [] });
      return sent.join('\n');
    };
    a(!inject(late).includes('【真实引擎'), '宿主注入：模块关闭时无提示');
    WA.realityEngine.setSettings({ enabled: true });
    a(inject(late).includes('实际出门'), '宿主 setExtensionPrompt 收到深夜邀约提示');
    a(inject(ride).includes('驾驶员的体感') && !sent.join('\n').includes('实际出门'), '切换玩家楼层后不串用邀约提示');
    WA.render.setVisibility("realityEngine", false);
    a(!inject(late).includes('【真实引擎'), '源可见性关能阻止宿主注入');
  } finally {
    host.setExtensionPrompt = oldPrompt;
    WA.realityEngine.setSettings({ enabled: false });
    WA.render.setVisibility("realityEngine", true);
  }
}

module.exports = { runAll, runHost };
if (require.main === module) {
  let passed = 0, failed = 0;
  const a = (ok, label) => { if (ok) passed++; else { failed++; console.error('✗ ' + label); } };
  runAll(a);
  if (!process.argv.includes('--unit')) runHost(a);
  console.log('通过 ' + passed + ' / 失败 ' + failed);
  process.exitCode = failed ? 1 : 0;
}