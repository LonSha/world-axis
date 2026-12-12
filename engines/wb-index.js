/**
 * WorldAxis engines/wb-index.js (v2.655.0) — 世界书候选索引（只读 · 逐字 · 位置保真）
 *
 * ── 治的缺口（V41 §2 第二批 · C1 / C5 / C9 / C10）────────────────────────
 *  `engines/worldbook.js` 读条目时做三件事，三件都让「候选层」无从自证：
 *    ① `content: String(entry.content || '').trim()` —— **trim 过**才进缓存。
 *       于是「投出去的文本与作者写的一字不差」这件事在读数上永久不可能：
 *       首尾空白、段尾换行、全角空格在读的那一刻就被吃掉，没有任何地方记着差在哪。
 *    ② 位置字段（`order` / `position` / `depth` / `role`）**一个都没带出来**。
 *       顺序是宿主的语义（`getSortedEntries()` 给的就是它认为该投的顺序），读的时候丢掉，
 *       此后谁想「按位置投」都只能重读宿主 —— 而重读出来的已经是下一次快照。
 *    ③ 标题在没有 `comment` 时退化成「keys 拼接」或「正文前 40 字」。
 *       身份与命中条件因此同形：**避开了这次判定的那条，与没避开的那条，标题上一模一样**。
 *
 *  本模块只做一件事：**给读到的条目建一份只读索引**，把原文、位置、身份来源如实存下来。
 *  它不判断、不分类、不补默认值 —— 三样都是「读数的原料」，不是结论。
 *
 * ── 四条否定式边界（缺一条这一层就白做）─────────────────────────────
 *  ① **不 trim、不折叠空白**：`verbatim` 逐字保存。逐字是这一层的全部价值；
 *     一旦归一化，「逐字」就变成「我觉得逐字」，事后无从证伪。
 *  ② **缺就是 null，不是 0 / 不是 ''**：位置字段没给 ⇒ `null`。
 *     `verbatimOf(unknown) === null` 与 `verbatimOf(known-but-empty) === ''` 必须分得开 ——
 *     「不知道」与「没有」在候选层同形，正是本仓反复治的那类病（C5 unknown-is-not-absent）。
 *  ③ **keys 不参与身份**：身份只读 `comment` / `character`（C3 keys-not-identity）。
 *     没有 comment 时**不回落**到 keys、也不回落到正文 —— 那等于把命中条件或正文碎片当名字。
 *  ④ **只读**：没有任何写口（不写条目、不写盘、不改选择）。`indexEntries()` 收新快照时整份替换。
 *
 *  位置保真的口径（C9 position-fidelity）：索引**不排序**。`position` 原样带出，
 *  排序由组装面按宿主给的顺序走；本模块只保证「读到的顺序」与「存下来的顺序」逐条一致。
 *
 * ── 来源两类（C10 source-two-kinds）──────────────────────────────────
 *  索引只索引**世界书**（`SOURCE_KINDS.WORLDBOOK`）。自己的账（伏笔 / 悬案 / 暗流）不进这张表 ——
 *  账本是债，世界书是候选，混成一张表之后「这条是作者写的」与「这条是我们欠着的」就同形了。
 *  世界书名为空的条目如实记 `why: 'world-name-absent'`（它落在哪个命名空间本来就是未知的），
 *  不兜底成「未知世界书」去和真的叫这个名字的书混在一起。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.655.0';

  const SOURCE_KINDS = Object.freeze({ WORLDBOOK: 'worldbook' });

  let entries = new Map();
  let statView = Object.freeze({
    count: 0, byWorld: Object.freeze({}), hashClash: 0, dupId: 0,
    identityNone: 0, worldAbsent: 0, positionUnknown: 0
  });

  /** 原文（不 trim、不转义、不折叠空白）。 */
  function rawOf(entry) {
    const v = entry && entry.content;
    return v === null || v === undefined ? '' : String(v);
  }

  /** FNV-1a 32 位。只用来做「同一份文本」的锚，不做密码学承诺。 */
  function hashOf(text) {
    const s = text === null || text === undefined ? '' : String(text);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
    }
    return 'w_' + (h >>> 0).toString(16).padStart(8, '0');
  }

  function pick(v) { return (v === undefined || v === null || v === '') ? null : v; }

  /** 位置：缺就是 null（不补 0 —— 「第 0 位」与「没说第几位」不是一件事）。 */
  function positionOfEntry(entry) {
    const e = entry || {};
    return Object.freeze({
      order: pick(e.order),
      position: pick(e.position),
      depth: pick(e.depth),
      role: pick(e.role)
    });
  }

  /** 身份：只认 comment / character。keys 是命中条件，不是谁。 */
  function identityOfEntry(entry) {
    const comment = String((entry && entry.comment) || '').trim();
    if (comment) return Object.freeze({ name: comment, from: 'comment' });
    const character = String((entry && entry.character) || '').trim();
    if (character) return Object.freeze({ name: character, from: 'character' });
    return Object.freeze({ name: '', from: 'none' });
  }

  /** 来源：世界书名原样；空的如实标 why，不兜底成「未知世界书」。 */
  function sourceOfEntry(entry) {
    // worldRaw 是**原样**（空就是空）；world 那个字段带显示兜底（'未知世界书'），
    //   兜底名不能进索引 —— 否则所有没书名的条目会与一本真叫这个名字的书并成一类（C10）。
    const rawWorld = entry && entry.worldRaw !== undefined ? entry.worldRaw : (entry && entry.world);
    const world = String(rawWorld || '').trim();
    if (!world) return Object.freeze({ kind: SOURCE_KINDS.WORLDBOOK, world: '', why: 'world-name-absent' });
    return Object.freeze({ kind: SOURCE_KINDS.WORLDBOOK, world: world });
  }

  /**
   * 建立索引（整份替换，不增量）。只读入参，不改传入的条目对象。
   * @returns 结构化读数（与 stat() 同源，不是第二份）
   */
  function indexEntries(list) {
    const next = new Map();
    const byWorld = {};
    const seenHash = new Map();
    let dupId = 0;
    let hashClash = 0;
    let identityNone = 0;
    let worldAbsent = 0;
    let positionUnknown = 0;
    const arr = Array.isArray(list) ? list : [];
    for (let i = 0; i < arr.length; i++) {
      const entry = arr[i];
      if (!entry) continue;
      const id = entry.id === null || entry.id === undefined ? '' : String(entry.id);
      if (!id) continue;
      if (next.has(id)) dupId += 1;
      const verbatim = rawOf(entry);
      const hash = hashOf(verbatim);
      if (seenHash.has(hash) && seenHash.get(hash) !== verbatim) hashClash += 1;
      else seenHash.set(hash, verbatim);
      const source = sourceOfEntry(entry);
      const identity = identityOfEntry(entry);
      const position = positionOfEntry(entry);
      if (!source.world) worldAbsent += 1;
      else byWorld[source.world] = (byWorld[source.world] || 0) + 1;
      if (identity.from === 'none') identityNone += 1;
      if (position.order === null && position.position === null && position.depth === null) positionUnknown += 1;
      next.set(id, Object.freeze({ id: id, verbatim: verbatim, hash: hash, source: source, identity: identity, position: position }));
    }
    entries = next;
    statView = Object.freeze({
      count: next.size,
      byWorld: Object.freeze(byWorld),
      hashClash: hashClash,
      dupId: dupId,
      identityNone: identityNone,
      worldAbsent: worldAbsent,
      positionUnknown: positionUnknown
    });
    return statView;
  }

  function stat() { return statView; }

  function hit(id) {
    const key = id === null || id === undefined ? '' : String(id);
    return entries.get(key) || null;
  }

  /** 逐字原文。**null = 不认识这条**；'' = 认识它、它就是空的。 */
  function verbatimOf(id) { const h = hit(id); return h ? h.verbatim : null; }
  function positionOf(id) { const h = hit(id); return h ? h.position : null; }
  function identityOf(id) { const h = hit(id); return h ? h.identity : null; }
  function sourceOf(id) { const h = hit(id); return h ? h.source : null; }

  WA.wbIndex = {
    VERSION: VERSION,
    SOURCE_KINDS: SOURCE_KINDS,
    indexEntries: indexEntries,
    stat: stat,
    verbatimOf: verbatimOf,
    positionOf: positionOf,
    identityOf: identityOf,
    sourceOf: sourceOf
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/wb-index.js', { kind: 'engine', ver: VERSION });
  }
})();