/** 真实引擎：按事件检查证据；不做结算、不代写人物意愿。 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const DEF = { enabled: false, mode: 'world', detail: 'standard' };
  const REG = { key: 'worldaxis_reality_engine_settings_v1', def: DEF, module: 'realityEngine' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([REG]);
  const DETAILS = ['light', 'standard', 'detailed'];
  // e = 世界/事件证据，p = 必须对上当事者的证据。同名检查可以由各业务真源提供，不另存。
  const CHECKS = {
    invitation: { e: ['channel', 'timeWindow'], p: ['informed', 'willing', 'available'], roles: { inviter: ['canContact'], recipient: ['informed', 'willing', 'available'] } },
    ride: { e: ['vehicleReady', 'route'], p: ['support', 'canCope', 'feedback'], roles: { driver: ['canControl', 'feedback'], passenger: ['support', 'canCope', 'feedback'] } },
    travel: { e: ['route', 'duration'], p: ['canMove', 'departure'] },
    trade: { e: ['terms', 'resources', 'delivery'], p: ['informed', 'willing', 'authority'] },
    knowledge: { e: [], p: ['access', 'observed', 'understood'] },
    authority: { e: ['procedure'], p: ['authority', 'identity', 'scope'] },
    promise: { e: ['terms', 'timeWindow'], p: ['informed', 'willing', 'commitment'] },
    care: { e: ['resources', 'timeWindow'], p: ['access', 'canHelp', 'response'] },
    conflict: { e: ['opportunity', 'aftermath'], p: ['perceived', 'canAct', 'feedback'] },
    extraordinary: { e: ['worldRule', 'condition', 'cost'], p: ['access', 'feedback'] },
    general: { e: ['prerequisite'], p: ['informed', 'canAct', 'feedback'] }
  };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function getSettings() {
    const raw = WA.settingsBus ? WA.settingsBus.read(REG) : null;
    const cfg = Object.assign({}, DEF, raw || {});
    return { enabled: cfg.enabled === true, mode: cfg.mode === 'manual' ? 'manual' : 'world',
      detail: DETAILS.includes(cfg.detail) ? cfg.detail : 'standard' };
  }
  function setSettings(patch) {
    if (!WA.settingsBus) return { ok: false, reason: '设置服务不可用' };
    const p = patch || {};
    if (typeof p !== 'object' || Array.isArray(p) || Object.keys(p).some(k => !own(DEF, k))
        || (own(p, 'enabled') && typeof p.enabled !== 'boolean')
        || (own(p, 'mode') && !['world', 'manual'].includes(p.mode))
        || (own(p, 'detail') && !DETAILS.includes(p.detail))) return { ok: false, reason: '真实引擎设置无效' };
    try {
      const saved = WA.settingsBus.saveOrThrow(REG, Object.assign(getSettings(), p));
      return saved && saved.ok ? { ok: true, settings: getSettings() } : { ok: false, reason: '真实引擎设置未保存' };
    } catch (_) { return { ok: false, reason: '真实引擎设置未保存' }; }
  }
  // 证据由调用者从业务真源交付；只有已授权的、带出处的布尔事实参加判定。
  function review(event) {
    const ev = event || {};
    const type = typeof ev.type === 'string' && own(CHECKS, ev.type) ? ev.type : 'general';
    const rules = CHECKS[type];
    const participants = Array.isArray(ev.participants) ? ev.participants : [];
    const evidence = Array.isArray(ev.evidence) ? ev.evidence : [];
    // 超预算整批不判：只看前半批可能漏掉反证，不能因此放行。
    if (participants.length > 12 || evidence.length > 256) return { type, status: 'unknown', reason: 'input-limit', checks: [] };
    const ids = new Map();
    for (const p of participants) {
      const id = typeof p === 'string' ? p : p && p.id;
      const role = typeof p === 'object' && p ? p.role : null;
      if (typeof id !== 'string' || !id.trim() || id.length > 120 || ids.has(id)
          || (role != null && (!rules.roles || !own(rules.roles, role)))) {
        return { type, status: 'unknown', reason: 'invalid-participant', checks: [] };
      }
      ids.set(id, role);
    }
    const checks = [];
    function check(key, subject) {
      const rows = evidence.filter(r => r && r.key === key && r.visible === true
        && typeof r.basis === 'string' && r.basis.trim() && typeof r.value === 'boolean'
        && (subject === null ? r.subject == null && r.observer == null : r.subject === subject && r.observer === subject));
      // 同时有正反信号不是 supported；不让列表顺序决定真实。
      const state = rows.some(r => r.value === false) ? 'conflict' : rows.length ? 'supported' : 'unknown';
      checks.push({ key, subject, state });
    }
    rules.e.forEach(k => check(k, null));
    ids.forEach((role, id) => (role ? rules.roles[role] : rules.p).forEach(k => check(k, id)));
    if (rules.roles) {
      const roles = [...ids.values()];
      Object.keys(rules.roles).forEach(role => {
        if (!roles.includes(role)) checks.push({ key: 'participant:' + role, subject: null, state: 'unknown' });
      });
    } else if (!ids.size) checks.push({ key: 'participant', subject: null, state: 'unknown' });
    const status = checks.some(c => c.state === 'conflict') ? 'conflict'
      : checks.some(c => c.state === 'unknown') ? 'unknown' : 'supported';
    return { type, status, checks };
  }
  function focus(chat) {
    // 宿主真实出站聊天优先。只读有限窗口中的最近普通玩家楼层（允许重生成时末条是 AI）。
    if (!Array.isArray(chat)) return '';
    const start = Math.max(0, chat.length - 8);
    for (let i = chat.length - 1; i >= start; --i) {
      const m = chat[i];
      if (m && m.is_user === true && m.is_system !== true) return typeof m.mes === 'string' ? m.mes.slice(0, 1800) : '';
    }
    return '';
  }
  function buildBlock(chat, events) {
    const cfg = getSettings();
    if (!cfg.enabled) return '';
    const cue = focus(chat);
    // 只接受本轮调用者交付的可见事件。结果只转成固定措辞，不回显证据正文或人员标识。
    const statuses = Array.isArray(events) ? events.slice(0, 6).filter(e => e && e.visible === true).map(e => review(e).status) : [];
    if (!cue.trim() && !statuses.length) return '';
    const out = ['【真实引擎｜续写约束，不是已发生的事】',
      '区分提议、各人知情与作答、实际执行和后果；不要把玩家的意图当成别人的答复，把未知当成事实。',
      '按时间地点、权限资源、身体处境、角色作息/关系/意愿和已生效的世界规律取证。缺关键依据就先写可证的一步；有充分理由可以跳过例行过程，不强迫解释，也不替角色拒绝。'];
    if (cfg.mode === 'world') {
      const t = WA.theme && WA.theme.statView ? WA.theme.statView().themes : [];
      if (Array.isArray(t) && t.some(k => ['fantasy', 'scifi', 'xianxia'].includes(k))) {
        out.push('奇幻、科幻或超常设定优先按已建立的能力及条件、范围和代价；题材不是能力证明，也不会替当事人作答。');
      } else out.push('按本局已建立的常识与例外判断；题材未定也不要自行给世界添加限制或便利。');
    } else if (cfg.detail === 'detailed') {
      out.push('关键跳步留下能看见的反应或选择；影响未消退，不因换视角、到场或切幕归零。');
    } else if (cfg.detail === 'light') out.push('只交代足以改变结果或选择的一步，不逐项说明。');
    if (/(邀约|邀请|邀.{0,8}出|约.{0,12}(出去|出来|出门|见面|碰头|过来)|叫.{0,12}(出去|出来|出门|过来))/.test(cue)
        || /(?:打.{0,10}电话|电话.{0,8}里).{0,42}(?:要不要|出来|出去|出门|过来|见面)/.test(cue)) {
      out.push('若是邀约：接通、听懂、愿去、现在能去、实际出门是不同节点。深夜且无铺垫时先按本人处境写；事先约好、可信紧急理由或已知默契可支持简写。');
    }
    if (/(仿赛|摩托|机车)/.test(cue) && /(后座|后排|载人|乘客|坐在.{0,6}后面)/.test(cue)) {
      out.push('若是载人骑行：驾驶员能预判和控制，后座未必；按车的布局、支撑姿势与各人经验写，不把驾驶员的体感复制给后座，也不指定她必须害怕或搂人。');
    }
    // 条件句用于提示重点，不把匹配当事实。每轮至多再附一类专项提示。
    const other = [
      [/(交易|成交|付[款钱]|签(约|合同)|交割)/, '若是交易：分开报价、双方接受、资源/权限和实际交付；承诺付款不是已到账。'],
      [/(赶到|抵达|赶往|出发|瞬移|传送)/, '若是转场：出发和到达之间保留已确立的路径、用时或超常能力条件，不默认已经到场。'],
      [/(偷听|听说|收到消息|泄密|得知|目击)/, '若是新情报：检查谁实际接触、看清或听懂；传言和旁观者掌握的信息不能直接变成当事人的事实。'],
      [/(批准|授权|签发|许可|通行证)/, '若是权限：身份不自动等于授权；看谁能签、权限到哪、程序是否真的完成。'],
      [/(承诺|保证|发誓|爽约)/, '若是承诺：听见、接受和履行分开；别把誓言提前兑现。'],
      [/(照护|照料|求助|救助|送医)/, '若是求助或照护：收到请求不等于能来或已经接手，先看在场、能力和可用资源。'],
      [/(争执|争吵|冲突|对峙)/, '若是冲突：分开各人的所见、能做的事和结束后的影响；沉默不等于认同，停下来不等于事情已解决。'],
      [/(施法|法术|超能力|结界|神器)/, '若是超常事件：以本世界已建立的权限、触发条件、范围和代价为准；不能因情节需要临时免除。']
    ];
    const hit = other.find(rule => rule[0].test(cue));
    if (hit && out.length < 6) out.push(hit[1]);
    if (statuses.includes('conflict')) out.push('本轮候选有已知冲突：不要越过冲突直接写成已执行；保留角色的查证、改道或另作决定。');
    if (statuses.includes('unknown')) out.push('本轮候选有未明前提：先写已有证据支持的步骤，不凭空补齐结论。');
    return out.join('\n');
  }
  WA.realityEngine = { getSettings, setSettings, review, buildBlock };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/reality-engine.js', { kind: 'engine' });
})();