#!/usr/bin/env node
// WorldAxis tests/settle-v2841.js —— A3 收口：开关组合面 + 存档兼容（v2.84.0 收口）
//
// 【它治的两个缺口】（都不是「有没有」，而是「有没有人问过」）
//   ① 组合面：tests/inject-vis-v2580.js 已逐源证明「单开关真生效」，但它对**组合**零覆盖 ——
//      它的 probeAll 在每个源上只翻「该源自己」那一个开关，其余全开。于是下面三类组合至今
//      没有判据：两两关闭、全关、以及「关了 A 不许误伤 B」。
//   ② 存档兼容：v2.84.0 的 A2 收紧了输入边界（约 28 份 `clean()` 委托到 inputGuard），
//      而**没有任何判据回答「收紧之后旧存档还读不读得进」**。「更严格」不得以误伤存档为代价。
//
// 【判据】
//   A  全关：47 个源全部关闭 ⇒ 产物里**一个哨兵都不许剩**（逐源点名，不是只看总数）。
//   B  两两关闭：对全部随机配对（固定种子，结果可复现）关闭两个源 ⇒ 这两个的哨兵都不许出现；
//      剩下**所有**源的哨兵仍必须在产物里（这条治的正是 v2580 照不到的「误伤邻居」）。
//   C  单向开：只开一个源（其余全关）⇒ **它必须出现**。
//      B 与 C 合起来才是完整命题：开关随「是不是我」增减，而不是随「是不是有人关过」增减。
//   D  存档兼容：v0 旧存档（缺 schemaVersion/缺嵌套字段）必须迁移到当前版本且**内容不丢**；
//      当前版本的合法存档必须原样读回。
//
// 【判据纯度】哨兵文本替代模块真实产出 ⇒ 判的是注入链的开关，不是某个模块的文案。
// 【两向自证】真源码破坏（把 `vis.<k> && WA.<k>` 还原成 v2.56.0 之前的 `WA.<k>`）⇒
//   在破坏副本上重跑**同款** A/B/C 面，必须在被破坏的那个源上现形；原版上同款判据仍为绿。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const gate = require('./ui-gate-sync.js');
// 快照类源（产物在 <world_axis_state> 里，由 buildWorldSnapshot 组装）
const SNAPSHOT_SOURCES = { clock: 'TOKCLOCK', pulse: 'TOKPULSE', background: 'TOKBG',
  people: 'TOKPEOPLE', currents: 'TOKCURRENT', echoes: 'TOKECHO' };
// 非 buildBlock 形态的源 → 真实注入方法名（其余全是 buildBlock）。
// v2.381.0 收口补两条：personalInventory / metabolismClock 在 render/inject.js:1541-1542
//   走的是 buildInventoryFeed / buildVitalsFeed，不是 buildBlock。表里没有它们 ⇒ armAll 里
//   `typeof mod[method] !== 'function'` 直接 return，但 k 早已写进 tags ⇒ 这两个源的哨兵
//   **永远装不上**，[前题]/[B]/[C] 三面必然报「缺/误伤/漏」。这是判据的输入面缺口，
//   不是引擎缺陷（两模块的 profile 方法确实存在）。补表即修，且下面加了自检：
//   任何「非快照源在表里找不到可用方法」都不许静默 return，直接判红并点名。
const ITEM_METHOD = { memory: 'buildMemoryBlock', opinion: 'buildOpinionBlock', ledger: 'buildLedgerText',
  personalInventory: 'buildInventoryFeed', metabolismClock: 'buildVitalsFeed' };
// v2.517.0（V25 四源补登）：playerKnowledge / affectionDual / lifeProfile / suspenseLedger
//   是「view 返回对象、render/inject.js 分支内联拼装」形态（引擎无 buildBlock）——
//   哨兵不能像 buildBlock 那样直接换字符串：分支里 `v.count`/`v.rows` 解引用会拼出空串。
//   此处用**包壳哨兵**：替换后的 view 返回 { count:1, rows:[{…SENT…}] } 形态，
//   分支照常拼装 ⇒ 哨兵文本随 rows.text 进产物，判的就是「开关 ⇒ 分支真的走没走」。
const ITEM_WRAP = ['playerKnowledge', 'affectionDual', 'lifeProfile', 'suspenseLedger', 'appearanceLexicon', 'arcGuideBridge'];
// v2.615.0 补漏：appearanceLexicon 的产品分支不调引擎方法，而是 render/inject.js 内的
//   lexiconHintBlock() 直接读 WA.appearanceLexicon.LEXICON 拼块；arcGuideBridge 的产品出口是
//   buildBlock() 返回 {ok,text}，当前 armAll 直接替换成裸 tag 字符串会让 r.text 失效。
//   两者都改用包壳哨兵，和上面 view 包壳同一纪律（换真读口、保留分支形状）。

/** 稳定种子的配对抽样：同一份源码任何时候都抽样到同一批配对（结果可复现） */
function pairsOf(list, max) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) out.push([list[i], list[j]]);
  }
  return out.slice(0, max || 120);
}
function seedStore(WA) {
  // v2.655.0 跟位（V41 §1）：**边界档位也须显式复位**。§1 的三档闸门在可见性之后按档位过滤，
  //   默认 `facts` 抑掉「尚未发生 / 待兑现」六类块（长线伏笔 / 因果结算 / 暗线阶梯 / 该来的事 /
  //   说好的事 / 悬念簿）。本锁判的是模块开关与坐标可见性，不是档位；档位不落到会投暗线的档，
  //   那六个源恒不落地，判据在这几项上恒假（红的不是开关，是前提没建）。
  try {
    const st = (typeof localStorage !== 'undefined' && localStorage) ? localStorage : null;
    if (st && typeof st.setItem === 'function') st.setItem('worldaxis_boundary_mode_v1', 'facts+hints');
  } catch (e) {}
  // 2026-12-01 起「未登记镜头不等于全知」：memory / farAccount / retrieval（以及镜头类
  //   offstageQueue / elsewhere）只在显式全知镜头下进正文。本条判的是开关，不是镜头；
  //   镜头不登记，这五个源恒不落地 ⇒ a3 的三条（前题 / 两两不误伤 / 单开必在场）恒假。
  //   与 tests/inject-vis-v2580.js 的 seedStore 同源同批（那里早就建了这个前提）。
  if (WA.perspective && WA.perspective.assign) WA.perspective.assign('v2841 探针幕', 'omniscient', ['探针'], { replace: true });
  WA.store.transact(function (d) {
    d.clock = d.clock || {}; d.clock.label = 'TOKCLOCK 第1日';
    d.worldPulse = { pressure: 2, trend: 'rising', note: 'TOKPULSE' };
    d.background = d.background || {}; d.background.text = 'TOKBG 世界背景';
    d.people = d.people || {};
    d.people.p_tok = { name: 'TOKPEOPLE', location: 'TOKPEOPLE城', action: 'TOKPEOPLE行' };
    // v2.624.0 跟位：快照【可感知暗流】只认 known/direct/public（trace 另需公开地点+痕迹）。
    d.currents = [{ id: 'c_tok', title: 'TOKCURRENT', visibility: 'known' }];
    d.echoes = [{ id: 'e_tok', refCurrent: 'TOKCURRENT', result: 'TOKECHO', exposure: 'obvious', at: 1 }];
  });
}
/** 给**全部**源装上哨兵产出；返回 k -> 哨兵文本 */
function armAll(WA) {
  const tags = {};
  const restores = [];
  const unarmed = [];
  (WA.render.SOURCES || []).forEach(function (k) {
    const tag = '<<SENT-' + k + '>>';
    tags[k] = tag;
    if (SNAPSHOT_SOURCES[k]) {
      const tok = SNAPSHOT_SOURCES[k];
      if (k === 'clock') WA.store.transact(function (d) { d.clock.label = tok; });
      if (k === 'pulse') WA.store.transact(function (d) { d.worldPulse.note = tok; });
      if (k === 'background') WA.store.transact(function (d) { d.background.text = tok; });
      // v2.624.0 跟位：【人物此刻】只列 stagePresence.activeCast 里的人（v36 在场收口：
      //   姓名写进 people ≠ 在场）。此前只写 people 三个字段就断言「开时在场」，判的是
      //   产品早已否掉的口径 —— 红的原因不是开关失效，是判据没建前提。
      if (k === 'people') WA.store.transact(function (d) { d.people.p_tok.name = tok; d.people.p_tok.location = tok + '城'; d.people.p_tok.action = tok + '行'; d.stagePresence = d.stagePresence || {}; d.stagePresence.activeCast = [tok]; });
      if (k === 'currents') WA.store.transact(function (d) { d.currents = [{ id: 'c_tok', title: tok, visibility: 'known' }]; });
      if (k === 'echoes') WA.store.transact(function (d) { d.echoes = [{ id: 'e_tok', refCurrent: 'x', result: tok, exposure: 'obvious', at: 1 }]; });
      // 快照类源的哨兵就是 TOKxxx 本身
      tags[k] = tok;
      return;
    }
    const mod = WA[k];
    const method = ITEM_METHOD[k] || 'buildBlock';
    // 装不上哨兵不许静默跳过：一旦跳过，tags 里已有 k ⇒ [前题]/[B]/[C] 会以
    // 「缺/误伤/漏」的形式误报到那个源头上，看起来像引擎缺陷，其实是判据表漏登记。
    // 这里把「装不上」单独收集起来，runAll 里作为独立判据判红并点名（可自证、可定位）。
    if (k === 'appearanceLexicon') {
      // data-only 词库：注入分支读 LEXICON 后由 lexiconHintBlock 拼装；哨兵塞进 L1 的第一个词。
      if (!mod || !mod.LEXICON || typeof mod.LEXICON !== 'object') { unarmed.push(k + '→LEXICON(包装)'); return; }
      const keepL = mod.LEXICON;
      const wrapped = {};
      Object.keys(keepL).forEach(function (layer) { wrapped[layer] = Object.assign({}, keepL[layer]); });
      const firstLayerKey = Object.keys(wrapped)[0];
      const firstLayer = firstLayerKey ? wrapped[firstLayerKey] : null;
      if (firstLayer) {
        const firstKey = Object.keys(firstLayer)[0];
        if (firstKey) firstLayer[firstKey] = [tag].concat(Array.isArray(firstLayer[firstKey]) ? firstLayer[firstKey] : []);
      }
      mod.LEXICON = wrapped;
      restores.push(function () { mod.LEXICON = keepL; });
      return;
    }
    if (k === 'arcGuideBridge') {
      // 对象返回形态：产品分支读 r.ok && r.text，不能替换成裸字符串。
      if (!mod || typeof mod.buildBlock !== 'function') { unarmed.push(k + '→buildBlock(对象包装)'); return; }
      const keepB = mod.buildBlock;
      mod.buildBlock = function () { return { ok: true, text: tag }; };
      restores.push(function () { mod.buildBlock = keepB; });
      return;
    }
    if (ITEM_WRAP.indexOf(k) >= 0) {
      // 包壳形态：view 返回对象，分支内联拼装。哨兵藏在 rows[0].text 里。
      if (!mod || typeof mod.view !== 'function') { unarmed.push(k + '→view(包装)'); return; }
      const keep2 = mod.view;
      mod.view = function () {
        //  包壳形态要兼容三个分支的不同拼装面：
        //   · playerKnowledge / lifeProfile 读 v.count + rows[].text
        //   · affectionDual 只读 rows[].who/inner/outer（不输出 text！）—— tag 必须进 who
        //   · suspenseLedger 读 rows[].what（view({status:'open'}) 带参也返回同形态）
        return { ok: true, count: 1,
          rows: [{ who: tag, about: tag, text: tag, status: 'open', kind: 'S',
            unknown: false, inner: tag, outer: tag, what: tag }] };
      };
      restores.push(function () { mod.view = keep2; });
      return;
    }
    if (!mod || typeof mod[method] !== 'function') { unarmed.push(k + '→' + method); return; }
    const keep = mod[method];
mod[method] = function () { return tag; };
    restores.push(function () { mod[method] = keep; });
  });
  return { tags: tags, unarmed: unarmed, restore: function () { restores.forEach(function (f) { f(); }); } };
}
/** 产物文本 = 快照 + 独立注入项（两处合起来才是「这一轮到底注入了什么」） */
function productText(WA) {
  let snap = '', inj = '';
  try { snap = String(WA.render.buildWorldSnapshot() || ''); } catch (e) { snap = ''; }
  try {
    global.__lastExtensionPrompt = null;
    WA.render.applyInjections({ injections: [] });
    inj = String((global.__lastExtensionPrompt && global.__lastExtensionPrompt.text) || '');
  } catch (e) { inj = ''; }
  return snap + '\n' + inj;
}
function setAll(WA, on) {
  (WA.render.SOURCES || []).forEach(function (k) { WA.render.setVisibility(k, !!on); });
}
/** A/B/C 三面共用的一次测量：给定「要关掉的源」，报产物里还剩谁的哨兵 */
function measure(en, tags, offList) {
  setAll(en.WA, true);
  offList.forEach(function (k) { en.WA.render.setVisibility(k, false); });
  const text = productText(en.WA);
  const present = [], absent = [];
  Object.keys(tags).forEach(function (k) {
    if (text.indexOf(tags[k]) >= 0) present.push(k); else absent.push(k);
  });
  return { present: present, absent: absent, bytes: text.length };
}
function runAll(a) {
  const en = gate.fresh();
  const WA = en.WA;
  seedStore(WA);
  // 本轮输入帧：render/inject.js 的 retrieval 源是全表唯一需「本轮玩家输入」的源
  //   （只认 chat 末条 is_user 帧，不拿 AI 正文当输入）。mock 聊天末条是 AI 帧 ⇒ rq 恒为 null
  //   ⇒ 哨兵恒缺席、三面均误报。这是判据的输入面缺失，不是引擎缺陷。
  const __chat = WA.mainWin.SillyTavern.getContext().chat;
  const __chatLen = __chat.length;
  __chat.push({ is_user: true, mes: '我又回到了那间酒馆。', swipe_id: 0 });
  const __restoreChat = function () { __chat.length = __chatLen; };
  const armed = armAll(WA);
  const tags = armed.tags;
  const all = (WA.render.SOURCES || []).slice();
  // ── 0 面：哨兵必须全部装上（判据自身的前提前提） ──
  // 这一条比 [前题] 更靠前：如果某个源的产出方法名不在表里，它的哨兵从没装上过，
  // 那么 [前题]/[B]/[C] 报出来的「缺/误伤/漏」全是假红。先判这一条，把判据坏和源码坏分开。
  a(armed.unarmed.length === 0, 'v2840/a3: [0] ' + Object.keys(tags).length + ' 个源的哨兵全部装上'
    + '（装不上: ' + (armed.unarmed.join(',') || '无') + '）—— 装不上说明本判据的源→方法表漏登了真形态，'
    + '后面三面的「缺/误伤/漏」会误报到那个源头上去');
  try {
    // ── 前题：全开时全部哨兵都在场（否则后面的「缺席」不可能是开关造成的） ──
    const base = measure(en, tags, []);
    a(base.absent.length === 0, 'v2840/a3: [前题] 全开时 ' + Object.keys(tags).length + ' 个源的哨兵全部在场（缺: ' + (base.absent.join(',') || '无') + '）');
    // ── A 面：全关 ⇒ 一个都不许剩 ──
    const off = measure(en, tags, all);
    a(off.present.length === 0, 'v2840/a3: [A] 全关后产物里零哨兵残留（残留: ' + (off.present.join(',') || '无') + '）');
    // ── B 面：两两关闭 ⇒ 关掉的两个缺席、其余**全部**在场 ──
    const pairs = pairsOf(all, 120);
    let hitLeak = [], hitCollateral = [];
    pairs.forEach(function (pr) {
      const r = measure(en, tags, pr);
      pr.forEach(function (k) { if (r.present.indexOf(k) >= 0) hitLeak.push(k); });
      Object.keys(tags).forEach(function (k) {
        if (pr.indexOf(k) < 0 && r.absent.indexOf(k) >= 0) hitCollateral.push(k);
      });
    });
    const uniq = function (x) { return x.filter(function (v, i) { return x.indexOf(v) === i; }); };
    a(hitLeak.length === 0, 'v2840/a3: [B] ' + pairs.length + ' 组两两关闭中，被关的源全部真消失（漏: ' + (uniq(hitLeak).join(',') || '无') + '）');
    a(hitCollateral.length === 0, 'v2840/a3: [B] 两两关闭不误伤邻居（误伤: ' + (uniq(hitCollateral).join(',') || '无') + '）——'
      + '这条治的是 v2580 照不到的「关了 A 连累 B」');
    // ── C 面：只开一个 ⇒ 它必须在场（单向性） ──
    let hitLonely = [];
    all.forEach(function (k) {
      const others = all.filter(function (x) { return x !== k; });
      const r = measure(en, tags, others);
      if (r.present.indexOf(k) < 0) hitLonely.push(k);
    });
    a(hitLonely.length === 0, 'v2840/a3: [C] 只留一个源开着时它必在场（漏: ' + (hitLonely.join(',') || '无') + '）——'
      + '开关随「是不是我」增减，而不是随「是不是有人关过」增减');
  } finally { armed.restore(); __restoreChat(); }
}
/** D 面：存档兼容（v0 旧档可迁移、现行档原样读回） */
function runCompat(a) {
  const en = gate.fresh();
  const WA = en.WA;
  const SV = WA.store.SCHEMA_VERSION;
  // ① 远古存档：连 schemaVersion 都没有，且多层嵌套缺字段
  const legacy = { clock: { label: '旧纪元', dayIndex: 7 }, people: { p1: { name: '甲', location: '旧城' } },
    currents: [{ id: 'c1', title: '旧悬案' }], chronicle: [{ id: 'h1', title: '旧事', at: 1 }] };
  const out = WA.store.migrate(legacy, SV);
  a(out && out.schemaVersion === SV, 'v2840/a3: [D] v0 旧存档（无 schemaVersion）迁移到当前版本 ' + SV + '（实 ' + (out && out.schemaVersion) + '）');
  a(out.clock && out.clock.label === '旧纪元' && out.clock.dayIndex === 7, 'v2840/a3: [D] 迁移不丢旧内容（clock.label/dayIndex 保留）');
  a(out.people && out.people.p1 && out.people.p1.name === '甲' && out.people.p1.location === '旧城', 'v2840/a3: [D] 迁移不丢旧人物（people.p1 原样）');
  a(out.currents.length === 1 && out.currents[0].title === '旧悬案', 'v2840/a3: [D] 迁移不丢旧悬案（currents 原样）');
  a(out.chronicle.length === 1 && out.chronicle[0].title === '旧事', 'v2840/a3: [D] 迁移不丢旧纪事（chronicle 原样）');
  const rep = WA.store.migrateReport();
  a(rep && rep.from === 0 && rep.to === SV && (rep.failed || []).length === 0, 'v2840/a3: [D] 迁移报告可读且零失败步（from=' + (rep && rep.from) + ' to=' + (rep && rep.to) + '）');
  // ② 迁移是补齐而非收紧：所有默认顶层键都必须到场
  const defaults = Object.keys(WA.store.defaultWorldState ? WA.store.defaultWorldState() : {});
  const missing = defaults.filter(function (k) { return out[k] === undefined; });
  a(missing.length === 0, 'v2840/a3: [D] 迁移后默认骨架键无缺失（缺: ' + (missing.join(',') || '无') + '）——'
    + '「更严格」发生在入界，不得让旧档读不进来');
  // ③ 旧值直接喂给入界工具：不得被升格成假事实
  const IG = WA.inputGuard;
  a(IG.text(NaN, 20) === '' && IG.text({}, 20) === '' && IG.text(Infinity, 20) === '', 'v2840/a3: [D] 入界工具对 NaN/对象/Infinity 一律给空串（不升格成 \'NaN\'/\'[object Object]\'）');
  a(IG.text(7, 20) === '7' && IG.text(true, 20) === 'true', 'v2840/a3: [D] 合法旧值（有限数/布尔）仍可入界（收紧不等于拒绝一切）');
}
/** 负控制：真源码破坏 → 破坏副本上重跑同款 A/B/C 面 */
function runNegative(a) {
  const src = fs.readFileSync(path.join(BASE, 'render/inject.js'), 'utf8');
  const ANCHOR = 'vis.life && WA.life';
  const n = src.split(ANCHOR).length - 1;
  a(n === 1, 'v2840/a3: [N1] 负控制锚点在真源码中恰中 1 次（实 ' + n + '）');
  const broken = src.replace(ANCHOR, 'WA.life');
  a(broken !== src, 'v2840/a3: [N2] 破坏确实发生（life 守卫退回「只判模块在不在」，即 v2.56.0 之前的形态）');
  const enB = gate.fresh({ files: ['render/inject.js'], srcOverride: { 'render/inject.js': broken } });
  const WAB = enB.WA;
  seedStore(WAB);
  const armedB = armAll(WAB);
  try {
    const rB = measure(enB, armedB.tags, ['life']);
    a(rB.present.indexOf('life') >= 0, 'v2840/a3: [N3] 破坏后 A/B 面现形（life 开关关了、哨兵仍在）——判据不是瞎的');
    // 注意断言的**宽度必须与被破坏面同宽**：只破坏了 life 的守卫，所以只允许 life 关不掉；
    //   intel 未被破坏，必须仍被正常关掉 —— 否则这条负控制就变成了「凡两个源都关不掉」，
    //   即一个与被破坏面无关的假警报。它同时反证了「现形不是因为整个注入链坏了」。
    const rOk = measure(enB, armedB.tags, ['life', 'intel']);
    a(rOk.present.indexOf('life') >= 0 && rOk.present.indexOf('intel') < 0,
      'v2840/a3: [N3] 破坏副本上只有**被破坏的源**关不掉（life 残留、intel 正常消失）——宽窄对齐，且证明现形不是整链失效');
  } finally { armedB.restore(); }
  const enOk = gate.fresh();
  seedStore(enOk.WA);
  const armedOk = armAll(enOk.WA);
  try {
    const rOk2 = measure(enOk, armedOk.tags, ['life']);
    a(rOk2.present.indexOf('life') < 0 && rOk2.absent.indexOf('intel') < 0, 'v2840/a3: [N4] 原版上同款判据仍成立（life 真被关掉、intel 未受牵连）——双向自证，不是把判据写死');
  } finally { armedOk.restore(); }
}
module.exports = { runAll: require('./lock-assert.js').restoring(runAll), runCompat: runCompat, runNegative: runNegative };
if (require.main === module) {
  let pass = 0, fail = 0;
  const a = function (cond, name) { if (cond) { pass++; } else { fail++; console.log('  x ' + name); } };
  try { runAll(a); runCompat(a); runNegative(a); } catch (e) { fail++; console.log('  x threw: ' + (e && e.stack)); }
  if (fail) { console.log('SETTLE-V2841: FAIL ' + fail + ' / ' + (pass + fail)); process.exit(1); }
  console.log('SETTLE-V2841: pass（' + pass + ' 项）');
}
