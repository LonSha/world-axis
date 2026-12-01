/**
 * WorldAxis engines/opinion.js (v0.2)
 * 舆情引擎：canon新闻 / forum论坛传闻 / sandbox闲逛(NON-CANON) 三层
 * 移植自 world-backstage public-opinion.js（只读规则/trace限制/上限/claim_status）
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  // v2.15.0: 时间源单一出口。决策时间（进存档/参与判定）走 clockNow；测量时间（耗时/内存台账）走 clockWall。
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };
  const LS_KEY = 'worldaxis_opinion_settings_v1';

  // v2.7.0（收口）: 区间声明上收到登记表——此前「每N轮」的合法范围只写在设置页的
  //   `min="1" max="10"` 上，库里没有任何一处承认它是契约：读路径只夹了下界、写路径落原值。
  //   （本版正向审计扫出的同型缺陷之一；声明在此后，界面与引擎都取同一份。）
  const __REG = { key: LS_KEY, def: { enabled: true, sandboxEnabled: false, everyNRounds: 3 },
    bounds: { everyNRounds: [1, 10] }, module: 'opinion' };
  // v2.3.0: 读路径统一走 settingsBus（写路径 v0.2.0 已迁移）——此前本键 JSON 损坏会静默重置
  //   为默认（无隔离留痕），legacy 旧键迁移规则也完全不生效。
  function loadSettings() { return WA.settingsBus.read(__REG); }
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  // v2.6.0: 走 saveOrThrow 以便回传失败原因（save() 的布尔不足以说明「为什么没落盘」）
  function saveSettings(s) { return WA.settingsBus.saveOrThrow(__REG, s); }

  const OPINION_SYS = `你是「舆情观察器」，只读世界状态与暗流，产出公众舆论层内容。规则：
1. 你不改变世界事实，只描述公众能看到/传言的部分。
2. publicity=trace 的事件只能以论坛传闻形式出现（模糊说法，无可核实细节）；publicity=public 才能上新闻（允许细节）。
3. 输出上限：news≤3条、forums≤4个主题。
4. 每条必须带 related_event_id（引用已有暗流/事件标题，禁止无中生有）；无关联事件的舆情禁止产出。
5. claim_status 三值：fact(已核实) / mixed(真假掺杂) / rumor(纯传闻)。
只输出JSON：
{"news":[{"title":"...","body":"...","related_event_id":"...","claim_status":"fact|mixed|rumor","scope":"local|national|global"}],
 "forums":[{"board":"板块名","topic":"主题","related_event_id":"...","claim_status":"...","audience_tags":["..."],"replies":[{"author":"匿名昵称","text":"代表回复"}]}]}`;

  const SANDBOX_SYS = `你是「闲逛沙盒」生成器（NON-CANON，非正史）。产出一些与主线弱相关的生活化碎片：路人对话、街头小事、网络热帖。这些内容不进正史，只为世界增添烟火气。只输出JSON：{"fragments":[{"kind":"overheard|street|trending","text":"...","mood":"..."}]}，≤4条。`;

  // v2.159.0（TP2）：写回台账与取票/结算助手。被拒的写回必须可见 —— 否则「模型没返回」
  //   与「返回了但被归属检查丢掉」同形（用户只看到舆情不动，无从判断原因）。
  const _stat = { blocked: 0, passed: 0, lastBlockedReason: null };
  /** 取票 + 台账；返回 null = 无原语（不设防）、undefined = 被拒、字符串 = 票号。 */
  function claimOf(site, depFn, key) {
    if (!WA.store || typeof WA.store.claimAsync !== 'function') return null;
    const c = WA.store.claimAsync(site, { dep: depFn, key: key });
    if (!c || !c.ok) { _stat.blocked++; _stat.lastBlockedReason = (c && c.reason) || 'claim-failed'; return undefined; }
    return c.ticket;
  }
  /** 落地前复核；true = 允许写回。 */
  function settleOf(ticket, site) {
    if (!ticket || !WA.store || typeof WA.store.settleAsync !== 'function') return true;
    const v = WA.store.settleAsync(ticket, { site: site });
    if (!v || v.ok !== true) {
      const rs = (v && v.reason) || 'missing-key';
      _stat.blocked++; _stat.lastBlockedReason = rs;
      WA.log('warn', '舆情写回被拒（' + rs + '）：' + ((v && v.detail) || ''));
      return false;
    }
    return true;
  }

  const opinion = WA.opinion = {
    getSettings: loadSettings,
    /** v2.7.0（收口）: 写入即归一——与 regional/horizon 同规格。此前 `Object.assign(read(), patch)`
     *   原值落盘，而读路径 `Math.max(1, …)` 只夹下界：填 0 落盘 0、引擎按 1 轮算，两套数并存。 */
    setSettings(o) { return saveSettings(WA.settingsBus.normalize(__REG, Object.assign(loadSettings(), o || {}))); },

    /** 生成canon舆情（新闻+论坛），写入store.opinion */
    async generate() {
      const cfg = WA.apiRouter.getChannel('observe');
      if (!cfg.baseUrl || !cfg.model) return { ok: false, reason: 'no-channel' };
      const s = WA.store.get();
      const candidates = (s.currents || []).filter(c => c.publicity === 'trace' || c.publicity === 'public').slice(0, 12)
        .map(c => ({ id: c.id, t: c.title, pub: c.publicity, pt: c.public_trace || '', st: c.stage }));
      if (!candidates.length) return { ok: false, reason: 'no-candidates' };
      const prev = (s.opinion.canon || []).slice(-6).map(o => ({ t: o.title, cl: o.claim_status }));
      // v2.159.0（TP2）：取票。舆情结论依赖**候选公开事件清单**与**上轮舆情快照**——
      //   请求在飞期间事件被撤/公开度被改，这份舆情就会挂到一组已经不存在的事件上
      //   （related_event_id 悬空，且读数上看不出来：条目形状完好）。
      const dep = function () {
        const st2 = WA.store.get();
        const cands = (st2.currents || []).filter(c => c.publicity === 'trace' || c.publicity === 'public')
          .slice(0, 12).map(c => c.id + ':' + c.stage).join(',');
        const prevSig = (st2.opinion && st2.opinion.canon || []).slice(-6).map(o => o.title).join('|');
        return cands + '#' + prevSig;
      };
      const ticket = claimOf('opinion:generate', dep, 'opinion:' + dep());
      if (ticket === undefined) return { ok: false, reason: _stat.lastBlockedReason || 'claim-failed' };
      const r = await WA.apiRouter.call('observe', [
        { role: 'system', content: OPINION_SYS },
        { role: 'user', content: '【候选公开事件】' + JSON.stringify(candidates) + '\n【上轮舆情快照】' + JSON.stringify(prev) }
      ], { json: true, maxTokens: 3000, temperature: 0.8, feature: 'opinion' }).catch(e => { WA.log('warn', '舆情生成失败', e.message); return null; });
      if (!r) return { ok: false, reason: 'api-fail' };
      if (!settleOf(ticket, 'opinion:generate')) return { ok: false, reason: _stat.lastBlockedReason || 'settle-rejected' };
      const now = clockNow('opinion');
      const validTitles = new Set(candidates.map(c => c.t));
      const news = (r.news || []).slice(0, 3).filter(n => n && n.title && validTitles.has(n.related_event_id))
        .map(n => ({ title: String(n.title).slice(0, 80), body: String(n.body || '').slice(0, 300), related_event_id: n.related_event_id, claim_status: ['fact', 'mixed', 'rumor'].includes(n.claim_status) ? n.claim_status : 'rumor', scope: n.scope || 'local', at: now, kind: 'news' }));
      const forums = (r.forums || []).slice(0, 4).filter(f => f && f.topic && validTitles.has(f.related_event_id))
        .map(f => ({ board: String(f.board || '综合').slice(0, 30), topic: String(f.topic).slice(0, 80), related_event_id: f.related_event_id, claim_status: ['fact', 'mixed', 'rumor'].includes(f.claim_status) ? f.claim_status : 'rumor', audience_tags: (f.audience_tags || []).slice(0, 5), replies: (f.replies || []).slice(0, 4).map(x => ({ author: String(x.author || '匿名').slice(0, 20), text: String(x.text || '').slice(0, 150) })), at: now, kind: 'forum' }));
      WA.store.transact(draft => {
        // v2.13.0: 舆情环形挤出走单一出口（此前静默丢弃旧新闻/旧话题）
        if (WA.evict) {
          draft.opinion.canon = (draft.opinion.canon || []).concat(news);
          WA.evict.array(draft.opinion.canon, 'opinion.canon');
          draft.opinion.forum = (draft.opinion.forum || []).concat(forums);
          WA.evict.array(draft.opinion.forum, 'opinion.forum');
        } else {
          draft.opinion.canon = (draft.opinion.canon || []).concat(news).slice(-20);
          draft.opinion.forum = (draft.opinion.forum || []).concat(forums).slice(-20);
        }
        draft.opinion.updatedAt = now;
      });
      WA.log('info', `舆情结算：新闻${news.length}条 论坛${forums.length}主题`);
      _stat.passed++;
      return { ok: true, news: news.length, forums: forums.length };
    },

    /** 闲逛沙盒（NON-CANON，独立存放不进正史） */
    async generateSandbox() {
      const cfg = WA.apiRouter.getChannel('observe');
      if (!cfg.baseUrl || !cfg.model) return { ok: false, reason: 'no-channel' };
      // v2.159.0（TP2）：沙盒碎片虽 NON-CANON，也**写进本聊天的世界存档**（opinion.sandbox）——
      //   在 A 生成、回来时已是 B，碎片照样落进 B 的存档。
      const dep = function () { const st2 = WA.store.get(); return String((st2.opinion && st2.opinion.sandbox || []).length); };
      const ticket = claimOf('opinion:sandbox', dep, 'sandbox:' + dep());
      if (ticket === undefined) return { ok: false, reason: _stat.lastBlockedReason || 'claim-failed' };
      const r = await WA.apiRouter.call('observe', [
        { role: 'system', content: SANDBOX_SYS },
        { role: 'user', content: '生成一批世界碎片（纯氛围，NON-CANON）。' }
      ], { json: true, maxTokens: 1500, temperature: 1.0, feature: 'opinion.fragments' }).catch(() => null);
      if (!r || !r.fragments) return { ok: false, reason: 'api-fail' };
      if (!settleOf(ticket, 'opinion:sandbox')) return { ok: false, reason: _stat.lastBlockedReason || 'settle-rejected' };
      const now = clockNow('opinion');
      WA.store.transact(draft => {
        draft.opinion.sandbox = (r.fragments || []).slice(0, 4).map(f => ({ kind: f.kind || 'street', text: String(f.text || '').slice(0, 200), mood: f.mood || '', at: now }));
      });
      return { ok: true, count: (r.fragments || []).length };
    },

    /** v2.159.0（TP2）：写回台账只读视图（tool-diag / 专锁消费）。 */
    claimStat() { return { blocked: _stat.blocked, passed: _stat.passed, lastBlockedReason: _stat.lastBlockedReason }; },

    /** 舆情注入块（before链，visibility=opinion开启时） */
    buildOpinionBlock() {
      const s = WA.store.get();
      const canon = (s.opinion.canon || []).slice(-3);
      const forum = (s.opinion.forum || []).slice(-2);
      if (!canon.length && !forum.length) return '';
      const parts = [];
      if (canon.length) parts.push('【世界新闻】' + canon.map(n => n.title).join('；'));
      if (forum.length) parts.push('【坊间传闻】' + forum.map(f => f.topic + '（' + f.claim_status + '）').join('；'));
      return '<world_axis_opinion>\n' + parts.join('\n') + '\n</world_axis_opinion>';
    }
  };

  // after链：每N轮自动生成舆情
  let roundCount = 0;
  WA.workflow.register({
    id: 'opinion.tick', chain: 'after', order: 50, label: '舆情观察（每N轮）',
    async run() {
      const st = loadSettings();
      // v2.4.0: 三处子键都走归一化/回落——`!st.enabled` 对 undefined 与 'false' 同为「关」，
      //   `Math.max(1, undefined)` = NaN，而 `n % NaN !== 0` 恒真 → 舆情生成被永久跳过。
      if (!WA.settingsBus.toBool(st.enabled, __REG.def.enabled)) return;
      roundCount++;
      const n = Number(st.everyNRounds);
      const every = Math.max(1, isFinite(n) && n > 0 ? n : __REG.def.everyNRounds);
      if (roundCount % every !== 0) return;
      await WA.opinion.generate();
      if (WA.settingsBus.toBool(st.sandboxEnabled, __REG.def.sandboxEnabled)) await WA.opinion.generateSandbox();
    }
  });
})();