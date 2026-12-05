/**
 * WorldAxis engines/player-ledger.js (v2.630.0) — 玩家簿子的跨簿翻阅器
 *
 * ── 它治什么（现场量出来的缺口）──────────────────────────────────
 *   V35/V36 两批共 32 本玩家簿子（engines/player-*.js，9003 行）的数据面、
 *   持久面、写入面（ui/pages/player-entry-forms.js）全部到位。但产品面能读到的
 *   **只有「本有几条 + 最近三条」**：`overview-blocks.js` 的 v35PlayerBlock /
 *   v36PlayerBlock 走的是各簿自己的 `view()`，那个口的设计就是「总数 + 一句人话 + 最多三条」。
 *   于是玩家记到第 40 条以后，前 37 条**在界面上不存在**；而各簿早就有的 `remove(id)`
 *   全仓零调用（`dead-export-gate` 里的那批 `playerXxx:remove` 就是它）。
 *   本文件补的就是这一层：**跨簿逐条翻阅 + 逐条删除**。
 *
 * ── 为什么它是「聚合器」而不是「第二真源」────────────────────────
 *   ① 零 store 写：全文没有一次 transact，也不注册任何顶层键。
 *      删除不是本文件删的 —— 它把 `remove(id)` **转发**给该簿自己，落盘仍走那本的写路径。
 *   ② 零清单副本：册数、标签、批次一律从 `WA.playerDeck.books()` 取。
 *      在别处再写死一张 32 行清单，就是库里出现第二个「玩家面有几本簿子」的答案
 *      （v2.624.0 在 player-index 上已为这件事裁过一次，见该文件头）。
 *   ③ 零语义解析：只把各簿已经存下的字段搬过来、按 at 排序，不解读、不改写、不补默认值。
 *
 * ── 为什么下面要写 64 行「看起来重复」的字面表 ────────────────────
 *   `tests/module-cycle-gate.js` 的消费点只认 `WA.<ns>.<mem>` **字面**形态；
 *   写成 `WA[key].list()` 会被判成假消费点 —— 那 32 本簿子的 `remove` 就还是「死导出」，
 *   而 `dead-export-gate` 会照旧报红。这不是风格偏好，是那条门禁的实现口径。
 *   故 ACCESS 表逐本一行：加一本簿子 = 加一行；删一本 = 删一行 + deck 里删一行。
 *
 * ── 边界（五条，全部否定式）────────────────────────────────────────
 *   ① 不读世界侧：只碰 deck 清单里的簿子，不扫 store 顶层键（否则玩家面会混进世界的账）。
 *   ② 不猜字段：正文只认 text/content/what/note/body 这几个已存在的键，都没有 ⇒ 跳过该行
 *      （宁可不显示，也不拿 id 或时间戳冒充正文）。
 *   ③ 不改写读数：转发 `remove` 的回执**原样**返回（含它的 reason，如 no-such-todo），
 *      不翻译成人话 —— 改写了「删失败」就会像成功。
 *   ④ 缺席即缺席：deck 不在场 ⇒ `engine-absent`；某本读失败 ⇒ 进 `failed` 并如实报，
 *      不让一本手改过的旧档把整张台账变空。
 *   ⑤ 不注册设置面：本文件没有 __settingsRegs（阅读器不该再造一个开关面）；
 *      上限是常量，不做成可调，避免又一个「值存在、没人翻」的面。
 *
 * ── 归因码（面外，由 tests/player-ledger-v2624.js 逐条咬住）────────
 *   engine-absent / unknown-book / missing-id / bad-return / threw / read-failed / no-adapter
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.645.0';

  /** 单簿最多取多少条（各簿 list() 自己把 limit 夹在 1..200）。 */
  const PER_BOOK = 200;
  /** 一次返回多少条（超出的靠 total 告诉调用方「还有多少」）。 */
  const MAX_ROWS = 120;
  /** 正文候选键：只认各簿**已经写过**的名字，不含 id/at/round 这类元数据。 */
  const TEXT_KEYS = ['text', 'content', 'what', 'note', 'body'];
  /** 侧栏候选键：有条目携带时一并展示（不解读语义）。 */
  const EXTRA_KEYS = ['who', 'about', 'source', 'due', 'done', 'solved', 'pinned'];

  // ── 字面存取表（见文件头「为什么写 64 行」）────────────────────────
  //   每本两行：list(o) 与 remove(id)。playerKnowledge 是唯一形状不同的一本
  //   （它 v2.417.0 就交付了，不是 EXV36 项）：读走 view().rows，删走 forget({id})。
  const ACCESS = {
    playerNote: { list: function (o) { return WA.playerNote.list(o); }, remove: function (id) { return WA.playerNote.remove(id); } },
    playerTodo: { list: function (o) { return WA.playerTodo.list(o); }, remove: function (id) { return WA.playerTodo.remove(id); } },
    playerWish: { list: function (o) { return WA.playerWish.list(o); }, remove: function (id) { return WA.playerWish.remove(id); } },
    playerClue: { list: function (o) { return WA.playerClue.list(o); }, remove: function (id) { return WA.playerClue.remove(id); } },
    playerGrudge: { list: function (o) { return WA.playerGrudge.list(o); }, remove: function (id) { return WA.playerGrudge.remove(id); } },
    playerPraise: { list: function (o) { return WA.playerPraise.list(o); }, remove: function (id) { return WA.playerPraise.remove(id); } },
    playerQuestion: { list: function (o) { return WA.playerQuestion.list(o); }, remove: function (id) { return WA.playerQuestion.remove(id); } },
    playerOath: { list: function (o) { return WA.playerOath.list(o); }, remove: function (id) { return WA.playerOath.remove(id); } },
    playerGift: { list: function (o) { return WA.playerGift.list(o); }, remove: function (id) { return WA.playerGift.remove(id); } },
    playerDebt: { list: function (o) { return WA.playerDebt.list(o); }, remove: function (id) { return WA.playerDebt.remove(id); } },
    playerSecret: { list: function (o) { return WA.playerSecret.list(o); }, remove: function (id) { return WA.playerSecret.remove(id); } },
    playerRumorHeard: { list: function (o) { return WA.playerRumorHeard.list(o); }, remove: function (id) { return WA.playerRumorHeard.remove(id); } },
    playerMood: { list: function (o) { return WA.playerMood.list(o); }, remove: function (id) { return WA.playerMood.remove(id); } },
    playerGoal: { list: function (o) { return WA.playerGoal.list(o); }, remove: function (id) { return WA.playerGoal.remove(id); } },
    playerMapNote: { list: function (o) { return WA.playerMapNote.list(o); }, remove: function (id) { return WA.playerMapNote.remove(id); } },
    playerSupply: { list: function (o) { return WA.playerSupply.list(o); }, remove: function (id) { return WA.playerSupply.remove(id); } },
    playerSelfView: { list: function (o) { return WA.playerSelfView.list(o); }, remove: function (id) { return WA.playerSelfView.remove(id); } },
    playerUnknowns: { list: function (o) { return WA.playerUnknowns.list(o); }, remove: function (id) { return WA.playerUnknowns.remove(id); } },
    playerUnspoken: { list: function (o) { return WA.playerUnspoken.list(o); }, remove: function (id) { return WA.playerUnspoken.remove(id); } },
    playerStake: { list: function (o) { return WA.playerStake.list(o); }, remove: function (id) { return WA.playerStake.remove(id); } },
    playerLeakMap: { list: function (o) { return WA.playerLeakMap.list(o); }, remove: function (id) { return WA.playerLeakMap.remove(id); } },
    playerWindow: { list: function (o) { return WA.playerWindow.list(o); }, remove: function (id) { return WA.playerWindow.remove(id); } },
    playerLesson: { list: function (o) { return WA.playerLesson.list(o); }, remove: function (id) { return WA.playerLesson.remove(id); } },
    playerTaboo: { list: function (o) { return WA.playerTaboo.list(o); }, remove: function (id) { return WA.playerTaboo.remove(id); } },
    playerKeepsake: { list: function (o) { return WA.playerKeepsake.list(o); }, remove: function (id) { return WA.playerKeepsake.remove(id); } },
    playerSilence: { list: function (o) { return WA.playerSilence.list(o); }, remove: function (id) { return WA.playerSilence.remove(id); } },
    playerProvenance: { list: function (o) { return WA.playerProvenance.list(o); }, remove: function (id) { return WA.playerProvenance.remove(id); } },
    playerTwoTell: { list: function (o) { return WA.playerTwoTell.list(o); }, remove: function (id) { return WA.playerTwoTell.remove(id); } },
    playerHypo: { list: function (o) { return WA.playerHypo.list(o); }, remove: function (id) { return WA.playerHypo.remove(id); } },
    playerDeadline: { list: function (o) { return WA.playerDeadline.list(o); }, remove: function (id) { return WA.playerDeadline.remove(id); } },
    playerEcho: { list: function (o) { return WA.playerEcho.list(o); }, remove: function (id) { return WA.playerEcho.remove(id); } },
    // 了解账：形状不同的一本（无 list/remove）。view() 的 rows 与其余 31 本同形。
    playerKnowledge: {
      list: function (o) { return WA.playerKnowledge.view(o || {}); },
      remove: function (id) { return WA.playerKnowledge.forget({ id: id }); }
    }
  };

  /** 台面清单：**只从** playerDeck.books() 取。null = 台面不在场（不回退陈旧副本）。 */
  function bookList() {
    try {
      const d = WA.playerDeck;
      if (!d || typeof d.books !== 'function') return null;
      const b = d.books();
      return Array.isArray(b) ? b : null;
    } catch (e) { return null; }
  }

  /** 正文：只认已存在的文本键，都不在 ⇒ ''（调用方跳过该行，不拿 id/at 冒充）。 */
  function pickText(x) {
    for (let i = 0; i < TEXT_KEYS.length; i++) {
      const v = x[TEXT_KEYS[i]];
      if (typeof v === 'string' && v) return v;
    }
    return '';
  }

  /** 侧栏：条目自己带着的 who/about/source…，原样搬，不做类型判断之外的加工。 */
  function extraOf(x) {
    const out = {};
    for (let i = 0; i < EXTRA_KEYS.length; i++) {
      const k = EXTRA_KEYS[i];
      const v = x[k];
      if (v === undefined || v === null || v === '') continue;
      out[k] = (typeof v === 'number' || typeof v === 'boolean') ? v : String(v);
    }
    return out;
  }

  function byAtDesc(a, b) { return (b.at || 0) - (a.at || 0); }

  /**
   * 逐簿条数（只取 total，不取正文）：
   * 各簿 list() 的 total 是**过滤后**的总数，limit 只影响 rows，
   * 所以这里 list({limit:1}) 就能拿到准数，不必把 200 条正文拉出来只为数一下。
   */
  function stats() {
    const dk = bookList();
    if (!dk) return { ok: false, reason: 'engine-absent', rows: [], total: 0, filled: 0, empty: [] };
    const rows = [];
    const empty = [];
    let total = 0, filled = 0;
    dk.forEach(function (b) {
      const key = String((b && b.key) || '');
      const label = String((b && b.label) || key);
      const batch = String((b && b.batch) || '');
      const a = ACCESS[key];
      if (!a) { rows.push({ key: key, label: label, batch: batch, count: 0, reason: 'no-adapter' }); return; }
      let r;
      try { r = a.list({ limit: 1 }); } catch (e) { rows.push({ key: key, label: label, batch: batch, count: 0, reason: 'threw' }); return; }
      if (!r || r.ok === false) {
        rows.push({ key: key, label: label, batch: batch, count: 0, reason: String((r && r.reason) || 'read-failed') });
        return;
      }
      const n = Math.max(0, Number(r.total) || 0);
      total += n;
      if (n > 0) filled += 1; else empty.push(label);
      rows.push({ key: key, label: label, batch: batch, count: n, reason: '' });
    });
    return { ok: true, rows: rows, total: total, filled: filled, empty: empty };
  }

  /**
   * 跨簿逐条：把 32 本的条目合成一条时间线。
   * @param {object} [opt] `{ book, batch, limit, offset }`
   * @returns {{ok:boolean, reason?:string, rows:Array, total:number, failed:Array}}
   */
  function entries(opt) {
    const o = opt || {};
    const dk = bookList();
    if (!dk) return { ok: false, reason: 'engine-absent', rows: [], total: 0, failed: [] };
    const failed = [];
    const all = [];
    dk.forEach(function (b) {
      const key = String((b && b.key) || '');
      const batch = String((b && b.batch) || '');
      if (o.book && o.book !== key) return;
      if (o.batch && o.batch !== batch) return;
      const a = ACCESS[key];
      if (!a) { failed.push({ book: key, reason: 'no-adapter' }); return; }
      let r;
      try { r = a.list({ limit: PER_BOOK }); } catch (e) { failed.push({ book: key, reason: 'threw' }); return; }
      if (!r || r.ok === false) { failed.push({ book: key, reason: String((r && r.reason) || 'read-failed') }); return; }
      const list = Array.isArray(r.rows) ? r.rows : [];
      list.forEach(function (x) {
        if (!x) return;
        const text = pickText(x);
        if (!text) return;                  // 没正文 ⇒ 不显示（不用 id/at 冒充）
        all.push({
          book: key,
          label: String((b && b.label) || key),
          batch: batch,
          id: String(x.id || ''),
          at: Number(x.at) || 0,
          text: text,
          extra: extraOf(x)
        });
      });
    });
    all.sort(byAtDesc);
    const total = all.length;
    const cap = Math.max(1, Math.min(MAX_ROWS, Number(o.limit) || MAX_ROWS));
    const from = Math.max(0, Number(o.offset) || 0);
    return { ok: true, rows: all.slice(from, from + cap), total: total, failed: failed };
  }

  /**
   * 删一条：**转发**给该簿自己的 remove（落盘走它的写路径，本文件不碰 store）。
   * 回执原样返回，含它自己的 reason（如 no-such-todo）——不改写成人话。
   */
  function remove(book, id) {
    const key = String(book || '');
    const a = ACCESS[key];
    if (!a) return { ok: false, reason: 'unknown-book', book: key, id: String(id || '') };
    if (!id) return { ok: false, reason: 'missing-id', book: key, id: '' };
    let r;
    try { r = a.remove(String(id)); } catch (e) { return { ok: false, reason: 'threw', book: key, id: String(id) }; }
    if (!r || typeof r !== 'object') return { ok: false, reason: 'bad-return', book: key, id: String(id) };
    const out = { book: key, id: String(id) };
    Object.keys(r).forEach(function (k) { out[k] = r[k]; });
    return out;
  }

  WA.playerLedger = {
    VERSION: VERSION,
    stats: stats,
    entries: entries,
    remove: remove
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/player-ledger.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/player-ledger 已加载（' + VERSION + '）');
})();