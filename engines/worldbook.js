/**
 * WorldAxis engines/worldbook.js (v0.8)
 * 当前聊天世界书读取 + 蓝绿灯关键词触发引擎
 * 缝合来源：DlSNlGHT World —— world-engine-worldbook.js
 *
 * 机制：
 *  - 读取酒馆当前世界书条目（动态import world-info.js）
 *  - 按聊天隔离持久化已选条目 + 每条触发覆写（const|key|off）
 *  - 复刻酒馆关键词匹配：正则键/整词匹配(仅ASCII)/次键四逻辑(AND_ANY|NOT_ALL|NOT_ANY|AND_ALL)
 *  - 只扫描本扩展喂给推演的上下文，不监听酒馆聊天扫描（解耦）
 *  - 过滤 TavernDB-ACU 开头条目（不显示不可选不注入）
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  // v2.15.0: 时间源单一出口。决策时间（进存档/参与判定）走 clockNow；测量时间（耗时/内存台账）走 clockWall。
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };
  const mainWin = WA.mainWin || window;
  const LS_PREFIX = 'worldaxis_wb_selection_';

  let worldInfoModulePromise = null;
  // v2.35.0: 条目缓存——面板同步渲染 / 无头测试 seedEntries mock，不必真 import 酒馆模块。
  let cachedEntries = [];

  const LOGIC = { AND_ANY: 0, NOT_ALL: 1, NOT_ANY: 2, AND_ALL: 3 };
  const OVERRIDE_VALUES = ['const', 'key', 'off'];

  // ── 读取状态（v2.655.0 起，V41 §2 第一批）────────────────────────────
  // 治的病：`buildPromptSection` 此前把「没选条目 / 全禁用 / 本轮无激活 / 读失败」
  //   四种情况都返回同一个空串，调用方（backstage）分不出「本来没有」与「没读到」。
  //   这与本仓反复记档的「缺席 ≠ 拒收」同形同源，只是换了层皮。
  // 口径：status 是**读数**，不是判断；每种状态各自有 reason，不许糊成「失败」。
  const READ_STATUS = Object.freeze({
    IDLE: 'idle',                 // 还没读过
    READY: 'ready',               // 有内容投出
    NO_SELECTION: 'no-selection', // 当前聊天没选条目（用户的意图，不是错误）
    ALL_DISABLED: 'all-disabled',  // 选了但全被禁用（切换履历，不是错误）
    NO_ACTIVE: 'no-active',       // 触发引擎本轮无命中（绿灯闸结果，不是错误）
    UNSUPPORTED: 'unsupported',   // 宿主没有 getSortedEntries（环境，不是事实）
    READ_FAILED: 'read-failed',   // 读完抛错（真错误）
    STALE: 'stale'                // 读期间当前聊天变了（结果不得采用）
  });
  let lastRead = Object.freeze({ status: 'idle', reason: '', at: 0, detail: null });

  /** 读数出口：读侧只看这一个函数，不各自猜「为什么没有内容」。 */
  function readState() { return lastRead; }
  function noteRead(status, reason, detail) {
    lastRead = Object.freeze({
      status: String(status || 'idle'),
      reason: String(reason || ''),
      at: clockNow('worldbook'),
      detail: detail && typeof detail === 'object' ? Object.freeze({ ...detail }) : null
    });
    return lastRead;
  }


  function getChatId() {
    try { return WA.store.currentBranchId ? ('c' + WA.store.currentBranchId()) : 'default'; }
    catch (e) { return 'default'; }
  }
  function getSelectionKey() { return LS_PREFIX + getChatId(); }

  function sanitizeOverrides(obj) {
    const out = {};
    if (obj && typeof obj === 'object') {
      for (const k in obj) {
        if (typeof k === 'string' && OVERRIDE_VALUES.indexOf(obj[k]) !== -1) out[k] = obj[k];
      }
    }
    return out;
  }

  function parseStored(raw) {
    try {
      const data = JSON.parse(raw || '[]');
      if (Array.isArray(data)) return { ids: data.filter(id => typeof id === 'string'), t: 0, overrides: {} };
      if (data && Array.isArray(data.ids)) {
        return { ids: data.ids.filter(id => typeof id === 'string'), t: Number(data.t) || 0, overrides: sanitizeOverrides(data.overrides), autoGreen: data.autoGreen === true };
      }
    } catch (e) {}
    return { ids: [], t: 0, overrides: {} };
  }

  // v2.11.0: 读失败与「用户没选过条目」必须分开。此前两者都得到 {ids:[]} / false，
  //   于是「选择的世界书条目读不出来」会表现为「用户没选任何条目」——注入静默少一块，
  //   而界面上没有任何异常（与 workflow/inject/index 三处日志静默清空同型）。
  function noteWbRead(key, err) {
    try { if (WA.store && typeof WA.store.reportReadFail === 'function') WA.store.reportReadFail('worldbookSelection', key, err); } catch (e) {}
  }
  function readStored() {
    let raw = null;
    try { raw = mainWin.localStorage.getItem(getSelectionKey()); }
    catch (e) { noteWbRead(getSelectionKey(), e); return { ids: [], t: 0, overrides: {}, readFailed: true }; }
    return parseStored(raw);
  }
  function hasSelection() {
    try { return mainWin.localStorage.getItem(getSelectionKey()) !== null; }
    catch (e) { noteWbRead(getSelectionKey(), e); return false; }
  }
  function getSelectedIds() { return readStored().ids; }
  function getOverrides() { return readStored().overrides; }

  function persistSelection(ids, overrides) {
    const uniqueIds = [...new Set(Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [])];
    const idSet = new Set(uniqueIds);
    const ov = sanitizeOverrides(overrides);
    const trimmed = {};
    for (const k in ov) if (idSet.has(k)) trimmed[k] = ov[k];
    // v2.568.0：autoGreen 是同一份选择的开关位，存盘必须带上——否则「保存一次选择」会把它静默清回默认。
    mainWin.localStorage.setItem(getSelectionKey(), JSON.stringify({ ids: uniqueIds, t: clockNow('worldbook'), overrides: trimmed, autoGreen: autoGreenOn() }));
  }
  function saveSelectedIds(ids) { persistSelection(ids, readStored().overrides); }
  function saveSelection(ids, overrides) { persistSelection(ids, overrides); }

  function getEntryId(entry) { return `${entry.world || '未知世界书'}::${entry.uid}`; }
  /**
   * v2.655.0（V41 §2 第二批 · C3 keys-not-identity / C11 visibility-in-heading）：
   *   此前 comment 为空时依次回落「keys 拼接」「正文前 40 字」。两条回落的主体都是错的：
   *     · keys 是**命中条件**，不是身份 —— 共享同一个键的几条不同条目（不同世界线 / 不同版本）
   *       在标题上长得一模一样，于是「投出去的是哪一条」在投的那一刻就分不清了；
   *     · 正文前 40 字既不是名字，又让同一段文字在 payload 里出现两次（标题 + 正文）。
   *   现在只走 comment → character → `条目 <uid>`：没有名字就如实说「没有名字」，
   *   不拿一把键、也不拿一段正文去冒充它。
   */
  function getEntryTitle(entry) {
    const comment = String(entry.comment || '').trim();
    if (comment) return comment;
    const character = String(entry.character || '').trim();
    if (character) return character;
    const uid = entry.uid === undefined || entry.uid === null ? '?' : entry.uid;
    return `条目 ${uid}`;
  }

  async function getWorldInfoModule() {
    if (!worldInfoModulePromise) {
      worldInfoModulePromise = import('/scripts/world-info.js').catch(error => {
        worldInfoModulePromise = null;
        throw error;
      });
    }
    return worldInfoModulePromise;
  }

  async function loadCurrentEntries() {
    // 读前记下「这是哪个聊天」：读完要对一次。切聊天时 selection 是按 chatId 隔离的，
    // 但**读取过程本身**跨了聊天边界，旧聊天的条目会被投进新聊天的推演。
    const chatAtStart = getChatId();
    const module = await getWorldInfoModule();
    if (typeof module.getSortedEntries !== 'function') {
      noteRead(READ_STATUS.UNSUPPORTED, '宿主世界书模块没有 getSortedEntries（版本不支持，不是「没有条目」）');
      throw new Error('当前 SillyTavern 版本不支持读取世界书条目');
    }
    const entries = await module.getSortedEntries();
    if (getChatId() !== chatAtStart) {
      noteRead(READ_STATUS.STALE, '读取期间当前聊天已变化，本次结果不得采用');
      const stale = new Error('世界书读取期间当前聊天已变化');
      stale.wbStatus = READ_STATUS.STALE;
      throw stale;
    }
    const mapped = (Array.isArray(entries) ? entries : [])
      .filter(entry => entry && entry.uid !== undefined && String(entry.content || '').trim())
      // 过滤面与「名字从哪来」同源：comment 里带前缀算它；keys 里带前缀也算它 ——
      //   keys 不认人（C3），但它是**来源标记**，这件事与「身份」无关。
      .filter(entry => !String(entry.comment || '').trim().startsWith('TavernDB-ACU'))
      .filter(entry => !(Array.isArray(entry.key) && entry.key.some(k => String(k === null || k === undefined ? '' : k).trim().startsWith('TavernDB-ACU'))))
      .map(entry => ({
        id: getEntryId(entry),
        uid: entry.uid,
        world: entry.world || '未知世界书',
        // v2.655.0（V41 §2 第二批 · C10）：世界书名的**原样**（空就是空）。
        //   `world` 那个字段带着「未知世界书」的显示兜底，兜底名不能进索引 ——
        //   否则所有没有书名的条目会与一本真叫这个名字的书并成一类。
        worldRaw: String(entry.world || '').trim(),
        title: getEntryTitle(entry),
        // v2.655.0：**不 trim**。逐字是候选层的全部价值（C1 worldbook-verbatim）；
        //   需要修剪的读侧自己修，别在读的那一刻把证据吃掉。
        content: entry.content === null || entry.content === undefined ? '' : String(entry.content),
        // v2.655.0（V41 §2 第二批 · C3）：身份来源带出来，索引与标题都只认这两样。
        comment: String(entry.comment || '').trim(),
        character: String(entry.character || '').trim(),
        // v2.655.0（V41 §2 第二批 · C9 position-fidelity）：位置原样带出，一个都不补。
        order: entry.order === undefined ? null : entry.order,
        position: entry.position === undefined ? null : entry.position,
        depth: entry.depth === undefined ? null : entry.depth,
        role: entry.role === undefined ? null : entry.role,
        disabled: entry.disable === true || entry.enabled === false,
        constant: entry.constant === true,
        vectorized: entry.vectorized === true,
        selective: entry.selective === true,
        selectiveLogic: Number(entry.selectiveLogic) || 0,
        keys: Array.isArray(entry.key) ? entry.key.filter(k => typeof k === 'string' && k.trim()) : [],
        secondaryKeys: Array.isArray(entry.keysecondary) ? entry.keysecondary.filter(k => typeof k === 'string' && k.trim()) : [],
        caseSensitive: entry.caseSensitive === true,
        matchWholeWords: entry.matchWholeWords === true,
        // v2.655.0（V41 §2 第二批 · C6/C7）：声音只透传作者写下声明，没写就是空串（= 未声明）。
        voice: String(entry.voice || '').trim()
      }));
    seedEntries(mapped);
    return mapped;
  }

  /** v2.35.0: 无头/面板写入条目缓存（loadCurrentEntries 成功路径也会走这里） */
  function seedEntries(list) {
    cachedEntries = Array.isArray(list) ? list.slice() : [];
    // v2.655.0（V41 §2 第二批 · C9）：**缓存变 = 索引变**。
    //   索引跟着「读到的条目」走，不跟着「这一轮注入了哪几条」走 ——
    //   面板的 order/position（`previewActivation`）复用的正是这份缓存；
    //   若索引只在「有条目命中」之后才建，「一条都没命中」的那些轮次里
    //   面板会把「位置」显示成未知 —— 那不是未知，是没人问过宿主。
    //   建不起来照样放行（读数是读数，不是闸门）。
    try {
      if (WA.wbIndex && typeof WA.wbIndex.indexEntries === 'function') WA.wbIndex.indexEntries(cachedEntries);
    } catch (e) { WA.log('warn', '世界书候选索引建立失败（本次读取照走）', e); }
    return cachedEntries.length;
  }
  function peekEntries() { return cachedEntries.slice(); }

  /**
   * v2.35.0: 蓝绿灯触发预览（同步，读缓存 + 当前选择/覆写）。
   * 触发关闭时已选条目视为全量注入；未选/禁用单独标原因。
   */
  function previewActivation(scanText) {
    const stored = readStored();
    const selectedIds = new Set(stored.ids || []);
    const overrides = stored.overrides || {};
    const triggerOn = triggerEnabled();
    const text = String(scanText || '');
    return peekEntries().map(function (entry) {
      const selected = selectedIds.has(entry.id);
      const mode = overrides[entry.id] || 'auto';
      let act;
      if (!selected) act = { active: false, reason: '未选' };
      else if (entry.disabled) act = { active: false, reason: '条目禁用' };
      else if (!triggerOn) act = { active: true, reason: '触发关闭·全量注入' };
      else act = activationOf(entry, text, mode);
      const pos = (WA.wbIndex && typeof WA.wbIndex.positionOf === 'function') ? WA.wbIndex.positionOf(entry.id) : null;
      // v2.655.0（V41 §2 第二批 · C6/C7）：声音读数。`unspecified` 是**未声明**，不是「没有声音」——
      //   这两个在读侧必须分得开，否则「作者没写」会被读成「作者说它不重要」。
      const voice = (WA.wbConstraints && typeof WA.wbConstraints.voiceOf === 'function')
        ? WA.wbConstraints.voiceOf(entry) : 'unspecified';
      return {
        id: entry.id, title: entry.title, world: entry.world,
        selected: selected, override: mode,
        keys: entry.keys || [], constant: !!entry.constant, disabled: !!entry.disabled,
        active: !!act.active, reason: act.reason,
        // v2.655.0（V41 §2 第二批 · C9 position-fidelity）：位置原样带出（缺就是 null）。
        //   面板要能回答「这条排第几」—— 而位置正是本轮之前读完就丢掉的那个字段。
        order: pos ? pos.order : null,
        position: pos ? pos.position : null,
        voice: voice
      };
    });
  }

  // ── 蓝绿灯触发引擎 ─────────────────────────────────────
  function triggerEnabled() {
    try {
      const s = WA.backstage && WA.backstage.getSettings ? WA.backstage.getSettings() : {};
      return s.worldbookTrigger === true;
    } catch (e) { return false; }
  }

  function parseRegexKey(str) {
    const m = /^\/(.+)\/([a-z]*)$/i.exec(str);
    if (!m) return null;
    try { return new RegExp(m[1], m[2]); } catch (e) { return null; }
  }

  function matchKey(text, key, caseSensitive, matchWholeWords) {
    if (typeof key !== 'string' || !text) return false;
    const needle = key.trim();
    if (!needle) return false;
    const re = parseRegexKey(needle);
    if (re) { try { return re.test(text); } catch (e) { return false; } }
    if (matchWholeWords && /[A-Za-z0-9_]/.test(needle) && /^[\x00-\x7F]+$/.test(needle)) {
      const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      try { return new RegExp('(?:^|\\W)(?:' + esc + ')(?:\\W|$)', caseSensitive ? '' : 'i').test(text); } catch (e) {}
    }
    return caseSensitive ? text.indexOf(needle) !== -1 : text.toLowerCase().indexOf(needle.toLowerCase()) !== -1;
  }

  // ── v2.568.0（引擎深度第二主线）：常驻条目的**关键词闸** ──────────────
  //
  // 治的病：`constant` / 强制常驻的条目**恒常占上下文预算**，与「本轮聊到没聊到它」无关。
  //   本仓此前的做法是事后结算采纳率（engines/inject-value.js），能事后看出「这条没人用」，
  //   但**本轮仍然已经注进去了** —— 读数能追责，不能止损。
  //
  // 所以在这里加一道**事前**闸：常驻条目若能从它的标题/正文里派生出合格的**短词**
  //   （engines/green-keys.js 的口径：2–6 字、非分类名、非抽象名、非句子碎片），
  //   而本轮上下文一个都没命中，则**本轮**不注入；下一轮重新判。
  //
  // 四条否定式边界（缺一条就会静默丢内容，这正是本闸最大的风险）：
  //   ① **默认关闭**（`autoGreen` 位默认 false）—— 关闭时 `activationOf` 行为逐字不变；
  //   ② **派生不出键就放行**（fail-open）：「没有键」不等于「不相关」，否则短条目全被误杀；
  //   ③ **本轮为空文本时放行**：没有可扫的上下文时不能判「没命中」；
  //   ④ **只作用于常驻面**：本来就走关键词的条目不受影响（它们已经是「按需」的了）。
  //   另：触发关闭（全量注入）模式下本闸不参与 —— 那是用户显式要的「全量」。
  function autoGreenOn() {
    try { return readStored().autoGreen === true; } catch (e) { return false; }
  }
  function setAutoGreen(on) {
    const st = readStored();
    if (st.readFailed) return { ok: false, reason: 'read-failed' };
    try {
      mainWin.localStorage.setItem(getSelectionKey(), JSON.stringify({
        ids: st.ids || [], t: clockNow('worldbook'), overrides: st.overrides || {}, autoGreen: !!on
      }));
      return { ok: true, autoGreen: !!on };
    } catch (e) { return { ok: false, reason: 'write-failed' }; }
  }
  /** 从条目标题+正文派生短键（纯派生，不落盘不改条目）。 */
  function greenKeysOf(entry) {
    const GK = WA.greenKeys;
    if (!GK || typeof GK.deriveGreenKeys !== 'function') return [];
    try {
      const names = [getEntryTitle(entry)];
      const body = String(entry && entry.content || '').split(/\n/).slice(0, 4);
      for (let i = 0; i < body.length; i++) if (String(body[i]).trim()) names.push(String(body[i]).trim());
      const ks = GK.deriveGreenKeys(names, { max: 12 });
      return Array.isArray(ks) ? ks : [];
    } catch (e) { return []; }
  }
  /** 常驻条目的相关性判决。返回 { active, reason }，语义与 activationOf 同构。 */
  function constGate(entry, scanText) {
    // 边界④（纵深防御）：本闸只服务于常驻面 —— 调用方传错条目也不能让它误伤
    //   本来就走关键词的条目（那些条目自己已经是「按需」的了）。
    if (!entry || entry.constant !== true) return { active: true, reason: 'not-const(放行)' };
    if (!autoGreenOn()) return { active: true, reason: null };
    const text = String(scanText == null ? '' : scanText);
    if (!text) return { active: true, reason: 'no-text(放行)' };
    const keys = greenKeysOf(entry);
    if (!keys.length) return { active: true, reason: 'no-green-keys(放行)' };
    for (let i = 0; i < keys.length; i++) {
      if (text.indexOf(keys[i]) >= 0) return { active: true, reason: '🔵常驻·绿灯命中「' + keys[i] + '」' };
    }
    return { active: false, reason: '🔵常驻但本轮无命中（绿灯闸）', keys: keys };
  }

  function activationOf(entry, scanText, mode) {
    const m = mode || 'auto';
    if (m === 'off') return { active: false, reason: '关闭(覆写)' };
    if (m === 'const') {
      const g = constGate(entry, scanText);
      return g.active ? { active: true, reason: g.reason || '强制常驻(覆写)' } : { active: false, reason: g.reason, keys: g.keys };
    }
    if (m === 'auto' && entry.constant) {
      const g = constGate(entry, scanText);
      return g.active ? { active: true, reason: g.reason || '🔵常驻' } : { active: false, reason: g.reason, keys: g.keys };
    }
    const primary = entry.keys || [];
    if (!primary.length) return { active: false, reason: entry.vectorized ? '🔗向量条目(不触发)' : '无主关键词' };
    const cs = entry.caseSensitive, mw = entry.matchWholeWords;
    const hitKey = primary.find(k => matchKey(scanText, k, cs, mw));
    if (!hitKey) return { active: false, reason: '🟢未命中' };
    const sec = entry.secondaryKeys || [];
    if (!entry.selective || !sec.length) return { active: true, reason: '🟢命中「' + hitKey + '」' };
    const anySec = sec.some(k => matchKey(scanText, k, cs, mw));
    const allSec = sec.every(k => matchKey(scanText, k, cs, mw));
    let ok;
    switch (entry.selectiveLogic) {
      case LOGIC.AND_ALL: ok = allSec; break;
      case LOGIC.NOT_ALL: ok = !allSec; break;
      case LOGIC.NOT_ANY: ok = !anySec; break;
      default: ok = anySec;
    }
    return { active: ok, reason: ok ? ('🟢命中「' + hitKey + '」+次键') : '🟢主命中但次键逻辑不满足' };
  }

  function isEntryActive(entry, scanText, mode) { return activationOf(entry, scanText, mode).active; }

  // ── v2.655.0（V41 §2 第二批）：条目的三个面 —— 名、正文、世界书 ────────────
  //   三段都**先问索引**（engines/wb-index.js），索引不认识这条才退回缓存字段。
  //   退回不是「等价替代」：索引在的时候拿到的是**逐字原文**与**纯身份**，退回拿到的是缓存里那份。
  function titleOf(entry) {
    const idn = (WA.wbIndex && typeof WA.wbIndex.identityOf === 'function') ? WA.wbIndex.identityOf(entry.id) : null;
    const raw = (idn && idn.name) ? idn.name : getEntryTitle(entry);
    // 直接读 `WA.wbConstraints.stripMarker`（不用局部别名）：这两个调用要能被**静态面**看到。
    //   用 `const C = WA.wbConstraints` 再 `C.stripMarker(...)` 时，扫描器只看到「有个局部变量被调」，
    //   于是把 stripMarker / route 判成「外部零引用的过度导出」——判据没瞎，是我写窄了它的输入面。
    const bare = (WA.wbConstraints && typeof WA.wbConstraints.stripMarker === 'function')
      ? WA.wbConstraints.stripMarker(raw).trim() : raw;
    return bare || raw || '条目 ?';
  }
  function worldOf(entry) {
    const src = (WA.wbIndex && typeof WA.wbIndex.sourceOf === 'function') ? WA.wbIndex.sourceOf(entry.id) : null;
    const w = (src && src.world) ? src.world : String(entry.world || '').trim();
    return w || '未知世界书';
  }
  function bodyOf(entry) {
    if (WA.wbIndex && typeof WA.wbIndex.verbatimOf === 'function') {
      const v = WA.wbIndex.verbatimOf(entry.id);
      if (v !== null) return v;   // null = 索引不认识这条（缺席），才退回缓存；'' = 它本来就是空的
    }
    return entry.content === null || entry.content === undefined ? '' : String(entry.content);
  }

  /**
   * 组装条目文本。三条口径同时生效，且**未声明的条目走旧路**（默认行为逐字不变）：
   *   ① 正文用逐字原文（C1）；② 标题只认 comment/character（C3/C11）；
   *   ③ 三种声音分道：claim 只进语气候选、veiled 只出标题（C6/C7）。
   * 顺序口径（C9）：主语序 = 入参顺序（宿主 `getSortedEntries()` 给的顺序），不在这里重排。
   */
  function composeEntries(list) {
    const arr = Array.isArray(list) ? list : [];
    const routed = (WA.wbConstraints && typeof WA.wbConstraints.route === 'function')
      ? WA.wbConstraints.route(arr)
      : { fact: [], claim: [], veiled: [], unspecified: arr.slice() };
    const claimed = new Set(routed.claim);
    const veiled = new Set(routed.veiled);
    const main = arr.filter(entry => !claimed.has(entry) && !veiled.has(entry));
    const blocks = main.map(entry => `【${worldOf(entry)} / ${titleOf(entry)}】\n${bodyOf(entry)}`);
    if (routed.claim.length) {
      blocks.push('【语气候选（未经证实 · 只能借语气，不得当作已发生）】\n'
        + routed.claim.map(entry => `- ${worldOf(entry)} / ${titleOf(entry)}`).join('\n'));
    }
    if (routed.veiled.length) {
      blocks.push('【此处是空白（只标出这里有一块未揭示的设定，禁止填空）】\n'
        + routed.veiled.map(entry => `- ${worldOf(entry)} / ${titleOf(entry)}`).join('\n'));
    }
    return { text: blocks.join('\n\n'), claim: routed.claim.length, veiled: routed.veiled.length, unclassified: routed.unspecified.length };
  }

  /**
   * 构建世界书注入段。scanText：本扩展喂给推演的上下文（近期对话）。
   * 触发关闭时全部已选条目注入。
   */
  async function buildPromptSection(scanText) {
    const stored = readStored();
    const selectedIds = new Set(stored.ids);
    if (!selectedIds.size) {
      noteRead(READ_STATUS.NO_SELECTION, '当前聊天未选择任何世界书条目');
      return '';
    }

    const triggerOn = triggerEnabled();
    const overrides = stored.overrides || {};
    const text = String(scanText || '');

    try {
      const entries = await loadCurrentEntries();
      const pool = entries.filter(entry => selectedIds.has(entry.id) && !entry.disabled);
      if (!pool.length) {
        noteRead(READ_STATUS.ALL_DISABLED, '已选条目全部处于禁用状态', { selected: selectedIds.size });
        return '';
      }

      let selectedEntries;
      if (triggerOn) {
        const decided = pool.map(entry => {
          const r = activationOf(entry, text, overrides[entry.id]);
          return { entry, active: r.active, reason: r.reason };
        });
        selectedEntries = decided.filter(d => d.active).map(d => d.entry);
        WA.log('info', `世界书蓝绿灯：${selectedEntries.length}/${pool.length} 注入`);
      } else {
        selectedEntries = pool;
      }

      if (!selectedEntries.length) {
        noteRead(READ_STATUS.NO_ACTIVE, '本轮没有任何已选条目通过触发判定', { pool: pool.length });
        return '';
      }

      // v2.655.0（V41 §2 第二批）：建候选索引（只读）。它建不起来就**放行本次注入** ——
      //   索引是读数，不是闸门；读数坏了不该让世界书整段消失。
      // v2.655.0（V41 §2 第二批）：索引已在 `seedEntries`（缓存变 = 索引变）里建好，
      //   这里只**读**它，不再建第二份 —— 两份真源就是下一个「读数对不上」的来源。
      const wbStat = (WA.wbIndex && typeof WA.wbIndex.stat === 'function') ? WA.wbIndex.stat() : null;

      const composed = composeEntries(selectedEntries);

      noteRead(READ_STATUS.READY, `${selectedEntries.length}/${pool.length} 条注入`, {
        injected: selectedEntries.length,
        pool: pool.length,
        trigger: triggerOn,
        // v2.655.0：读数带出「索引到了几条 / 分道后各几条」。没有分道的条目记 unclassified，
        //   它是**未声明**，不是「没有声音」—— 这两个数在日志里必须能分开看。
        verbatim: wbStat ? wbStat.count : 0,
        claim: composed.claim,
        veiled: composed.veiled,
        unclassified: composed.unclassified
      });

      // v2.655.0（V41 §2 第一批）：声明分级。
      //   此前这一句是「以下内容是当前聊天的世界观事实与约束。后台推演必须遵守」——
      //   它把**全部条目**一次性升格成「事实」，于是条目里写着的传闻、未证实、将来才安排的约定
      //   也一起变成了已发生。世界书是**作者设定**，不是正文事实；这两者本仓早已分开记档
      //   （`branch-continuity` 的 explicit/canon > context/designed），只有这一处还混着。
      //   这里**不做类别猜测**：不给条目分 fact/claim/veil（条目本身没有这个字段，猜就是造），
      //   只把「设定 ≠ 事实」「与正文冲突以正文为准」「不给你全知权」三条写进 payload。
      // v2.655.0（V41 §2 第二批 · C8 two-frame-min）：这一段的帧名。
      //   段头那行**不动** —— 它是既有契约的字面量（作者设定 / 非正文事实 两个词都在里面），
      //   专锁按它认声明面；帧名单独占一行，名字从 `wbConstraints` 出，不在这里写第二份。
      const settingFrame = (WA.wbConstraints && typeof WA.wbConstraints.frameOf === 'function')
        ? (WA.wbConstraints.frameOf('setting') || '设定帧') : '设定帧';
      return `========== 已选世界书条目（作者设定 · 非正文事实） ==========
以下条目是**作者写下的世界背景与约束**，不是「已经发生的事」。用法三条：
· 与已发生正文冲突时，以正文为准；条目不得推翻正文。
· 条目里若写着传闻、据说、未证实、或将来才要兑现的安排，不得当作已发生的事实。
· 这些条目不附带全知权：只在与当前场景相关时使用，不要替人物说出他们无从得知的设定。
（帧：${settingFrame} —— 本段是设定，不是已发生的正文；正文在另一帧，不要把两帧读成一件事。）

${composed.text}`;
    } catch (error) {
      const prev = lastRead && lastRead.status;
      if (prev !== READ_STATUS.STALE && prev !== READ_STATUS.UNSUPPORTED) {
        noteRead(READ_STATUS.READ_FAILED, '读取已选世界书失败: ' + ((error && error.message) || '未知错误'));
      }
      WA.log('warn', '读取已选世界书失败: ' + (error && error.message));
      return '';
    }
  }

  // ── FateLoom 指纹冲突防护与单条目增量 Oplog ────────────────
  const fingerprints = new Map();
  const oplog = [];

  function hashContent(text) {
    const s = String(text || '');
    let h = 0;
    for (let i = 0; i < s.length; i++) {
      h = ((h << 5) - h) + s.charCodeAt(i);
      h |= 0;
    }
    return 'h_' + (h >>> 0).toString(16);
  }

  function rememberFingerprint(entryId, content) {
    fingerprints.set(String(entryId), hashContent(content));
  }

  function isHandEdited(entryId, currentContent) {
    const id = String(entryId);
    if (!fingerprints.has(id)) return false;
    const known = fingerprints.get(id);
    const curr = hashContent(currentContent);
    return known !== curr;
  }

  function safeUpdateEntry(entryId, newContent, options) {
    options = options || {};
    const id = String(entryId);
    const hit = cachedEntries.find(e => String(e.id) === id);
    if (!hit) return { ok: false, reason: 'entry-not-found', entryId: id };

    if (isHandEdited(id, hit.content) && !options.force) {
      return {
        ok: false,
        reason: 'hand-edited-conflict',
        entryId: id,
        hint: '条目内容已被外部手动修改，拒绝静默覆盖（需 force: true）'
      };
    }

    const old = hit.content;
    const nextText = String(newContent || '');
    hit.content = nextText;
    rememberFingerprint(id, nextText);

    oplog.push({
      op: 'update',
      entryId: id,
      oldContent: old,
      newContent: nextText,
      at: clockNow('worldbook')
    });
    if (oplog.length > 50) oplog.shift();

    return {
      ok: true,
      entryId: id,
      newHash: hashContent(nextText),
      oplogCount: oplog.length
    };
  }

  function rollbackLastOp() {
    if (!oplog.length) return { ok: false, reason: 'empty-oplog' };
    const last = oplog.pop();
    if (last.op === 'update') {
      const hit = cachedEntries.find(e => String(e.id) === last.entryId);
      if (hit) {
        hit.content = last.oldContent;
        rememberFingerprint(last.entryId, last.oldContent);
        return {
          ok: true,
          rolledBack: true,
          entryId: last.entryId,
          restoredContent: last.oldContent
        };
      }
      return { ok: false, reason: 'target-entry-missing-on-rollback', entryId: last.entryId };
    }
    return { ok: false, reason: 'unknown-op' };
  }

  function getOplog() {
    return oplog.slice();
  }

  WA.worldbook = {
    hasSelection, getSelectedIds, getOverrides, saveSelectedIds, saveSelection,
    loadCurrentEntries, buildPromptSection, triggerEnabled,
    isEntryActive, activationOf, matchKey,
    seedEntries, peekEntries, previewActivation, OVERRIDE_VALUES,
    // v2.655.0（V41 §2 第一批）：读取状态读数。消费者 = backstage._runInference
    //   （它此前只能靠「section 是不是空串」反推，四种空同形）。
    //   只读、无副作用；每次 buildPromptSection 结束都会刷新。
    readState, READ_STATUS,
    // v2.568.0：getAutoGreen/setAutoGreen 是用户面开关（ui/panel.js 的世界书段真渲染 + 真回写）；
    //   greenKeysOf / constGate 是**内部判据**（派生短键、判决常驻相关性），外部零消费者。
    //   此前一并挂上导出面，实测被门禁判 self-only 过度导出 —— 收回内部，不留在承诺面上。
    getAutoGreen: autoGreenOn, setAutoGreen: setAutoGreen,
    hashContent, rememberFingerprint, isHandEdited, safeUpdateEntry, rollbackLastOp, getOplog
  };
})();