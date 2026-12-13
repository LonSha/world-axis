/**
 * WorldAxis engines/offstage-life.js (v2.323.0) — 通用退场角色跨题材自主生计与烟火生活流转引擎
 *
 * ── 它治什么（核心哲学与工业级缺口）────────────────────────────────────────
 *   1. 角色不是舞台工具人：角色退出焦点镜头（offstage）后，时间不是冰冷停滞的；
 *   2. 拒绝单一世界观狭隘预设：系统普适支持古代修仙、现代都市、星际科幻、
 *      西幻魔法、末世废土以及怪诞荒诞等各种奇奇怪怪的世界观；
 *   3. 角色在幕后持续产生生理/心智磨损、零碎生计收支、经历市井意外与生活糗事（misadventures）；
 *   4. 重逢时不是空洞对话，而是带着真实的日常琐碎生活尘土气与谈资（reunion gossip & baggage traces）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const LS_KEY = 'worldaxis_offstage_life_settings_v1';
  // v2.658.0（收敛）：defaultGenre 从 'generic' 改为 'auto' ——
  //   认不出的卡不该被换成中式市井（'generic' 仍是可用值，但要显式指定）。
  const DEF = { enabled: true, maxCharacters: 48, defaultGenre: 'auto', maxLogs: 32 };
  const __REG = { key: LS_KEY, def: DEF, module: 'offstageLife' };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    const raw = WA.settingsBus.read(__REG);
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  function clean(v, max) { return WA.inputGuard.text(v, max || 80); }

  // 跨题材生活与生计预设池（适配古代/修仙/西幻/科幻/现代/废土/怪诞世界）
  const GENRE_PRESETS = {
    generic: {
      archetypes: {
        artisan: { doing: '钻研技艺与修复日常器物', place: '工坊隔间', item: '粗制工具盒', costWear: 8 },
        custodian: { doing: '例行巡视片区并核验出入凭据', place: '关卡哨口', item: '通行记录薄', costWear: 12 },
        trader: { doing: '清点微薄货物并核对零星账目', place: '街角货摊', item: '磨损的账册', costWear: 6 },
        traveler: { doing: '打点随身行囊并在歇脚处打盹', place: '简易歇脚处', item: '干粮水囊', costWear: 15 },
        dweller: { doing: '打理琐碎家务与修补破损居所', place: '简陋居所', item: '日常针线物', costWear: 5 }
      },
      misadventures: [
        '在摊位买补给时跟掌柜争执零头，最后被多塞了半块干粮',
        '路上被不知道哪来的顽皮幼崽踩脏了鞋面和下摆',
        '算错了生活开支，正在对着兜里所剩无几的零钱发愣叹气',
        '喝茶歇息时不小心呛了一口，咳得满脸通红引来路人侧目',
        '雨天抄近道走偏僻巷子，踩进水坑溅了半身泥点'
      ]
    },
    xianxia: {
      archetypes: {
        cultivator: { doing: '运转周天纳气，打坐调理经脉暗疾', place: '简陋洞府/静室', item: '下品灵石碎块', costWear: 10 },
        alchemist: { doing: '分拣烘烤低阶草药，清理焦糊的药渣', place: '炼丹杂役房', item: '青铜药杵', costWear: 14 },
        patrol: { doing: '御风或步行巡视山门禁制，驱赶低阶扰乱灵兽', place: '山门云道', item: '传讯玉符', costWear: 12 },
        stallkeeper: { doing: '在修真坊市倒卖冷门符箓与残破法器', place: '天街散修摊', item: '破旧符笔', costWear: 7 }
      },
      misadventures: [
        '贪便宜买了打折的定风符，一捏碎居然只吹出了一阵倒卷的黑烟',
        '在药市淘残破灵药，结果被市井野狗叼走了刚包装好的茯苓草',
        '闭关运功到一半，隔壁散修炸炉震塌了半面泥墙，灰头土脸出来理论',
        '传音符飞错洞府被路过的执事长老训斥了一炷香时间',
        '被护山灵禽当众抢走了刚买好的灵芝烧饼，气得直跺脚'
      ]
    },
    scifi: {
      archetypes: {
        hacker: { doing: '调试改装二手神经插槽并清理内存缓存', place: '霓虹暗巷地下室', item: '万用电烙铁与数据线', costWear: 9 },
        enforcer: { doing: '核对街区市民生物识别码并给浮空车充电', place: '巡检岗亭', item: '防暴眩晕棒', costWear: 14 },
        drifter: { doing: '在胶囊旅馆拆卸废弃无人机零件变现', place: '狭窄胶囊仓', item: '廉价营养液空罐', costWear: 11 },
        corp_drone: { doing: '填报无休止的冗余报表并忍受义体关节轻微放电', place: '全息格子间', item: '加密身份磁卡', costWear: 16 }
      },
      misadventures: [
        '自动贩卖机吞了信用点却卡住合成肉棒，狠狠踹了一脚触发防暴警报',
        '义体手掌驱动固件自动更新到一半死机，保持着怪异兰花指僵坐了半小时',
        '盗版流媒体目镜突然弹出全屏无码推销广告，当街撞在路灯杆上',
        '飞车尾气喷得一身合成机油味，被防尘消毒闸门强制喷洒了三次消毒粉',
        '无人送货机错把别人的重力哑铃扔到了自家天台上'
      ]
    },
    fantasy: {
      archetypes: {
        apprentice: { doing: '擦洗魔法坩埚并背诵拗口的召唤咒文', place: '高塔杂物间', item: '羊皮纸卷与羽毛笔', costWear: 10 },
        guard: { doing: '在酒馆门前站岗并劝阻烂醉的矮人铁匠', place: '冒险者公会街角', item: '生锈的阔头短剑', costWear: 15 },
        herbalist: { doing: '调制驱蚊草药剂并晾晒风干蝙蝠翼', place: '镇尾草药铺', item: '发霉的标本瓶', costWear: 8 },
        mercenary: { doing: '在火塘边磨砺短斧并缝补皮甲裂缝', place: '驿站马厩', item: '磨刀石与油脂', costWear: 13 }
      },
      misadventures: [
        '试念漂浮咒不小心把自己束发带漂飞了，挂在公会大吊灯上拿不下来',
        '在杂货铺被地精商人用发光的假荧光石骗了三枚银币，正到处找他算账',
        '替人照料温顺幼龙结果被烧焦了半边法袍下摆',
        '被野外史莱姆喷了一身黏糊糊的酸汁，在溪水边洗了大半个下午',
        '跟酒馆吟游诗人合唱时唱破了音，引来整桌矮人狂笑起哄'
      ]
    },
    modern: {
      archetypes: {
        worker: { doing: '挤完通勤并揉着发酸的肩膀核对工作台账', place: '转角便利店/出租屋', item: '保温杯与工牌', costWear: 12 },
        clerk: { doing: '整理归档琐碎票据并为下月房租发愁', place: '社区便民窗口', item: '打折优惠券', costWear: 8 },
        courier: { doing: '按门铃派件并趁着空档在树荫下大口喝水', place: '公寓门廊前', item: '电量剩余15%的手机', costWear: 16 },
        resident: { doing: '去菜市场比价并顺便帮邻居收了快递包裹', place: '居民弄堂', item: '环保帆布袋', costWear: 6 }
      },
      misadventures: [
        '扫码共享单车连扫了三辆都是坏刹车，急得差点迟到',
        '点外卖被骑手送错了单元门，爬上六楼才发现拿了别人的麻辣烫',
        '在便利店买打折牛奶结账时被熟人看见，尴尬地假装在看风景',
        '手机掉进沙发缝掏了十分钟，掏出一只失踪半年的旧袜子',
        '阳台上晒的床单被大风吹到了楼下花坛灌木丛上'
      ]
    }
  };

  const stat = { markedOffstage: 0, progressed: 0, reunions: 0, misadventures: 0, refused: 0, lastReason: '' };

  function ensureBucket(draft) {
    if (!draft.offstageLife || typeof draft.offstageLife !== 'object' || Array.isArray(draft.offstageLife)) {
      draft.offstageLife = { characters: {}, log: [] };
    }
    if (!draft.offstageLife.characters || typeof draft.offstageLife.characters !== 'object') {
      draft.offstageLife.characters = {};
    }
    if (!Array.isArray(draft.offstageLife.log)) {
      draft.offstageLife.log = [];
    }
    return draft.offstageLife;
  }

  function getOffstageCard(who) {
    const w = clean(who, 40);
    if (!w || !WA.store || !WA.store.get) return null;
    const st = WA.store.get() || {};
    const b = st.offstageLife;
    if (!b || !b.characters) return null;
    return b.characters[w] ? JSON.parse(JSON.stringify(b.characters[w])) : null;
  }
  /**
   * 只读名册（v2.414.0 OPV25 续）：全部退场档案的「谁·在哪·在做什么·离场多久」一览。
   *   getOffstageCard 是单卡点名，面板聚合面（世界脉搏）需要的是整本名册——
   *   此前只能逐个猜名字去点，等于没有读口。纯读：store.get 快照上的投影，
   *   零世界写、零事务。按离场轮次降序（最久未登场的排最前——最该被想起的排最前）。
   */
  /** v2.659.0（点）：把「谁·在哪·在做什么」说成一句话，并如实标注哪一句是猜的。
   *  这一层**纯只读**：不写世界、不进状态、不参与任何推演 —— 它是呈现，不是事实。
   *  三条边界：
   *   ① 没有落点就直说没有，不填「附近街区」这类兜底（兜底会被 AI 当成设定接着写）；
   *   ② 日常来自题材预设时，句尾标「（预设作息）」—— 读得出，但不是这张卡写的；
   *   ③ 旁证只从人物表读（同地点还有谁、他在做什么），读不到就不编。 */
  function pointLine(c) {
    const place = String((c && c.place) || '').trim();
    const doing = String((c && (c.candidateDoing || c.doing)) || '').trim();
    const tag = String((c && c.doingSource) || '') === 'preset' ? '（预设作息）' : '';
    // 卡里自己写的身份（identityFromCard）—— 这是这一层最有用的一句：
    //   它让「在哪里」变成「谁在哪里」，而且一个字都没编。
    const who = String((c && c.identity) || '').trim();
    if (place && doing) return '在「' + place + '」·' + (who && doing.indexOf(who) < 0 ? who + '，' : '') + doing + tag;
    if (place) return who ? '在「' + place + '」·' + who + '（这一步没有事务记录）' : '在「' + place + '」·这一步没有事务记录';
    if (doing) return '事务：' + doing + tag + '（落点未记录）';
    if (who) return '卡里写的身份：' + who + '（还没有记下落点）';
    return '还没有记下他在哪、在做什么';
  }
  /** 旁证：同一地点此刻还有谁、在做什么。只读人物表，读不到返回空串。 */
  function witnessOf(c, people) {
    const place = String((c && c.place) || '').trim();
    if (!place || !people || typeof people !== 'object') return '';
    const out = [];
    Object.keys(people).forEach(function (k) {
      const p = people[k] || {};
      const nm = String(p.name || k).replace(/^p_/, '').trim();
      if (!nm || nm === (c && c.name)) return;
      const loc = String(p.location || '').trim();
      if (!loc || loc.indexOf(place) < 0) return;
      const act = String(p.action || '').trim();
      out.push(nm + (act ? '：' + act : '也在那儿'));
    });
    return out.slice(0, 2).join('；');
  }

  /** v2.660.0（可见性边界）：卡作者**关掉**的条目，注入时 AI 根本看不到。
   *  把这类条目里的内容当身份/牵挂展示，等于让名册说出一句**正文永远不会承认**的设定——
   *  比凭空编更坏：编的东西一眼看得出没根据，禁用条目里的内容看起来「有出处」。
   *  映射层给的字段是 disabled（boolean），原始条目是 disable / enabled，三种形态都认。 */
  function visibleEntries(list) {
    return (Array.isArray(list) ? list : []).filter(function (e) {
      return e && e.disabled !== true && e.disable !== true && e.enabled !== false;
    });
  }
  /** 模板残留：卡的 schema 段与提示词条目里到处是「40字以内」「选填」「string;」这类占位符。
   *  实测本仓在用那张卡（启用 4230 条）里，带 `目标:` 的只有 1 条、`执念:` 2 条，
   *  而它们的值全是 `[无 / 角色名]`、`40字以内` 这种**写给作者看的格式说明**。
   *  字段名命中、值却是占位符时读出来，就是「把模板当设定」——最像真的那种编。 */
  const SCHEMA_TAINT = /(\d+\s*字以内|字以内|选填|必填|string\s*;|\[无|示例\s*[:：]|格式\s*[:：]|删掉|自己填|占位)/;
  /** 统一的卡字段读口：只读**启用**条目、只认**具体值**、认不出返回 null。
   *  取标题含此人名的前 3 条（同名的不同世界线不混读），按 fields 的先后顺序找。 */
  function readField(list, name, fields) {
    if (!name) return null;
    const own = visibleEntries(list).filter(function (e) { return String(e.title || '').indexOf(name) >= 0; }).slice(0, 3);
    for (let i = 0; i < own.length; i++) {
      const body = String(own[i].content || '');
      for (let j = 0; j < fields.length; j++) {
        const f = String(fields[j]);
        const m = new RegExp('(^|\\n)\\s*' + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[:：]\\s*([^\\n]{1,80})').exec(body);
        if (!m) continue;
        const v = String(m[2]).replace(/[，,]\s*$/, '').trim();
        if (v.length < 2 || SCHEMA_TAINT.test(v)) continue;
        return { field: f, value: v.slice(0, 40) };
      }
    }
    return null;
  }
  /** v2.659.0（点·身份从卡里读）：这个人在卡里**自己写着**的身份。
   *  为什么需要它：名册只有「在哪」，玩家仍不知道这人是谁。而把身份做成枚举原型
   *   （resident / dweller …）就是编 —— 卡里明明写着一句人话。
   *  读不到的返回 ''（不猜）。{{user}} 这类宏原样保留：那是宿主变量，不是我们该替换的东西。 */
  function identityFromCard(list, name) {
    const r = readField(list, name, ['身份']);
    return r ? r.value : '';
  }
  /** v2.660.0（下一层·牵挂）：这个人此刻**自己在惦记什么**，仍然只从卡里读。
   *  为什么字段顺序是这样：实测那张卡里 `目标/执念/心事` 几乎全空（且多半是模板），
   *  真正被写满的是关系面（`关系` 297 条 / `对{{user}}` 41 条 / `态度` 16 条）。
   *  所以先找「他挂心的事」，再找「他对当事人的态度」——两者都是**卡里明写的**，
   *  读不到就返回 null，不拿状态推。 */
  const MOOD_FIELDS = ['牵挂', '心事', '执念', '打算', '眼下', '任务', '目标', '目的', '烦恼', '态度', '对{{user}}'];
  function moodFromCard(list, name) { return readField(list, name, MOOD_FIELDS); }
  /** v2.662.0（world · 第四种出处）：世界上正在发生、并且**点名到他**的那一条。
   *  原计划是「粮价 × 身份」，实测否掉了：`WA.economy` 的 goods 是**逐地点逐资源登记**的
   *  （`findGoods(place, resource)` 要精确匹配 place），而卡里的地点（「栖澜万达广场」）
   *  不在登记表里 ⇒ 地点级物价永远读不到，硬做就是永远空。
   *  改用推演自己记的名单：`WA.opportunity` 的 `actors`（人名数组，引擎那边写着
   *  「来源没记涉及谁就报 actors: []」——口径与本仓一致）。
   *  为什么这个来源更硬：**名字出现在数据里是可验证的**，不需要「什么身份该受什么影响」
   *  那张映射表——而那张表本身就是编的。读不到就返回 null。 */
  function worldHookOf(name) {
    const nm = String(name || '').trim();
    if (!nm || !WA.opportunity || typeof WA.opportunity.list !== 'function') return null;
    let rows = [];
    try { rows = WA.opportunity.list() || []; } catch (e) { return null; }
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const actors = Array.isArray(r.actors) ? r.actors : [];
      if (actors.indexOf(nm) < 0 && r.actor !== nm) continue;
      const label = String(r.sourceLabel || r.source || '').trim();
      const from = String(r.from || '').trim();
      if (!label && !from) continue;      // 既没来源也没出处，说了等于没说
      return { sourceLabel: label, from: from, severity: r.severity || '' };
    }
    return null;
  }
  /** v2.660.0（下一层·呈现）：把「他在想什么/他还有什么」拼成一句话。
   *  ⚠ 这一层是**呈现**，不是事实层：不写世界、不进推演、不参与任何判定。
   *  两段来源都必须能当场对上账：
   *    ① 卡里明写的牵挂 —— 标 `（卡里写着）`，并带出字段名（读者能自己回卡里核）；
   *    ② 状态读数 —— 磨损 / 零钱 / 随身物，全是可复算的数字，标 `（读数）`。
   *  都没有就返回空串。**不写「他大概在想……」**：那是猜，且猜错的那一句会被 AI 当成动机接着写。 */
  function moodLine(c) {
    if (!c) return '';
    const parts = [];
    const mood = c.moodFromCard;
    // 措辞：值在前、出处与字段名在后（如「表面热情关心……（卡里写着·态度）」）。
    //   不在句首堆「牵挂·态度：」——两个冒号会把一句话读成一条 JSON。
    if (mood && mood.value) parts.push(mood.value + '（卡里写着·' + mood.field + '）');
    // v2.662.0（world）：世界线上**点名到他**的那一条。这是四类出处里唯一「不是抄卡、也不是编」
    //   的来源——它是推演自己算出来的，而且名字真的在数据里（不是从身份推的）。
    const hook = c.worldHook;
    if (hook && (hook.from || hook.sourceLabel)) {
      parts.push('世界线·' + (hook.sourceLabel || '推演') + '：' + (hook.from || '（没写出处）'));
    }
    const readings = [];
    // v2.661.0（自我纠正）：这一段原先标的是「读数」，暗示「从某处读来的事实」。查清源头之后不能这么写：
    //   磨损 = `roundsAway % 5 === 0 ? -16 : +5` 的纯周期推进，零钱 = 每 3 轮 −2 的定额花销。
    //   **它们不看事件、不看身份、不看世界状态**，只数轮次 —— 这是定时器，不是读数。
    //   口径上的分水岭：引擎自己的量可以有基准（精力就是引擎的量，基准 10 是「基准」不是「事实」）；
    //   而**世界的事实没记录就是没记录**（零钱属于后者，未记录时不再补默认值，见 markOffstage）。
    //   形容词（疲乏 / 有些倦色）一并去掉：那句是从数字推出来的语气，不是任何人的真实状态。
    const w = Number(c.weariness);
    if (Number.isFinite(w) && w >= 25) readings.push('磨损 ' + w + '（引擎节律·非事件）');
    if (c.spareCoins !== null && c.spareCoins !== undefined && Number.isFinite(Number(c.spareCoins))) {
      readings.push('零钱 ' + Number(c.spareCoins) + '（已记）');
    }
    if (c.carriedItem) readings.push('带着 ' + c.carriedItem + '（已记）');
    if (readings.length) parts.push(readings.join(' · '));
    return parts.join('；');
  }

  function roster() {
    if (!WA.store || !WA.store.get) return [];
    const st = WA.store.get() || {};
    const b = st.offstageLife;
    if (!b || !b.characters) return [];
    const people = st.people || null;
    // 只读一次世界书快照（按名字查身份），不逐行重复抓。
    let wbList = [];
    try { wbList = (WA.worldbook && typeof WA.worldbook.peekEntries === 'function') ? (WA.worldbook.peekEntries() || []) : []; } catch (e) { wbList = []; }
    const idCache = {};
    return Object.keys(b.characters).map(function (k) {
      const c = b.characters[k] || {};
      const nm = c.name || k;
      if (idCache[nm] === undefined) idCache[nm] = identityFromCard(wbList, nm);
      // v2.661.0：`Number(null)` 是 0，直接拿它判有限会把「未记录」算成「零钱 0」——
      //   0 是一个事实（他没钱了），null 是「不知道」。这两个在读侧必须分得开。
      const sc = (c.spareCoins === null || c.spareCoins === undefined || c.spareCoins === '')
        ? null : (Number.isFinite(Number(c.spareCoins)) ? Number(c.spareCoins) : null);
      const row = { name: nm, place: c.place || '',
        // v2.658.0（收敛·读口）：推进写的是 candidateDoing，这里原先只读 doing ⇒ 名册永远显示「待办=(空)」。
        //   现在把两边都摊出来：doing 是最后已知，candidateDoing 是这一轮在过什么日子。
        doing: c.doing || c.candidateDoing || '',
        candidateDoing: c.candidateDoing || '',
        roundsAway: c.roundsAway || 0, genre: c.genre || '', role: c.role || '',
        factStatus: c.factStatus || '',
        // v2.659.0（点）：出处 + 一句话 + 旁证（都是只读投影）
        doingSource: c.doingSource || '', placeSource: c.placeSource || '',
        identity: idCache[nm],
        // v2.660.0（下一层）：读数面 —— 磨损 / 零钱 / 随身物，都是可复算的数字，
        //   给「他心里/身上还有什么」那一句用。不是猜，是读。
        weariness: Number(c.weariness) || 0,
        spareCoins: sc,
        carriedItem: c.carriedItem || '' };
      row.line = pointLine(row);
      row.witness = witnessOf(row, people);
      // v2.660.0：牵挂只从**启用**条目里读（readField 内部过滤）；读不到为 null，不编。
      row.mood = moodFromCard(wbList, nm);
      row.moodFromCard = row.mood;
      // v2.662.0（world）：只读一次推演的在途机会清单，按 actors 里**真的写着他**的筛。
      row.worldHook = worldHookOf(nm);
      row.moodLine = moodLine(row);
      return row;
    }).sort(function (x, y) { return (y.roundsAway || 0) - (x.roundsAway || 0); });
  }

  /**
   * 角色退场登记
   */
  function markOffstage(who, opts) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const name = clean(who, 40);
    if (!name) { stat.refused++; stat.lastReason = 'missing-who'; return { ok: false, reason: 'missing-who' }; }

    const o = opts || {};
    const genre = String(o.genre || cfg.defaultGenre || 'auto').toLowerCase();
    const role = clean(o.role || '', 30);
    const place = clean(o.place || '', 60);
    const at = Number.isFinite(o.at) ? o.at : clockNow('offstageLife');

    let out = null;
    WA.store.transact(function (draft) {
      const b = ensureBucket(draft);
      const cfgNow = cfg || {};
      const cap = cfgNow.maxCharacters || 48;
      // v2.381.0 修复（evict-meta-v2610 的 A 面「悬空: offstageLife.characters」）：
      //   本容器在两张台账里都登记为**对象型有界容器**——
      //     · core/evict.js   SITES['offstageLife.characters'] = { kind:'object', cap:48 }
      //     · core/store.js   __BOUNDED_CAPS['offstageLife.characters'] = { kind:'object',
      //                        site:'offstage-life.js WA.evict.object(characters, "offstageLife.characters")' }
      //   但本文件此前是**手写**「找 lastTickAt 最小的一条再 delete」：行为等价，
      //   淘汰却从不经 core/evict.js 记账 ⇒ `evict.stat()` / 诊断面看不到这条站的任何
      //   一次挤出，台账里的声明成了没有消费者的死声明（本仓点名的孤儿形态）。
      //   改走 WA.evict.object：照样按 lastTickAt 最旧优先，但删除与记账同源，
      //   声明⇄执行不再漂移。顺序键由调用方给出（object() 的契约是「前 excess 个被删」）。
      //   注意：这里**不预先**判「满没满」—— `object()` 自己比 before/cap，未满即 evictNoops++。
      //   也**不**给新来者留位：重名时本次是覆盖而非新增，object() 只在超出 cap 时才删，
      //   覆盖分支 before 不变，自然不会误删任何一条。
      if (!b.characters[name] && WA.evict) {
        const keys = Object.keys(b.characters).sort(function (x, y) {
          const tx = (b.characters[x] && b.characters[x].lastTickAt) || 0;
          const ty = (b.characters[y] && b.characters[y].lastTickAt) || 0;
          return tx - ty;   // 升序：最久未活跃的排在前面，由 object() 从头部删
        });
        WA.evict.object(b.characters, 'offstageLife.characters', keys);
      }

      const presetPool = GENRE_PRESETS[genre] || null;
      // v2.658.0（收敛）：题材判不出（'auto' / 未知名）时**不套 generic**。
      //   旧写法 `GENRE_PRESETS[genre] || GENRE_PRESETS.generic` 等于把所有认不出的卡
      //   都换成一个中式市井世界（关卡哨口 / 街角货摊），现代卡因此被改写。
      const arch = (presetPool && presetPool.archetypes && presetPool.archetypes[role])
        || null;

      const card = {
        name: name,
        genre: genre,
        role: role,
        place: place || (arch ? arch.place : ''),
        // 同上：落点的出处。'card' = 调用方/卡给的；'preset' = 从题材原型抄来的。
        placeSource: place ? 'card' : (arch ? 'preset' : ''),
        doing: clean(o.doing || '', 100),
        factStatus: 'last-known',
        candidateDoing: arch ? clean(arch.doing, 100) : '',
        // v2.659.0（点）：把「这句话是哪来的」写进账。三值：
        //   'card'   = 卡/正文/人物表给的（可以当事实用）
        //   'preset' = 题材预设里写给这个身份的（能读，但**不是这张卡的事实**）
        //   ''       = 没有
        // 为什么要记：面板要能对人说「这一句是猜的」，而不是把预设文案和卡的事实混成一段。
        doingSource: arch ? 'preset' : '',
        carriedItem: clean(o.item || '', 40),
        weariness: Math.min(100, Math.max(0, Number(o.weariness) || 10)),
        // v2.661.0：零钱是**世界的事实**（这个人兜里到底有多少），没记录就是没记录。
        //   旧写法默认 12（stage-presence.js 建档处默认 15）——面板于是会说「零钱 12」，
        //   而玩家从未说过这句话。与 R344 同一条纪律：能读就读，读不到留空；
        //   也不填 0 —— 0 会被当成「他已经没钱了」这个事实。
        spareCoins: Number.isFinite(o.spareCoins) ? o.spareCoins : null,
        spareCoinsSource: Number.isFinite(o.spareCoins) ? 'card' : '',
        roundsAway: 0,
        misadventures: [],
        reunionGossip: '',
        offstageSince: at,
        lastTickAt: at
      };

      b.characters[name] = card;
      stat.markedOffstage++;
      stat.lastReason = 'marked';
      out = { ok: true, card: card };
    }, 'offstageLife:markOffstage');

    return out || { ok: false, reason: 'transact-failed' };
  }

  /**
   * 幕后时间流转：为所有或指定退场角色推进日常生计、磨损与可能的生活糗事
   */
  function progressOffstage(opts) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = opts || {};
    const specificWho = o.who ? clean(o.who, 40) : null;
    const rounds = Math.max(1, Math.min(10, Math.floor(Number(o.rounds) || 1)));
    const at = Number.isFinite(o.at) ? o.at : clockNow('offstageLife');

    let out = null;
    WA.store.transact(function (draft) {
      const b = ensureBucket(draft);
      const targets = specificWho ? [specificWho] : Object.keys(b.characters);
      if (!targets.length) { out = { ok: true, progressedCount: 0, reason: 'no-characters' }; return; }

      let count = 0;
      targets.forEach(function (name) {
        const card = b.characters[name];
        if (!card) return;
        card.roundsAway = (card.roundsAway || 0) + rounds;
        card.lastTickAt = at;

        const genre = card.genre || 'auto';
        // v2.658.0（收敛）：判不出题材就不编（旧写法一律回退 generic）。
        const pool = GENRE_PRESETS[genre] || null;
        const rolePool = pool ? (pool.archetypes || {}) : {};
        const arch = rolePool[card.role] || null;

        // Chat rounds are bookkeeping, not elapsed story time or observed events.
        // Explicit narrative reports alone can update factual state.
        const evidence = clean(o.evidence, 160);
        const confirmed = o.confirmed === true && !!evidence && !!specificWho;
        if (confirmed) {
          if (Number.isFinite(o.weariness)) card.weariness = Math.max(0, Math.min(100, o.weariness));
          if (Number.isFinite(o.spareCoins)) card.spareCoins = Math.max(0, o.spareCoins);
          if (o.place) card.place = clean(o.place, 60);
          if (o.doing) card.doing = clean(o.doing, 100);
          if (o.item) card.carriedItem = clean(o.item, 40);
          const event = clean(o.customMisadventure, 120);
          if (event && card.misadventures.indexOf(event) < 0) {
            card.misadventures = card.misadventures.concat([event]).slice(-5);
            card.reunionGossip = event;
            b.log.push({who:name, event:event, evidence:evidence, at:at});
            // v2.382.0 修复（与 v2.381.0 的 offstageLife.characters 同族，A 面「悬空站点」）：
            //   此处原先写 `b.log = b.log.slice(-(cfg.maxLogs || 32));` —— 截断确实发生了，
            //   但它绕过了 core/evict.js 的单一出口 ⇒ 站点表里 `offstageLife.log` 声明了
            //   `evict.array(log, "offstageLife.log")` 却零调用（回归报「声明悬空站点」），
            //   且 `evict.stat()` / 诊断面看不到这条站的任何丢弃读数。
            //   改走 WA.evict.array：容量与记账同源，诊断面从此能看见这条站的丢弃。
            //   关于第三参：本站在 `core/evict.js` 的 SITES 里是**静态 cap: 32**，不是
            //   `'per-call'`，故 array() 走 `cap = capOf(site)` 分支、**不看**第三参。
            //   这与本站点的事实一致——`DEF.maxLogs` 没有进 `__REG.bounds`，用户改不动它
            //   （对照 engines/beat-mask.js 的 `bounds: { maxRows: [8, 200] }` 才是可调旋钮）。
            //   所以这里仍把 `cfg.maxLogs` 传进去：一旦将来给它补上 bounds、站点改 per-call，
            //   这条调用**无需再改**就会按用户旋钮生效（传参无害、不传将来会变成 hardcode）。
            //   注意：这里**不预先**判「满没满」——array() 自己比 before/cap，未满即 evictNoops++。
            if (WA.evict && typeof WA.evict.array === 'function') {
              WA.evict.array(b.log, 'offstageLife.log', cfg.maxLogs);
            } else {
              b.log = b.log.slice(-(cfg.maxLogs || 32));
            }
            stat.misadventures++;
          }
          card.factStatus = 'reported';
          card.evidence = evidence;
        }
        // 判不出题材（arch 为 null）⇒ 候选日常只取角色自己已有的，没有就留空。
        card.candidateDoing = arch ? clean(arch.doing, 100) : (card.doing || '');
        card.doingSource = arch ? 'preset' : (card.doing ? 'card' : '');
        count++;
      });

      stat.progressed += count;
      stat.lastReason = 'progressed';
      out = { ok: true, progressedCount: count };
    }, 'offstageLife:progressOffstage');

    return out || { ok: false, reason: 'transact-failed' };
  }

  /**
   * 久别重逢切片回流：当角色重回视野或在街头偶遇时，带出鲜活生活谈资与痕迹
   */
  function reunionSnap(who, opts) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const name = clean(who, 40);
    if (!name) { stat.refused++; stat.lastReason = 'missing-who'; return { ok: false, reason: 'missing-who' }; }

    const o = opts || {};
    const card = getOffstageCard(name);
    if (!card) {
      stat.refused++; stat.lastReason = 'not-offstage';
      return { ok: false, reason: 'not-offstage', note: '该角色从未离场或未建档，不可生成重逢切片' };
    }

    const snap = {
      who: name,
      genre: card.genre,
      roundsAway: card.roundsAway,
      currentPlace: '',
      lastKnownPlace: card.place,
      currentDoing: '',
      lastKnownDoing: card.doing,
      carriedItem: card.carriedItem,
      wearinessLevel: card.weariness >= 50 ? '深感困顿疲乏' : (card.weariness >= 25 ? '微有尘尘倦色' : '尚算精神从容'),
      spareCoins: card.spareCoins,
      lastMisadventure: card.factStatus === 'reported' ? card.reunionGossip : '',
      status: 'last-known',
      candidateDoing: card.candidateDoing || '',
      reunionTone: '离场轮数不代表剧情时长；重逢情绪须结合人物关系与已确认经历'
    };

    if (o.consume === true) {
      WA.store.transact(function (draft) {
        const b = ensureBucket(draft);
        if (b.characters[name]) {
          b.characters[name].roundsAway = 0;
          b.characters[name].reunionGossip = '';
        }
      }, 'offstageLife:consumeReunion');
    }

    stat.reunions++;
    stat.lastReason = 'reunion';
    return { ok: true, snap: snap };
  }

  // v2.624.0：老注入 fallback 已由 livingWorld/stagePresence 取代。当前零产品消费点，
  //   按“无消费不导出”口径撤出提示词生产面，避免形成 self-only 死导出。

  function transactional(fn) {
    return function () {
      if (!WA.store || typeof WA.store.transact !== 'function') return {ok:false, reason:'store-unavailable'};
      const args = arguments;
      let result;
      const before = Object.assign({}, stat);
      const tx = WA.store.transact(function () {
        result = fn.apply(null, args);
        return result && result.ok !== false ? result : false;
      });
      if (!tx || !tx.ok) {
        Object.assign(stat, before);
        return result && result.ok === false ? result : {ok:false, reason:'transaction-rejected'};
      }
      return Object.assign({}, JSON.parse(JSON.stringify(result)), {persisted:tx.persisted, deferred:tx.deferred === true});
    };
  }
  WA.offstageLife = {
    GENRE_PRESETS: GENRE_PRESETS,
    markOffstage: transactional(markOffstage),
    progressOffstage: transactional(progressOffstage),
    reunionSnap: transactional(reunionSnap),
    getOffstageCard: getOffstageCard,
    roster: roster,
  };

  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/offstage-life.js', { kind: 'engine', ver: '2.323.0' });
  }
})();