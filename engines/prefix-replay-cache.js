/**
 * WorldAxis engines/prefix-replay-cache.js (v2.665.0) — R366-6 前缀重放缓存
 *
 * ── 它治什么（缺口，开工前先看现场）──────────────────────────
 *   每一轮结算都要把**整段历史**重新解析一遍：500 楼之后，每轮多算 500 次，
 *   而其中 499 次的结果与上一轮逐字相同。`perf-baseline` 只观测耗时，不提供复用。
 *   缝合来源 LATENT v1.6.0-alpha.7 的 `scan(rows, prefix)` 口径：
 *   只重算新增楼层，旧楼层结果缓存复用；缓存**有界**（768 条 / 2MB 级）。
 *
 * ── 机制（一句说完）────────────────────────────────────
 *   `scan(cache, rows, parse)` 从头比对缓存键（序号 + 角色 + 逐字内容哈希）：
 *     第一个未命中的楼层之前全部复用；从它开始**全部重算**，并把后面所有旧缓存作废。
 *   这样「改了第 3 楼」不会让第 10 楼继续用「旧第 3 楼」算出来的派生状态（前缀一致性）。
 *   缓存有界：条目数与缓存字节数双上限，超出按插入顺序挤掉最旧。
 *
 * ── 否定式边界（每条都有判据咬）──────────────────────────
 *   ① **缓存不是真源**：命中只跳过 parse，不改变结果；结果对象原样返回。
 *   ② **前缀变了就作废**：第 i 楼内容/角色变化 ⇒ i 之后一律重算（负控制：只改中间一楼，
 *      前半复用数必须正好等于 i）。
 *   ③ **有界**：条目数 ≤ cap、缓存字节 ≤ charCap；行数变短时越界条目被清掉。
 *   ④ **没有 parser 不假装跑过**：返回 ok:false / reason:'no-parser'，不改缓存。
 *   ⑤ 不落盘、不读时钟、不掷骰：缓存是调用方持有的内存对象。
 *
 * ── 导出面 ──────────────────────────────────────────
 *   VERSION / CAP / CHAR_CAP / trim / create / keyOf / scan / invalidateFrom / stat
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.668.0';
  const CAP = 768, CHAR_CAP = 2000000, BOX_CAP = 200;

  function trim(items) {
    const ks = Object.keys(items || {});
    if (ks.length <= BOX_CAP) return 0;
    const sorted = ks.map(function (k) {
      const it = items[k] || {};
      return { k: k, at: (typeof it.at === 'number' ? it.at : 0) };
    }).sort(function (a, b) { return a.at - b.at; });
    const drop = sorted.slice(0, ks.length - BOX_CAP);
    for (let i = 0; i < drop.length; i++) delete items[drop[i].k];
    return drop.length;
  }

  /** FNV-1a 32 位。只用于缓存键，不用于任何「决策随机」。 */
  function hash(s) {
    let h = 0x811c9dc5;
    const t = String(s == null ? '' : s);
    for (let i = 0; i < t.length; i++) {
      h ^= t.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
  }
  function bodyOf(row) {
    if (!row || typeof row !== 'object') return '';
    if (row.message != null) return String(row.message);
    if (row.mes != null) return String(row.mes);
    return '';
  }
  function keyOf(row, index) {
    const role = row && row.role != null ? String(row.role) : '';
    return index + '@' + hash(role + '\u0001' + bodyOf(row));
  }

  function create(opts) {
    opts = opts || {};
    return {
      v: 1,
      entries: new Map(),
      chars: 0,
      cap: typeof opts.cap === 'number' && opts.cap > 0 ? opts.cap : CAP,
      charCap: typeof opts.charCap === 'number' && opts.charCap > 0 ? opts.charCap : CHAR_CAP,
      hits: 0, misses: 0, invalidated: 0
    };
  }

  function sizeOf(result) {
    try { return JSON.stringify(result == null ? null : result).length; }
    catch (e) { return String(result).length; }
  }
  function prune(cache) {
    while (cache.entries.size > cache.cap || cache.chars > cache.charCap) {
      const first = cache.entries.keys().next();
      if (first.done) break;
      const old = cache.entries.get(first.value);
      cache.chars -= (old && old.chars) || 0;
      cache.entries.delete(first.value);
      if (cache.chars < 0) cache.chars = 0;
    }
  }
  function put(cache, entry) {
    if (cache.entries.has(entry.key)) {
      const old = cache.entries.get(entry.key);
      cache.chars -= (old && old.chars) || 0;
      cache.entries.delete(entry.key);
    }
    cache.entries.set(entry.key, entry);
    cache.chars += entry.chars;
    prune(cache);
  }
  /** 作废 index >= from 的条目，返回条数。 */
  function invalidateFrom(cache, from) {
    if (!cache || !(cache.entries instanceof Map)) return 0;
    let n = 0;
    cache.entries.forEach(function (e, k) {
      if (e && e.index >= from) {
        cache.chars -= e.chars || 0;
        cache.entries.delete(k);
        n++;
      }
    });
    if (cache.chars < 0) cache.chars = 0;
    return n;
  }

  function statsOf(cache) {
    return {
      size: cache.entries.size, chars: cache.chars,
      cap: cache.cap, charCap: cache.charCap,
      hits: cache.hits, misses: cache.misses, invalidated: cache.invalidated
    };
  }

  function scan(cache, rows, parse) {
    if (!cache || !(cache.entries instanceof Map)) {
      return { ok: false, reason: 'no-cache', results: [], reused: 0, computed: 0, stats: null };
    }
    if (typeof parse !== 'function') {
      return { ok: false, reason: 'no-parser', results: [], reused: 0, computed: 0, stats: statsOf(cache) };
    }
    const list = Array.isArray(rows) ? rows : [];
    let firstMiss = -1;
    for (let i = 0; i < list.length; i++) {
      if (!cache.entries.has(keyOf(list[i], i))) { firstMiss = i; break; }
    }
    // 改动点之后全部作废；行数变短时越界条目也作废。
    let invalidated = 0;
    // 注意是 firstMiss 本身：那一楼可能还有**旧键**的缓存（内容改了 ⇒ 键变了），
    // 只清 firstMiss+1 会把它留成永不可达的垃圾条目（实测：改第 1 楼后 size 变 6）。
    if (firstMiss >= 0) invalidated += invalidateFrom(cache, firstMiss);
    invalidated += invalidateFrom(cache, list.length);
    cache.invalidated += invalidated;

    const results = [];
    let reused = 0, computed = 0;
    for (let i = 0; i < list.length; i++) {
      const key = keyOf(list[i], i);
      const hit = cache.entries.get(key);
      if (hit && (firstMiss < 0 || i < firstMiss)) {
        cache.hits += 1;
        reused += 1;
        results.push(hit.result);
        continue;
      }
      cache.misses += 1;
      computed += 1;
      const result = parse(list[i], i);
      put(cache, { key: key, index: i, chars: sizeOf(result), result: result });
      results.push(result);
    }
    return {
      ok: true, results: results, reused: reused, computed: computed,
      invalidated: invalidated, stats: statsOf(cache)
    };
  }

  function stat(cache) {
    if (!cache || !(cache.entries instanceof Map)) return { ok: false, reason: 'no-cache' };
    return Object.assign({ ok: true, ns: 'prefixReplayCache', version: VERSION }, statsOf(cache));
  }

  WA.prefixReplayCache = {
    VERSION: VERSION, CAP: CAP, CHAR_CAP: CHAR_CAP,
    trim: trim, create: create, keyOf: keyOf, scan: scan,
    invalidateFrom: invalidateFrom, stat: stat
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/prefix-replay-cache.js', { kind: 'engine', ver: VERSION });
  }
})();