/**
 * WorldAxis engines/regional.js (v0.4)
 * 区域突发事件 + 远方/近端随机动态（本地骰子 + 类型权重 + 持续轮次）
 * 移植自 DlSNlGHT World world-engine-evolution.js (REGIONAL_INCIDENT/rollDistant/rollNear)
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  // v2.15.0: 时间源单一出口。决策时间（进存档/参与判定）走 clockNow；测量时间（耗时/内存台账）走 clockWall。
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };
  const LS_KEY = 'worldaxis_regional_settings_v1';

  // 区域突发事件类型权重（移植）
  const INCIDENT_TYPES = [
    { type: 'bandit', label: '匪患/劫掠', weight: 15, guide: '道路/商路被劫，治安恶化' },
    { type: 'plague', label: '疫病/灾害', weight: 10, guide: '区域疫病或自然灾害' },
    { type: 'market', label: '市集异动', weight: 15, guide: '物价/货源/商路异常' },
    { type: 'faction_clash', label: '势力摩擦', weight: 15, guide: '两股势力在区域冲突' },
    { type: 'official', label: '官府动作', weight: 12, guide: '官府征调/清查/封锁' },
    { type: 'sect', label: '教派/异闻', weight: 10, guide: '教派活动或异常传闻' },
    { type: 'infrastructure', label: '路桥中断', weight: 12, guide: '桥梁/道路/码头损毁' },
    { type: 'ominous', label: '凶兆/异象', weight: 11, guide: '不详征兆引发恐慌' },
    // v2.645.0（R334）：新增 daily。理由是真缺口——语料的「侠义与人间烟火」（雨夜客栈 / 溪边分食 / 切磋试探）
    //   在原 8 类里**没有任何落点**：被迫归到 market（市集异动）会把「溪边烤食」写成物价异常。
    //   权重取 6（最低一档）：它是「不升温为冲突」的微澜，不该抢正事的槽位。
    { type: 'daily', label: '市井日常', weight: 6, guide: '人间烟火微澜（不升温为冲突，只留人情底色）' }
  ];

  // v2.645.0（R334 · 缝合 GM 调度引擎第 3 项）：**具体事件语料**（试点 20 条 / 古风武侠）
  //   来源：GM引擎事件包 v3 · 古风武侠（4 分类 6+5+5+4 = 20 条）。
  //   缝的是「具体事件」这一层：原引擎只有「类型 + guide」，具体发生什么全靠模型现编；
  //   语料条目给出「这一次发生什么」的梗概 + 尺度档 + 余韵，类型仍由加权抽签决定。
  //   ⚠ 条目里保留 [char] / {{user}} 占位（与注入面同记号），**不在本模块替换**——替换是渲染层的事。
  //   ⚠ type 必须 ∈ INCIDENT_TYPES 的 id（本文件 incidentPack() 与 tests/regional-pack-v2645.js 双向锁住）。
  const INCIDENT_PACKS = [
    { id: 'jy_dark_01', type: 'faction_clash', theme: '江湖暗流·名利与伪善', scale: 'mid', cd: 80,
      t: '素以德高望重著称的名门正派长辈设宴邀约，席间句句仁义礼智，话里话外却在试探[char]或{{user}}手中所握的秘辛、信物或武学底牌。酒过三巡，门外已有“奉命护卫”的弟子隐隐合围——这究竟是一场真正的结交，还是披着君子外衣的鸿门宴？',
      after: '风波暂歇但怀疑已种下，各方势力重新站队' },
    { id: 'jy_dark_02', type: 'market', theme: '江湖暗流·名利与伪善', scale: 'mid', cd: 90,
      t: '江湖上突然传出一份真假难辨的“罪证”或“秘籍残页”，直指[char]所在的派系或亲近之人。原本称兄道弟的同道一夜之间变了脸色，有人趁乱落井下石，也有昔日被视为“魔教/邪派”的人物暗中递来一条救命消息。正与邪的标签在利益面前彻底倒转，两人必须在谣言坐实前决定信谁、防谁。',
      after: '风波暂歇但怀疑已种下，各方势力重新站队' },
    { id: 'jy_dark_03', type: 'official', theme: '江湖暗流·名利与伪善', scale: 'mid', cd: 80,
      t: '武林公审或门派议事场上，一个本该受人敬仰的掌门/盟主当众宣布要“大义灭亲”或“清理门户”，台下群情激愤。唯有身处局中的[char]或{{user}}看清了对方袖中藏着的私心——真正碍事的从来不是罪名，而是那个即将被推出去顶罪的人知道得太多。',
      after: '风波暂歇但怀疑已种下，各方势力重新站队' },
    { id: 'jy_dark_04', type: 'official', theme: '江湖暗流·名利与伪善', scale: 'mid', cd: 70,
      t: '一桩被正道联手压了十余年的旧案突然翻出新证：当年那场被传颂为“除魔卫道”的惨胜，实则是几大名门瓜分财宝或武学后的灭口。如今知情者只剩寥寥数人，而[char]敬重多年的师长或家族长辈，赫然就在当年的名单之中。',
      after: '风波暂歇但怀疑已种下，各方势力重新站队' },
    { id: 'jy_dark_05', type: 'market', theme: '江湖暗流·名利与伪善', scale: 'mid', cd: 60,
      t: '市井茶楼里说书人正把[char]或{{user}}近来的事迹编成添油加醋的艳情/凶案段子，引得满堂喝彩。听众里混着几桌腰佩兵刃的江湖客，眼神不善地打量着二人的方向——声名既是最好的护身符，也是最现成的催命符，有人显然在刻意造势把两人架上火烤。',
      after: '风波暂歇但怀疑已种下，各方势力重新站队' },
    { id: 'jy_dark_06', type: 'bandit', theme: '江湖暗流·名利与伪善', scale: 'mid', cd: 90,
      t: '一笔价值连城的宝藏或绝世武学线索现世，引得几方势力在一处偏僻古刹/荒宅狭路相逢。每个人嘴上都说着“为苍生保管”，实则步步算计、暗下毒手。人性贪欲在密闭空间里急速发酵，连原本结盟的同伴也开始互相提防，[char]与{{user}}被夹在中间，稍有不慎便成众矢之的。',
      after: '风波暂歇但怀疑已种下，各方势力重新站队' },
    { id: 'jy_fate_01', type: 'ominous', theme: '身世与宿命·立场撕裂', scale: 'high', cd: 100,
      t: '一名垂暮的旧仆或重伤逃亡的知情人临终前道出一段惊天身世：[char]（或{{user}}）引以为傲的出身与师承背后，竟牵扯着异族血脉、灭门旧仇或掉包真相。这个秘密一旦公开，眼前所有安稳的身份、立场与盟友都会瞬间崩塌，而对方已把唯一的信物塞进了当事人手里。',
      after: '真相或抉择的代价开始显现，关系进入不可逆的新阶段' },
    { id: 'jy_fate_02', type: 'faction_clash', theme: '身世与宿命·立场撕裂', scale: 'high', cd: 90,
      t: '家国大义、门派存亡与眼前人的安危撞成了死局：若要保全一方，就必须亲手把另一方推入险境，甚至背上“叛徒/汉奸/欺师灭祖”的骂名。留给[char]和{{user}}做决断的时间只有一炷香，任何拖延都会让两头皆失。',
      after: '真相或抉择的代价开始显现，关系进入不可逆的新阶段' },
    { id: 'jy_fate_03', type: 'ominous', theme: '身世与宿命·立场撕裂', scale: 'high', cd: 80,
      t: '曾有救命之恩的人与有着血海深仇的仇家，竟通过一条意想不到的线索指向了同一个人——或者彼此正是至亲。恩义与仇怨在同一个人身上死死绞在一起，报仇便是不义，放过便是不孝/负心，[char]握着兵刃的手第一次停在了半空。',
      after: '真相或抉择的代价开始显现，关系进入不可逆的新阶段' },
    { id: 'jy_fate_04', type: 'bandit', theme: '身世与宿命·立场撕裂', scale: 'high', cd: 70,
      t: '昔日曾并肩饮酒、许下过江湖诺言的旧友再度重逢，如今却已各为其主、身处对立阵营。对方奉命来截杀或劝降，态度依旧熟稔甚至带着几分旧情，可话里刀锋暗藏——两人心里都清楚，这一碗重逢酒喝完，下次见面便是生死相搏。',
      after: '真相或抉择的代价开始显现，关系进入不可逆的新阶段' },
    { id: 'jy_fate_05', type: 'faction_clash', theme: '身世与宿命·立场撕裂', scale: 'high', cd: 80,
      t: '一场早已定下的世家联姻或门派婚约突然被长辈提上日程，对方条件显赫、门当户对，且能立刻解掉眼前的家族/门派危机。所有人都觉得这是天作之合，唯独当事人心如明镜——签下这纸婚书，便等于亲手斩断与眼前人的全部可能。',
      after: '真相或抉择的代价开始显现，关系进入不可逆的新阶段' },
    { id: 'jy_adv_01', type: 'infrastructure', theme: '江湖奇遇与试炼', scale: 'mid', cd: 80,
      t: '遭逢追杀或暗算后，两人被迫退入绝谷、荒废密室或寒潭洞穴。原以为是十死无生的绝境，却在石壁刻痕、前人遗骸或残破经卷里撞见了一段尘封已久的武学秘辛或往事真相。只是出路被封、内伤未愈，要借这份机缘破局，两人必须先熬过眼下最脆弱的几日。',
      after: '脱险后留下新线索、新本事或一笔待还的人情债' },
    { id: 'jy_adv_02', type: 'sect', theme: '江湖奇遇与试炼', scale: 'mid', cd: 60,
      t: '一名衣衫褴褛、言行疯癫的怪客缠上了两人，一会儿像老顽童般胡闹设赌，一会儿又在漫不经心间露出一手震慑全场的高深功夫。对方提出一个荒诞离奇的交换条件或考题——若能接住，便肯出手相助或传授一招半式；若按常理较真，反倒会吃尽苦头。',
      after: '脱险后留下新线索、新本事或一笔待还的人情债' },
    { id: 'jy_adv_03', type: 'plague', theme: '江湖奇遇与试炼', scale: 'mid', cd: 70,
      t: '身中奇毒或内力反噬之际，唯一的解药却掌握在一位性情古怪、规矩苛刻的异人手里。对方的诊金不是金银，而是要求[char]或{{user}}替ta办一件极难堪、极危险，或是违背平日原则的事——救命与守节，必须当场秤出轻重。',
      after: '脱险后留下新线索、新本事或一笔待还的人情债' },
    { id: 'jy_adv_04', type: 'bandit', theme: '江湖奇遇与试炼', scale: 'mid', cd: 70,
      t: '一桩看似稳赚不赔的护镖、送信或寻人委托，行至半途却发现雇主隐瞒了最致命的真相：箱中装的根本不是死物，或者收件人正是江湖人人避之不及的煞星。此刻退回便是毁诺砸招牌，硬着头皮走下去则步步杀机。',
      after: '脱险后留下新线索、新本事或一笔待还的人情债' },
    { id: 'jy_adv_05', type: 'infrastructure', theme: '江湖奇遇与试炼', scale: 'mid', cd: 60,
      t: '两人在破败古庙或荒山石阵里误触前朝机关，空间骤然隔断或暗箭齐发。机关本身并不致命，真正棘手的是它专考双方的默契与信任——一步走错，代价就会直接落到另一人身上。',
      after: '脱险后留下新线索、新本事或一笔待还的人情债' },
    { id: 'jy_life_01', type: 'ominous', theme: '侠义与人间烟火', scale: 'low', cd: 50,
      t: '大雨封山，两人借宿在偏僻的官道客栈。大堂里挤满了避雨的走商、落魄书生与戴着斗笠的神秘客，炭火噼啪作响，酒气与湿衣味混在一起。看似平常的一夜，楼上却隐约传来细碎的兵器摩擦声，一场不请自来的风波正在雨声里酝酿。',
      after: '留下一句耐人寻味的余话或一次心照不宣的回望' },
    { id: 'jy_life_02', type: 'bandit', theme: '侠义与人间烟火', scale: 'low', cd: 50,
      t: '本打算隐姓埋名低调赶路，却在集市或渡口撞见地方恶霸/官差仗势欺压毫无还手之力的市井百姓。出手相助，极可能立刻暴露行踪引来追兵；袖手旁观，心里那道坎又过不去。两人隔着人群对视一眼，无声地掂量着代价。',
      after: '留下一句耐人寻味的余话或一次心照不宣的回望' },
    { id: 'jy_life_03', type: 'daily', theme: '侠义与人间烟火', scale: 'low', cd: 40,
      t: '连日奔波后难得偷得半日闲，两人在荒野溪边或破庙檐下生火烤食、温一壶浊酒。没有门派规矩也没有江湖算计，聊起年少时最笨拙的往事或从未对人提过的微小愿望——越是风平浪静的片刻，越让人意识到眼前的安稳来之不易。',
      after: '留下一句耐人寻味的余话或一次心照不宣的回望' },
    { id: 'jy_life_04', type: 'daily', theme: '侠义与人间烟火', scale: 'low', cd: 50,
      t: '[char]兴起提出切磋几招，说是点到为止，拆招时却各自藏着几分试探与较劲。招式往来间衣袂翻飞，既摸清了彼此的虚实与破绽，也在收势一瞬的近距离停顿里，让原本紧绷的气氛悄然变了味。',
      after: '留下一句耐人寻味的余话或一次心照不宣的回望' },
  ];
  // v2.645.0（R335 · 缝合 GM 调度引擎第 4 项）：**题材池三段**（来路 / 基调 / 落地）
  //   同一份原件的 `池子简介` / `池子尾部` / `池子落地` 三张表。R334 当时只搬了尺度与余韵，
  //   这三段留在仓外——于是每条语料都带着一个 `theme` 字段却**没有人读它的内容**。
  //   读它的人就是本文件的 renderEventBlock（渲染层）；没有渲染层，theme 本就是死键。
  //   `land`（落地轮数 3/3/2/1）是**语料自带的长度**：与用户设置的 durationRounds 组合成
  //   「对外声明的轮数」（取两者较小）—— 单一真源在 durationOf()，渲染与落地同调它。
  const INCIDENT_POOLS = {
    '江湖暗流·名利与伪善': {
      intro: '源自金庸武侠核心矛盾：伪君子、正邪倒置、门派权谋与旧案翻涌',
      tone: '金庸式世情博弈基调：重在揭开“名门正派/江湖大义”表皮下的利益算计与人性伪善。切忌把反派写成脸谱化蠢货，要写出体面话术下的步步紧逼与正邪边界的翻转，把判断与应对权留给玩家。',
      land: 3
    },
    '身世与宿命·立场撕裂': {
      intro: '源自金庸武侠悲剧张力：身世暴雷、家国与私情两难、恩仇交织',
      tone: '宿命感与两难拉择基调：核心动力在于“对立统一”——恩与仇、义与情、出身与本心无法两全。严禁廉价和解或天降机械降神，重点刻画角色在撕裂处境中的克制、动摇与真实取舍。',
      land: 3
    },
    '江湖奇遇与试炼': {
      intro: '绝境藏机缘、世外怪人考题、护镖悬案与密室试炼',
      tone: '险中求变基调：绝境与机缘并存，荒诞表象下藏着真本事或真线索。写出江湖的奇诡、人情的古怪以及破局所需的胆识与代价，不白给外挂。',
      land: 2
    },
    '侠义与人间烟火': {
      intro: '雨夜客栈、路见不平、荒野分食与切磋试探的江湖日常',
      tone: '江湖烟火与微澜基调：大侠也是凡人，在刀光剑影的缝隙里写出雨夜客栈、一壶浊酒、路见不平的温度与克制拉扯，为后续大风波攒足人情底色。',
      land: 1
    }
  };

  /**
   * 占位归一：语料里的 `[char]` 是**该语料作者自造的记号**，宿主不认它；
   *   `{{user}}` / `{{char}}` 是宿主宏，必须**原样留着**（我们读不到玩家名，替换掉就是自造名字）。
   *   只做这一件事，不做模板引擎：该替代的一个不漏，不该替代的一个不碰。
   */
  function normPlaceholders(str) {
    return String(str == null ? '' : str)
      .replace(/\[char\]/gi, '{{char}}')
      .replace(/\[user\]/gi, '{{user}}');
  }

  /**
   * 持续轮数的**单一真源**：渲染层写进提示词的轮数与落地到存档的轮数
   *   必须是同一个数——两处各算一遍就是「块里说 3 轮、实际跑 2 轮」这种默不做声的不一致。
   *   三个输入各管一层：
   *     · 尺度-low（微澜）⇒ 1 轮：它本就是「不升温为冲突」的一次相遇，拖三轮就把吃饭写成灾。
   *     · 语料自带 落地 ⇒ 该题材的张力长度（暗流 3 / 宿命 3 / 奇遇 2 / 烟火 1）。
   *     · 用户设置 durationRounds ⇒ **全局上限**（取两者较小）：这样这个旋钮仍然是活的，
   *       而不是被语料载落后变成一个拨了没反应的装饰。
   *   没有语料行（packRow 为 null）⇒ 完全按用户设置（与 R334 前行为一致）。
   */
  function durationOf(packRow, cfg) {
    const cap = (cfg && isFinite(cfg.durationRounds)) ? cfg.durationRounds : REG_DEF.durationRounds;
    if (!packRow) return cap;
    if (packRow.scale === 'low') return 1;
    const pool = INCIDENT_POOLS[packRow.theme];
    const land = (pool && isFinite(pool.land) && pool.land > 0) ? pool.land : cap;
    return Math.min(cap, land);
  }

  /**
   * v2.645.0（R335）：六段式注入块——**语料的唯一渲染层**。
   *   六段全部取自原件字段（没有一段是本文件现编的）：
   *     【题材来路】池子简介 · 【写作基调】池子尾部 · 【尺度】池子尺度的中文标签
   *     【本次梗概】条目 t · 【收束余韵】条目 after · 【持续】durationOf 算出的轮数
   *   为什么要分段而不是拼一长串：模型对「基调」与「本次事件梗概」的处理完全不同，
   *     前者是约束（写法禁忌），后者是内容（发生什么）；拼成一句两者都不显眼。
   *   **只读**：不写存档、不推进轮数、不改设置。
   */
  function renderEventBlock(pack, cfg) {
    if (!pack) return '';
    const pool = INCIDENT_POOLS[pack.theme] || null;
    const scaleLabel = SCALE_LABEL[pack.scale] || pack.scale;
    const row = {
      id: pack.id, type: pack.type, theme: pack.theme, scale: pack.scale, cd: pack.cd, t: pack.t, after: pack.after
    };
    const segs = [
      pool ? '【题材来路】' + normPlaceholders(pool.intro) : '',
      pool ? '【写作基调】' + normPlaceholders(pool.tone) : '',
      '【尺度】' + scaleLabel,
      '【本次梗概】' + normPlaceholders(pack.t),
      '【收束余韵】' + normPlaceholders(pack.after),
      '【持续】约 ' + durationOf(row, cfg) + ' 轮'
    ];
    return segs.filter(function (x) { return !!x; }).join('\n');
  }

  // 尺度档标签（供提示词与读面使用；与条目上的 scale 字段同源）
  const SCALE_LABEL = { low: '微澜与插曲', mid: '位移与揭露', high: '越界与破局' };

  /** 某类型下的具体条目（只读投影） */
  function packOf(type) {
    return INCIDENT_PACKS.filter(function (x) { return x.type === type; });
  }
  /**
   * 具体条目抽取：在「该类型下、且不在冷却里」的条目中均匀取一条。
   *   · 冷却口径按**轮**：`seenAt[id]` 是上一次落地的轮，`round - at >= cd` 才重新可用（cd 取自语料）。
   *   · 全在冷却里 ⇒ **退回全集**，不许空抽——否则该类型在冷却期内永远不出事，
   *   等于静默关掉一个类；而类型本身已由权重抽签选出，不该因冷却再被二次折扣。
   *   · **只读**：不写存档（写发生在 applyIncident，与 regionalSeen 同口径）。
   */
  function pickIncident(type, round, seenAt) {
    const pool = packOf(type);
    if (!pool.length) return null;
    const at = (seenAt && typeof seenAt === 'object') ? seenAt : {};
    const ready = pool.filter(function (x) {
      const last = at[x.id];
      return typeof last !== 'number' || (round - last) >= x.cd;
    });
    const list = ready.length ? ready : pool;
    const i = Math.floor(WA.rand.next('regional.pack') * list.length);
    return list[Math.max(0, Math.min(list.length - 1, i))];
  }


  // v2.3.0 块3: 剔除 5 个零消费死键（distantEnabled / nearEnabled / distantChance /
  //   nearChance / cooldown —— 远方/近端机制已由 horizon 承担，这是移植期残留；
  //   保留死键会让设置页/登记表显示一组拨了没反应的旋钮）。
  const MIN_CHANCE_PCT = 1, MAX_CHANCE_PCT = 100;
  const MIN_DURATION = 1, MAX_DURATION = 20;
  const REG_DEF = { enabled: true, chancePercent: 15, durationRounds: 3 };
  // v2.7.0: 区间声明上收到登记表（唯一真源）。此前 MIN_/MAX_ 常量虽在本文件，但
  //   「谁是契约」这件事没有任何声明面——UI 侧另有一份硬编码，跨文件消费方无法取用。
  const REG_BOUNDS = { chancePercent: [MIN_CHANCE_PCT, MAX_CHANCE_PCT],
    durationRounds: [MIN_DURATION, MAX_DURATION] };
  // v2.5.0: 缩减型结构演化的**首个真实消费者**（此前 migrate 钩子全库零调用）。
  //   缺的是什么：v2.3.0 块3 从 def 里剔除了 5 个零消费死键，但**只在声明侧剔除了**——
  //   老存档磁盘上那 5 个子键原封不动，而且此后永远动不了：
  //     · 子键补齐（v2.4.0 applyDefaults）**只加不减**，不会删掉不在 def 里的子键；
  //     · 保存路径是 `Object.assign(read(), patch)`，读到什么就写回什么 → 死键每次保存被续命；
  //     · 它们既不是「损坏」也不是「未登记键」，任何治理出口都看不见。
  //   即「只加不减」是结构演化的结构性缺陷，必须能声明缩减型迁移。
  //   声明口径：`migrateObjects:true`（显式开启对象形态迁移）+ 白名单式保留；删除幂等。
  //   迁移逻辑走 settingsBus.subkeyPruner 单一实现（两份内联必然分叉，本版已实测过）。
  const __REG = { key: LS_KEY, def: REG_DEF, bounds: REG_BOUNDS, module: 'regional', migrateObjects: true,
    migrate: WA.settingsBus.subkeyPruner(REG_DEF) };
  // v2.3.0: 读路径统一走 settingsBus（写路径早已迁移）——配置损坏此前静默重置为「未启用」
  function loadSettings() { return WA.settingsBus.read(__REG); }
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  // v2.7.0: 回传写入结果（与 calendar/backstage/opinion/horizon 口径一致）——
  //   此前返回值被丢弃，调用方无法判断「拨了没生效」是没写进去还是没读回来。
  function saveSettings(s) {
    try { if (WA.settingsBus) return WA.settingsBus.saveOrThrow(__REG, s); } catch (e) { return { ok: false, reason: String((e && e.message) || e) }; }
    return { ok: false, reason: 'settingsBus 未装载' };
  }

  /** v2.3.0 块3: 区间夹取——历史存档越界值（如概率 500）会让区域事件判定永久为真 */
  /** 区间夹取（读路径用）：委托 settingsBus.clampNum —— v2.7.0 起本库只有一份数学实现。
   *   历史注记：此处原为自持的 `parseInt + Math.min/max`，与 horizon 的同名函数各写一遍；
   *   两者与设置页的 min/max 事实上是「同一条规则的三份拷贝」，改一处忘一处即静默不一致。 */
  function clampInt(v, def, min, max) { return WA.settingsBus.clampNum(v, def, min, max); }
  /** 生效配置（已夹取） */
  function effSettings() {
    const s = loadSettings() || {};
    const d = __REG.def;
    return {
      // v2.3.0: 归一化，且**不得收窄**既有语义——原实现 `if (!st.enabled)` 对 'true'
      //   等真值字符串是「启用」，若改成 `=== true` 会让旧存档配置无声失效。
      enabled: WA.settingsBus.toBool(s.enabled, false),
      chancePercent: clampInt(s.chancePercent, d.chancePercent, MIN_CHANCE_PCT, MAX_CHANCE_PCT),
      durationRounds: clampInt(s.durationRounds, d.durationRounds, MIN_DURATION, MAX_DURATION)
    };
  }

  function weightedPick(items) {
    // v2.544.0（引擎深度第一批·3）：区域突发事件的抽取交给 weightedDraw。
    //   为什么值得：这 8 类的 weight 是「稀有度」的硬编码拷贝，长局里同一类会反复吐，
    //   而 weighted-draw 的未得补偿（softPity）正是治这个的；它缺席时退回下面的原线性抽取。
    //   为什么接线不改首轮手感：seen 为空时**所有**候选同乘 softPity，归一化后与旧实现同分布；
    //   只有「已经出过的类型」才会相对压低、没出过的相对抬升。
    if (WA.weightedDraw && typeof WA.weightedDraw.draw === 'function') {
      let seen = [];
      try {
        const st = WA.store.get();
        seen = (st && st.evolution && Array.isArray(st.evolution.regionalSeen)) ? st.evolution.regionalSeen : [];
      } catch (e) { seen = []; }
      const seenIdx = {};
      seen.forEach(function (t) { seenIdx[t] = true; });
      const got = WA.weightedDraw.draw(items, {
        rank: 'N',
        baseOf: function (it) { return it && it.weight; },
        idOf: function (it) { return it && it.type; },
        seen: { has: function (id) { return !!seenIdx[id]; } }
      });
      if (got && got.ok && got.item) return got.item;
    }
    const total = items.reduce((s, i) => s + i.weight, 0);
    let roll = WA.rand.next('regional.pick') * total;
    for (const item of items) { roll -= item.weight; if (roll <= 0) return item; }
    return items[items.length - 1];
  }

  const regional = WA.regional = {
    getSettings: loadSettings,
    // v2.3.0 块3: 只读生效视图（夹取后）——面板/诊断据此显示真实生效值
    effectiveSettings: effSettings,
    // v2.8.0: 导出突发事件类型表。此前**完全没导出**，而 engines/contract-audit.js 的
    //   跨模块漂移检查一直在读 `regional.incidentTypes || regional.INCIDENT_TYPES`——
    //   前者是错名（内部常量叫 INCIDENT_TYPES）、后者因未导出也不存在，两个都取不到，
    //   于是那组比对源恒为 null 被跳过：**该检查自建立起从未真正执行过一次**。
    //   为什么值得修：这组检查防的正是「契约枚举与引擎实现漂移」（模型产出 bandit，
    //   引擎侧却认不出、静默落到默认分支），是 6 组里唯一没有任何测试覆盖的一组。
    //   形状须为**类型 id 的扁平数组**（契约里写的正是 bandit/plague/… 这 8 个 id）——
    //   直接导出 INCIDENT_TYPES 会带上 label/weight/guide 三个字段，与契约做集合比对时
    //   每个元素都不相等 → 反而制造 8 条假漂移。ids 才是对外的枚举面，富表是内部实现。
    incidentTypes: INCIDENT_TYPES.map(function (t) { return t.type; }),
    // v2.645.0（R334）：具体语料的**读面**（浅拷贝，防调用方改内部表）。
    //   判据与面板只能从这里读；INCIDENT_PACKS 仍是本文件内部实现。
    incidentPack() {
      return INCIDENT_PACKS.map(function (x) {
        return { id: x.id, type: x.type, theme: x.theme, scale: x.scale, cd: x.cd, t: x.t, after: x.after };
      });
    },
    MIN_CHANCE_PCT, MAX_CHANCE_PCT, MIN_DURATION, MAX_DURATION,
    /**
     * v2.7.0: 写入即归一——此前**落盘的是原值**（越界值原样存），而引擎一律用 effSettings()
     *   夹取后再判定，于是「磁盘上的数」与「真正生效的数」是两套：概率手填 500 时，引擎按 100
     *   掷骰，而设置盘点（tool-diag DEFAULT_PROVIDERS → getSettings）与面板显示的都是 500。
     *   用户看到的与系统执行的是两个数，且没有任何地方提示被夹取过。
     *   现在保存前先归一（toBool + clampInt），落到磁盘的就是**生效值本身**——单源，不再有第二份。
     */
    setSettings(o) {
      // v2.7.0（收口）: 与 settingsBus.normalize 同源——本文件此前自持一份 toBool+clampInt，
      //   与 horizon 各写一遍（「两份实现必然分叉」，本仓库已有多次实证）。归并到登记表声明的
      //   唯一实现后，写路径落盘的就是生效值本身，且「区间改在哪」只有一个答案。
      return saveSettings(WA.settingsBus.normalize(__REG, Object.assign(loadSettings(), o || {})));
    },
    /** v2.7.0: 夹取边界（UI 生成控件时取用）。取自登记表声明（`boundsOf`）——本文件**不再**
     *   持有第二份 min/max 字面量：`REG_BOUNDS` 是声明、`normalize` 是执行、此处是取用，
     *   三者同一份。API 形状（`{field:[min,max]}`）保持不变，既有 UI 消费点无需改动。 */
    bounds() { return WA.settingsBus.boundsOf(LS_KEY); },

    /** 掷骰：本轮是否触发区域突发事件（返回提示词注入或null） */
    roll() {
      const st = effSettings();
      if (!st.enabled) return null;
      const s = WA.store.get();
      const incident = s.evolution.regionalIncident;
      // 已有活跃事件：持续
      if (incident && incident.active) {
        return {
          ongoing: true,
          prompt: '【区域突发事件持续中（剩余' + incident.duration + '轮）】标题：' + incident.title + ' 类型：' + incident.typeLabel + ' 范围：' + incident.scope + ' 当前影响：' + incident.impact + '。请延续其余波（经济/风声/势力行动），不得写成已平息。'
        };
      }
      // 掷骰
      const chance = st.chancePercent / 100;
      // 概率判定走 chance 语义（p<=0 恒假 / p>=1 恒真，且不抽数）——
      //   `Math.random() >= chance` 在 chance=0 时仍需抽一次数，会平移随机序列。
      if (!WA.rand.chance(chance, 'regional.roll')) return null;
      const picked = weightedPick(INCIDENT_TYPES);
      // v2.645.0（R334）：类型之后接一条**具体条目**（有语料的类型才有；本轮 9 类全有）。
      //   round 只从存档读（与 events.js 的 roundNow 同口径：**不自建计数器**）。
      const rnd = (s && s.evolution && isFinite(s.evolution.round)) ? s.evolution.round : 0;
      const concrete = pickIncident(picked.type, rnd, s && s.evolution ? s.evolution.regionalSeenAt : null);
      // v2.645.0（R335）：五行串成的梗概换成**六段式块**（renderEventBlock）。
      //   旧写法有两个真毛病：① 语料里的 `[char]` 记号原样进了提示词（宿主不认）；
      //   ② 只有「梗概 + 余韵」两项，基调（写法禁忌）与持续轮数都没进去。
      const packBlock = concrete ? renderEventBlock(concrete, st) : '';
      return {
        ongoing: false,
        picked,
        packId: concrete ? concrete.id : '',
        prompt: '【本地骰子强制指令：本轮必须生成区域突发事件】类型：' + picked.label + '（' + picked.type + '）——' + picked.guide + '。'
          + packBlock
          + '要求：影响一个明确区域；产生可传播的风声；造成至少一种外溢影响（经济/势力/治安/事件链）；与玩家当前行为无直接因果。返回JSON：{"regionalIncident":{"active":true,"title":"...","type":"' + picked.type + '","scope":"...","impact":"..."},"winds":[{...}]}'
      };
    },

    /** 结算区域突发事件（backstage applyResult调用） */
    applyIncident(draft, incident) {
      if (!incident || !incident.active) return;
      const found = INCIDENT_TYPES.find(t => t.type === incident.type);
      // v2.544.0：记下「出过的类型」，下轮抽取据此做未得补偿（只留最近 8 条，够一圈）。
      //   写在结算里而不是 roll 里：roll 是只读投影，不能为了抽签顺手改存档。
      if (found) {
        const prev = Array.isArray(draft.evolution.regionalSeen) ? draft.evolution.regionalSeen : [];
        draft.evolution.regionalSeen = prev.concat([found.type]).slice(-8);
      }
      // v2.645.0（R334）：具体条目的冷却记录（只记条目 id，不记类型）。
      //   与 regionalSeen 同口径：写在结算里，roll 仍是只读投影。有界（留最近 20 条 =一个 pack 的规模）。
      const pid = incident.packId || '';
      const packRow = pid ? (INCIDENT_PACKS.filter(function (x) { return x.id === pid; })[0] || null) : null;
      if (pid) {
        const prevAt = (draft.evolution.regionalSeenAt && typeof draft.evolution.regionalSeenAt === 'object') ? draft.evolution.regionalSeenAt : {};
        const nextAt = Object.assign({}, prevAt);
        nextAt[pid] = isFinite(draft.evolution.round) ? draft.evolution.round : 0;
        const keys = Object.keys(nextAt);
        if (keys.length > 20) keys.slice(0, keys.length - 20).forEach(function (k) { delete nextAt[k]; });
        draft.evolution.regionalSeenAt = nextAt;
      }
      draft.evolution.regionalIncident = {
        active: true, title: incident.title || '区域异动', type: incident.type || 'bandit', packId: pid,
        typeLabel: found ? found.label : incident.type,
        scope: incident.scope || '', impact: incident.impact || '',
        // v2.645.0（R335）：持续轮数改由 durationOf 单点算——**渲染层写进提示词的轮数
        //   与这里落地的轮数必须是同一个数**（两处各算一遍 = 「块里说 3 轮、实际跑 2 轮」）。
        //   旧规则（低尺度 1 轮 / 其余 durationRounds）已并入 durationOf：低尺度仍是 1，
        //   但奇遇（落地 2）不再被拉到 3 轮 —— 那是语料自带的长度。
        duration: durationOf(packRow, effSettings()), createdRound: draft.evolution.round
      };
      WA.log('info', '区域突发事件触发：' + incident.title);
    },

    /** 每轮递减持续（after链） */
    tick() {
      WA.store.transact(draft => {
        const inc = draft.evolution.regionalIncident;
        if (!inc || !inc.active) return;
        inc.duration = Math.max(0, (inc.duration || 0) - 1);
        if (inc.duration === 0) {
          inc.active = false;
          draft.chronicle.push({ id: 'ri' + clockNow('regional'), kind: 'regional', title: '区域事件平息', summary: inc.title + ' 已平息', at: clockNow('regional') });
          WA.log('info', '区域突发事件平息：' + inc.title);
        }
      });
    },

    /** 当前活跃事件（供快照/注入） */
    active() { const i = WA.store.read('evolution.regionalIncident'); return (i && i.active) ? i : null; }
  };

  WA.workflow.register({
    id: 'regional.tick', chain: 'after', order: 35, label: '区域突发事件·回合计',
    async run() { WA.regional.tick(); }
  });

  /**
   * X3（v2.128.0）：远方离线推进 —— **消费者在这里**，而不是 region 自己再挂一个 after 节点。
   *   分工：`regional` 管「一轮过去了」这个**时机**（与本地回合计、世界钟同源），
   *   `region` 管「路有几条、消息走几天」这套**拓扑**。
   *   两处各挂一个时序节点会让「世界往前走了一步」出现两个时机 —— 本仓反复治理的形态。
   *
   *   `critical: false`：离线演化失败绝不能拖住、更不能回滚世界推演主链
   *   （与 `bridge.publish` 同规格：附属面的异常不是主链的异常）。
   *   R105 ⑥ 的病（「玩家离开之后那地方还在变吗」）在这条节点落地前是**无解**的——
   *   远方的一切都要有人看着才动，而玩家恰恰不在场。
   */
  WA.workflow.register({
    id: 'region.offline', chain: 'after', order: 36, critical: false,
    label: '远方离线推进（玩家不在场时那边也在变）',
    async run() {
      try {
        if (!WA.region || typeof WA.region.tickOffline !== 'function') return;
        if (!WA.region.getSettings().enabled) return;   // 关闭时零开销早退（不白开一次事务）
        WA.store.transact(function (draft) { WA.region.tickOffline(draft, {}); }, 'region:offline');
      } catch (e) { /* 附属面失败不拖主链（与 bridge.publish 同规格） */ }
    }
  });
})();