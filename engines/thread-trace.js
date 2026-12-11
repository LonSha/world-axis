/**
 * WorldAxis engines/thread-trace.js (v2.654.0) — EXV40-19 线迹反查
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   玩家问两个很自然的问题：
 *     · 「这个人牵涉哪几条线？」
 *     · 「这地方有哪些线？」
 *   **没有一个口答得上来**。线轴（`thread-index`）给的是「这条线是什么」，
 *   不是「这条线挂着谁/在哪」。而各 owner 也从未约定过「关联对象」字段：
 *     · `foreshadow`  evidence = null
 *     · `threads`     evidence = {leadCount, support, refutes, net}
 *     · `eccentric`   evidence = {leadCount}
 *     · `sprout`      evidence = {cost, ifIgnored}
 *     · `current`     evidence = {publicPlace}      ← 唯一带地点的一本
 *   所以本模块**不造关联**：它只做反查，且把「查得到 / 查不到」分成两件事报。
 *
 * ── 本模块只做三件事 ───────────────────────────────────────────────
 *   ① `byPerson(name)` — 谁牵涉哪几条线（只认 owner **真写了**的关联键）
 *   ② `byPlace(place)` — 某地有哪些线（同上）
 *   ③ `catalog()`      — 逐 owner 摊开「记了哪些关联键」，**让缺口本身可见**
 *
 * ── 七条否定式边界 ─────────────────────────────────────────────────
 *   ① **零写**：不写 store、不落盘、不改 owner 字段；只读 `threadIndex.build()`。
 *   ② **不猜**：匹配是**精确相等**（去首尾空格 + 小写），**绝不做子串匹配**。
 *      「林」是「林砚」的子串 —— 子串匹配会把无关的线一起挂上去，那是编造关联。
 *      与 `people-page` 关系网焦点那条先例同口径（v2.647.0：不按名字子串匹配）。
 *   ③ **不造词表**：关联键名是**白名单常量**（`PERSON_KEYS` / `PLACE_KEYS`），
 *      不是从 owner 抄来的第二份字段表 —— 它只是「我会去这几个字上找」，
 *      owner 没写就是没写，本模块不补。
 *   ④ **查不到 ≠ 没有**：`withKey`（有几行真记了）与 `unjudged`（有几行没记）
 *      分开报。`matched` 为空且 `withKey` 为 0 时，正确读法是「没有任何一本账
 *      记过关联」，**不是**「这个人和线无关」。
 *   ⑤ **不排序、不评分**：按线轴既有顺序返回，不改优先级。
 *   ⑥ **有界**：`matched` 最多 `CAP` 条，超出如实报 `truncated/hidden`。
 *   ⑦ **缺席逐条点名**：索引不在就报缺席（那是「反查口没接上」，不是「没有线」）。
 *
 * ── 为什么值得存在（写给未来的自己）────────────────────────────────
 *   今天 `byPerson` 一定返回空 —— 因为四本账都没记「牵涉谁」。这不是缺陷，
 *   是**事实**。本模块的价值是：把这个事实变成**可读的一行字**，而不是让玩家
 *   看到一片空白后以为「这个人跟世界无关」。owner 哪天开始写 `who`／`participants`，
 *   本模块**一行都不用改**就自动生效。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 40;

  /** 关联键白名单：本口会去这几个字上找。**不是** owner 字段表的副本。 */
  const PERSON_KEYS = ['who', 'person', 'persons', 'participants', 'actors', 'people'];
  const PLACE_KEYS = ['place', 'publicPlace', 'where', 'location', 'site'];

  const stat = { asks: 0, matched: 0, unjudged: 0, faults: {}, lastReason: '' };

  function clean(v, n) {
    if (typeof v !== 'string') return '';
    return v.slice(0, n || 80);
  }
  function num(v) {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try {
      const t = Number(WA.clock && WA.clock.now('threadTrace'));
      return Number.isFinite(t) ? t : 0;
    } catch (e) { return 0; }
  }
  /** 归一：只去首尾空格 + 折小写。**不做**去标点、去后缀、去子串 —— 那些都是猜。 */
  function norm(v) {
    return String(v == null ? '' : v).trim().toLowerCase();
  }

  function refuse(code, why, want) {
    stat.lastReason = code;
    fault(code);
    return {
      ok: false,
      reason: code,
      why: why,
      want: want == null ? '' : String(want),
      at: nowAt(),
      matched: [],
      byOwner: {},
      scanned: 0,
      withKey: 0,
      unjudged: 0,
      clean: false,
      truncated: false,
      hidden: 0
    };
  }

  /** 从一行的 evidence 里取出该键的所有取值（字符串或数组，只认一层）。 */
  function valuesOf(ev, keys) {
    if (!ev || typeof ev !== 'object') return [];
    const out = [];
    keys.forEach(function (k) {
      if (!(k in ev)) return;
      const v = ev[k];
      if (Array.isArray(v)) {
        v.forEach(function (x) {
          if (typeof x === 'string' || typeof x === 'number') out.push(String(x));
        });
      } else if (typeof v === 'string' || typeof v === 'number') {
        out.push(String(v));
      }
    });
    return out;
  }
  /** 这一行的 evidence 上有没有任何一个候选键（有就算「记了」）。 */
  function hasAnyKey(ev, keys) {
    if (!ev || typeof ev !== 'object') return false;
    for (let i = 0; i < keys.length; i++) if (keys[i] in ev) return true;
    return false;
  }

  /** 反查公共体：`keys` 决定查「人」还是查「地」。 */
  function trace(want, keys, opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || CAP)));
    const w = clean(want, 80);
    const target = norm(w);

    const ix = WA.threadIndex;
    if (!ix || typeof ix.build !== 'function') {
      return refuse('index-absent',
        '线轴索引未装载（engines/thread-index.js）—— 这不是「没有关联」，是这一面查不了', w);
    }
    let b = null;
    try { b = ix.build({ cap: 200 }); }
    catch (e) { return refuse('index-throw', '线轴索引抛错：' + clean(errOf(e), 120), w); }
    if (!b || b.ok !== true) {
      const code = clean(b && b.reason, 40) || 'index-unavailable';
      return refuse(code, '线轴索引没给出账（' + code + '）—— 没判，不是没有关联', w);
    }

    const rows = Array.isArray(b.lines) ? b.lines : [];
    const matched = [];
    const byOwner = {};
    let withKey = 0;

    rows.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      const ev = r.evidence;
      if (!hasAnyKey(ev, keys)) return;      // 这条线没记这一栏 —— 进「没记」，不是「无关」
      withKey++;
      const vs = valuesOf(ev, keys);
      let hit = false;
      for (let i = 0; i < vs.length; i++) {
        if (norm(vs[i]) === target) { hit = true; break; }
      }
      if (!hit) return;
      const ow = String(r.owner || '');
      byOwner[ow] = (byOwner[ow] || 0) + 1;
      matched.push({
        lineKey: clean(r.lineKey, 80),
        owner: ow,
        title: clean(r.title, 90),
        stage: clean(r.stage, 40),
        stageWord: clean(r.stageWord, 40),
        aware: clean(r.aware, 12)
      });
    });

    const shown = matched.slice(0, cap);
    stat.asks++;
    stat.matched += shown.length;
    stat.unjudged += Math.max(0, rows.length - withKey);
    stat.lastReason = shown.length ? 'ok' : (withKey ? 'no-match' : 'no-key');

    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      want: w,
      normalized: target,
      matched: shown,
      byOwner: byOwner,
      scanned: rows.length,
      withKey: withKey,
      unjudged: Math.max(0, rows.length - withKey),
      clean: shown.length === 0,
      truncated: matched.length > shown.length,
      hidden: Math.max(0, matched.length - shown.length)
    };
  }

  /**
   * 逐 owner 摊开「记了哪些关联键」—— 让缺口本身可见。
   * 这是本模块对玩家的真正交代：不是一串名单，而是一句「哪本账记了这一栏」。
   */
  function catalog() {
    const ix = WA.threadIndex;
    if (!ix || typeof ix.build !== 'function') {
      const r = refuse('index-absent',
        '线轴索引未装载（engines/thread-index.js）—— 这不是「没人记关联」，是这一面查不了');
      r.owners = [];
      r.personOwners = [];
      r.placeOwners = [];
      return r;
    }
    let b = null;
    try { b = ix.build({ cap: 200 }); }
    catch (e) {
      const r = refuse('index-throw', '线轴索引抛错：' + clean(errOf(e), 120));
      r.owners = [];
      r.personOwners = [];
      r.placeOwners = [];
      return r;
    }
    if (!b || b.ok !== true) {
      const code = clean(b && b.reason, 40) || 'index-unavailable';
      const r = refuse(code, '线轴索引没给出账（' + code + '）');
      r.owners = [];
      r.personOwners = [];
      r.placeOwners = [];
      return r;
    }
    const rows = Array.isArray(b.lines) ? b.lines : [];
    const owners = Array.isArray(ix.OWNERS) ? ix.OWNERS : [];
    const acc = {};
    rows.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      const ow = String(r.owner || '');
      if (!acc[ow]) acc[ow] = { owner: ow, rows: 0, personKey: 0, placeKey: 0, personSeen: {}, placeSeen: {} };
      const a = acc[ow];
      a.rows++;
      const ev = r.evidence;
      if (hasAnyKey(ev, PERSON_KEYS)) {
        a.personKey++;
        PERSON_KEYS.forEach(function (k) { if (ev && typeof ev === 'object' && (k in ev)) a.personSeen[k] = 1; });
      }
      if (hasAnyKey(ev, PLACE_KEYS)) {
        a.placeKey++;
        PLACE_KEYS.forEach(function (k) { if (ev && typeof ev === 'object' && (k in ev)) a.placeSeen[k] = 1; });
      }
    });
    const list = owners.concat(Object.keys(acc).filter(function (k) { return owners.indexOf(k) < 0; }))
      .filter(function (k, i, arr) { return arr.indexOf(k) === i; })
      .map(function (k) {
        const a = acc[k] || { owner: k, rows: 0, personKey: 0, placeKey: 0, personSeen: {}, placeSeen: {} };
        return {
          owner: k,
          rows: a.rows,
          personKey: a.personKey,
          placeKey: a.placeKey,
          personKeys: Object.keys(a.personSeen).sort(),
          placeKeys: Object.keys(a.placeSeen).sort()
        };
      });

    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      scanned: rows.length,
      owners: list,
      personOwners: list.filter(function (x) { return x.personKey > 0; }).map(function (x) { return x.owner; }),
      placeOwners: list.filter(function (x) { return x.placeKey > 0; }).map(function (x) { return x.owner; }),
      PERSON_KEYS: PERSON_KEYS.slice(),
      PLACE_KEYS: PLACE_KEYS.slice()
    };
  }

  function byPerson(name, opt) {
    const w = clean(name, 80);
    if (!w) return refuse('name-absent', '没给名字 —— 这不是「谁都不牵涉」，是这一问没有对象', w);
    return trace(w, PERSON_KEYS, opt);
  }
  function byPlace(place, opt) {
    const w = clean(place, 80);
    if (!w) return refuse('place-absent', '没给地点 —— 这不是「这里没有线」，是这一问没有对象', w);
    return trace(w, PLACE_KEYS, opt);
  }

  WA.threadTrace = {
    VERSION: VERSION,
    CAP: CAP,
    PERSON_KEYS: PERSON_KEYS.slice(),
    PLACE_KEYS: PLACE_KEYS.slice(),
    byPerson: byPerson,
    byPlace: byPlace,
    catalog: catalog,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-trace.js', { kind: 'engine', ver: VERSION });
  }
})();