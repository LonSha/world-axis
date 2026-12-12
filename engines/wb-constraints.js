/**
 * WorldAxis engines/wb-constraints.js (v2.655.0) — 三种声音的分道（只分道 · 不分类）
 *
 * ── 治的缺口（V41 §2 第二批 · C6 / C7 / C8）──────────────────────────────
 *  世界书条目在 payload 里**一律平铺**：作者写下的确定事实、市井里的传闻、以及
 *  「这里我还没想好」的空白，长得完全一样。于是三种东西在模型眼里是同一件事 ——
 *  传闻被当成已发生（`claim-not-fact`），空白被当场填上（`veil-stays-empty`），
 *  而「作者刻意留的空白」一旦被填，**这条线就再也回不去了**（补写等于伪造历史）。
 *
 *  本模块只做一件事：**把条目按「它自己声明的声音」分到三条道上去**，然后各道各自有出口：
 *    fact       → 正常注入（它本来就是约束）
 *    claim      → 只进「语气候选」道：可以借它的口吻，**不得当作已发生**
 *    veiled     → 只进「此处是空白」道：**只出现标题，不出现正文**（禁止填空）
 *    未声明     → 与 fact 同路（默认行为不变：没有数据就是没分类，不猜）
 *
 * ── 一声明两不猜（这一层最容易被写坏的地方）─────────────────────────────
 *  ① **只读作者写下的声明**：`entry.voice` 字段，或标题开头的显式标记
 *     `[fact]` / `[claim]` / `[veiled]`（半角方括号、全角方括号、圆括号都认）。
 *     这两种都是**作者写的字**，不是从正文里推断出来的。
 *  ② **绝不从正文猜类别**：不扫「据说」「传闻」「也许」这类词去判 claim ——
 *     猜错一条，就等于把一条真设定降格成流言，或把一条流言升格成事实；
 *     两种都不可逆，而且都没有读数能追责。没有声明 = `unspecified`，走旧路。
 *  ③ **未被声明的条目行为逐字不变**：这一层默认不改变任何东西，只有作者显式声明才改道。
 *
 * ── 两帧各有名字（C8 two-frame-min）────────────────────────────────────
 *  「插件全知用于镜头外推演 / 正文不全知」这条分工，在 prompt 里必须**看得见**：
 *  设定帧与正文帧各有自己的名字，且**空帧不出标题**（一个没有内容的标题，等于告诉模型
 *  「这里应该有点什么」，比不给更坏）。名字从这里出，不在别处再写第二份。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.655.0';

  const VOICES = Object.freeze({
    FACT: 'fact',            // 作者写定的：可做约束
    CLAIM: 'claim',          // 传闻 / 据说 / 未证实：只做语气候选
    VEILED: 'veiled',        // 刻意留白：只证明「这里有空白」
    UNSPECIFIED: 'unspecified' // 没有声明（不是「没有声音」，是「没说过」）
  });

  /** 声明标记：`[claim]` / 【claim】/ （veiled）/ (fact)。只认这三种声音。 */
  const MARKER_RE = /^\s*[[【(（]\s*(fact|claim|veiled)\s*[\]】)）]\s*/i;

  /** 两帧的名字（单一真源）。正文帧用「近期正文」是为了与装配面既有的那一行同名。 */
  const FRAMES = Object.freeze({ SETTING: '设定帧', PROSE: '近期正文' });

  function normVoice(v) {
    const k = String(v === null || v === undefined ? '' : v).trim().toLowerCase();
    if (k === VOICES.FACT) return VOICES.FACT;
    if (k === VOICES.CLAIM) return VOICES.CLAIM;
    if (k === VOICES.VEILED) return VOICES.VEILED;
    return '';
  }

  /**
   * 这条条目声明了哪种声音。
   * @param {Object|String} entryOrTitle 条目对象（读 voice / comment）或标题字符串
   * @returns {String} VOICES 之一；没有声明 ⇒ UNSPECIFIED（不猜）
   */
  function voiceOf(entryOrTitle) {
    if (entryOrTitle && typeof entryOrTitle === 'object') {
      const declared = normVoice(entryOrTitle.voice);
      if (declared) return declared;
      const fromTitle = voiceOf(String(entryOrTitle.comment || ''));
      if (fromTitle !== VOICES.UNSPECIFIED) return fromTitle;
      return VOICES.UNSPECIFIED;
    }
    const m = MARKER_RE.exec(String(entryOrTitle === null || entryOrTitle === undefined ? '' : entryOrTitle));
    if (!m) return VOICES.UNSPECIFIED;
    const v = normVoice(m[1]);
    return v || VOICES.UNSPECIFIED;
  }

  /** 去掉声明标记（标题要给人看，不给人看 `[claim]`）。 */
  function stripMarker(text) {
    return String(text === null || text === undefined ? '' : text).replace(MARKER_RE, '');
  }

  /**
   * 按声音分道。**不排序、不改条目**：每条只被放进一条道里，顺序与入参一致。
   * @returns {{fact:Array, claim:Array, veiled:Array, unspecified:Array}}
   */
  function route(list) {
    const out = { fact: [], claim: [], veiled: [], unspecified: [] };
    const arr = Array.isArray(list) ? list : [];
    for (let i = 0; i < arr.length; i++) {
      const entry = arr[i];
      if (!entry) continue;
      const v = voiceOf(entry);
      if (v === VOICES.FACT) out.fact.push(entry);
      else if (v === VOICES.CLAIM) out.claim.push(entry);
      else if (v === VOICES.VEILED) out.veiled.push(entry);
      else out.unspecified.push(entry);
    }
    return out;
  }

  /**
   * 帧名。未知的帧回 `null`（不编一个名字 —— 名字编出来，读侧就分不出「没有这一帧」）。
   * @param {String} kind 'setting' | 'prose'
   */
  function frameOf(kind) {
    const k = String(kind === null || kind === undefined ? '' : kind);
    if (k === 'setting') return FRAMES.SETTING;
    if (k === 'prose') return FRAMES.PROSE;
    return null;
  }

  WA.wbConstraints = {
    VERSION: VERSION,
    VOICES: VOICES,
    FRAMES: FRAMES,
    voiceOf: voiceOf,
    stripMarker: stripMarker,
    route: route,
    frameOf: frameOf
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/wb-constraints.js', { kind: 'engine', ver: VERSION });
  }
})();