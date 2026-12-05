/**
 * WorldAxis ui/pages/player-saves-page.js — 玩家存档管理员（v2.628.0，R313）
 *
 * ── 它治什么（现场量法）────────────────────────────────────────────
 *   `engines/checkpoints.js`（748 行）是「存档 ≠ 保存过 = 分支」这一面的唯一实现：
 *   有名字的槽位、父链、容量策略（手动满拒收 `slots-full` 而不是静默挤出）、
 *   版本迁移、导出/导入、分支计划。28 个导出里玩家真正会用的那几个：
 *   `save / list / read / restore / remove / stat`。
 *   但玩家面一次都够不到 —— `ui/journal.js` 里「存档」零命中，`ui/panel.js` 的那批控件
 *   属于开发者控制台（`#wa-par-*` 是 playerArchive 的作品归档，不是这台的槽位）。
 *   于是「我存过三档、能回到第二档」与「我什么都没有、回不去」在玩家眼里长得一样。
 *   与前四项同型：引擎建好了、开发者面能看、玩家面零入口。
 *
 * ── 本页做三件事，且只做这三件 ───────────────────────────────────────
 *   ① 看：`stat()` 的水位（手动档 X/上限 Y、还能存 Z、自动档 N 份）+ `list()` 的槽位表。
 *   ② 存：`save(name)` —— 名字从输入框取，交给引擎判（空名 `missing-fields`、
 *      满 `slots-full`、关着 `disabled`，全部原样念）。
 *   ③ 回到 / 删掉：`restore(id)` / `remove(id)` —— **两步确认**（见下）。
 *
 * ── 为什么恢复与删除要两步 ────────────────────────────────────────────
 *   这两件事都**不可逆**：restore 把当前世界换掉（`store.transact` 覆盖顶层），
 *   remove 把一份档从库里删掉（引擎的 `remove` 是唯一合法删除口，删了没有 undo）。
 *   手札是触屏、一列按钮挨着一列按钮，「点错一格」的代价是整个世界或一份存档。
 *   故：第一次点**只上膛**（`gate()` 返回 `arm`，按钮变红、toast 说清再点一次会怎样），
 *   第二次点才真调引擎。上膛状态挂在 DOM（`data-armed="1"`）而不是本页的闭包里 ——
 *   本页是纯函数，重绘即重置：**换了目标或重绘过就自动下膛**，不会「刚才点过一次删除，
 *   现在点另一格也直接删」。这条是承重的：闭包里记住「已确认」会让确认离开它针对的那一行。
 *
 * ── 五条硬契约（与前四页同规）──────────────────────────────────────────
 *   ① 渲染零写世界：page() 只调 `stat()` 与 `list()`（两个读口）。所有写都在
 *      `ui/journal.js` 的 onClick 分支里，本页不碰 `store`、不落盘、不改设置。
 *   ② 缺席即报缺口：checkpoints 不在场 ⇒ 点名 `engines/checkpoints.js`，
 *      绝不渲染成「还没有存档」。「没装载」与「库是空的」必须长得不一样。
 *   ③ esc/sec/empty 由 ui/journal.js 注入，不自带兜底（转义单一真源）。
 *   ④ 不猜语义：scope 只认引擎的 global/module/scene 三档，集合外原样回显；
 *      拒收码原样念（`slots-full` ≠ `disabled` ≠ `write-failed`，三种处置不同）。
 *   ⑤ 字面形态 `WA.checkpoints.list()` —— module-cycle-gate 的读面只认字面。
 *
 * ── 这一版刻意不做（如实登记，不是漏）──────────────────────────────────
 *   分支（branchPlan）、两档对比（compare）、导出/导入（exportOne/importOne）、
 *   迁移（migrate）四个口**不在本页**：
 *     · 分支要回答「另开一个键还是覆盖当前世界」，是选择题，得先有独立世界名输入；
 *     · 对比是两张表并列，手札的窄屏放不下；
 *     · 导出/导入在真宿主里要落文件或读剪贴板，本仓尚无「UI 拿文件」的既有通道；
 *     · 迁移是版本面的事，玩家不该手动触发。
 *   这四个口已在 `ui/panel.js` 有控件（开发者面），本页不重复，也不假装做了。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  const SCOPE_LABEL = { global: '整个世界', module: '单块', scene: '一场戏' };
  const MAX_NAME = 40;

  function scopeName(s) {
    const k = String(s == null ? '' : s);
    return SCOPE_LABEL[k] || k || '（未标范围）';
  }
  function stampText(at) {
    const n = Number(at);
    if (!isFinite(n) || n <= 0) return '';
    try {
      const d = new Date(n);
      const p2 = function (x) { return (x < 10 ? '0' : '') + x; };
      return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate())
        + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
    } catch (e) { return ''; }
  }
  /**
   * 两步确认的**唯一**判据（本页导出它，接线层照它走 —— 逻辑只许有一份）。
   * 返回 'run' 表示这一次点击可以真调引擎；'arm' 表示只上膛、不要动世界。
   */
  function gate(kind, armed) {
    // 只有「换掉当前世界」（restore）与「删掉一份档」（remove）是不可逆动作，才值得两步。
    // 存一档不覆盖任何既有东西（满了引擎拒收 slots-full，不挤掉最旧），多按一次只是多一份
    // 重复档，删掉即可 —— 在这里加确认是让玩家为一件可撤销的事白付一次点击。
    if (kind !== 'restore-save' && kind !== 'remove-save') return 'run';
    if (armed === true) return 'run';
    return 'arm';
  }
  function page(s, ctx) {
    ctx = ctx || {};
    if (typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<div class="wj-empty">存档这一页缺注入符号（esc / sec / empty 由 ui/journal.js 提供）'
        + ' —— 这是接线缺口，不是你没有存过档。</div>';
    }
    const esc = ctx.esc, sec = ctx.sec, empty = ctx.empty;
    // ② 引擎缺席 ⇒ 点名。绝不能渲染成「还没有存档」。
    if (!WA.checkpoints || typeof WA.checkpoints.list !== 'function' || typeof WA.checkpoints.save !== 'function') {
      return empty('存档这一页缺席（engines/checkpoints.js 未装载）—— 这不是你没有存过档，是接线缺口。');
    }
    // ── 水位（stat 是只读面；抛错不吞）──
    let st = null;
    try { st = (typeof WA.checkpoints.stat === 'function') ? WA.checkpoints.stat() : null; }
    catch (e) {
      return empty('存档水位读不出来（' + esc(String((e && (e.message || e)) || 'unknown'))
        + '）—— 这是读不出来，不是没有存档。');
    }
    // ── 槽位表 ──
    let ls = null;
    try { ls = WA.checkpoints.list(); }
    catch (e) {
      return empty('存档列表读取时抛错（' + esc(String((e && (e.message || e)) || 'unknown'))
        + '）—— 这是读不出来，不是没有存档。');
    }
    if (!ls || typeof ls !== 'object') {
      return empty('存档列表没有返回值 —— 这是读不出来，不是没有存档。');
    }
    const slots = Array.isArray(ls.slots) ? ls.slots : [];

    let html = '';
    // ── 水位行：三件事分开报（「满了」与「还剩几格」是两句不同的话）──
    if (st && typeof st === 'object') {
      const limit = Number(st.manualLimit || 0);
      const free = Number(st.manualFree || 0);
      const over = Number(st.manualOver || 0);
      html += '<p class="wj-hint">手动档 ' + esc(String(Number(st.manual || 0))) + (limit > 0 ? ' / ' + esc(String(limit)) : '')
        + (limit > 0 ? ('（还能存 ' + esc(String(free)) + ' 份）') : '')
        + (Number(st.autoSlotsUsed || 0) > 0 ? ' · 自动档 ' + esc(String(Number(st.autoSlotsUsed))) + ' 份' : '')
        + '。</p>';
      if (over > 0) {
        // 历史超额手动档（旧口径挤进来的、或玩家把上限改小了）：不静默清理，如实报。
        html += '<p class="wj-hint wj-hint-hot">有 ' + esc(String(over))
          + ' 份手动档超出上限（旧版遗留或上限被改小）—— 引擎不替你删，请自己决定删哪份。</p>';
      }
      if (st.libErr) {
        html += '<p class="wj-hint wj-hint-hot">存档库读取出错（' + esc(String(st.libErr))
          + '）—— 下面的表可能不是真相。</p>';
      }
    }
    // ls.ok === false 且带 err：库读不出来（与「库是空的」不同）
    if (ls.ok !== true && ls.err) {
      html += '<p class="wj-hint wj-hint-hot">存档库读不出来（' + esc(String(ls.err))
        + '）—— 这不是你没有存过档。</p>';
    }

    // ── 存一档：名字交给引擎判（本页不校验空名，引擎的 missing-fields 更准）──
    html += sec('存一档',
      '<div class="wj-field"><input class="wj-input" id="wj-sv-name" type="text" maxlength="' + MAX_NAME
      + '" placeholder="这一档叫什么（最多 ' + MAX_NAME + ' 字）" aria-label="存档名字"/>'
      + '<button type="button" class="wj-btn" data-wj="save-now">存</button></div>'
      + '<p class="wj-hint">存档写在独立库里（不在世界状态里）—— 恢复世界不会连带抹掉这份清单。</p>');

    // ── 槽位表 ──
    if (!slots.length) {
      // 空表**有两种**：库读得出来（真没存过）与库读不出来（不知道有没有）。
      // 后者落进「还没有存档」就是骗人 —— 玩家会以为自己没存过，去重存一份把证据盖掉。
      if (ls.ok !== true && ls.err) {
        html += sec('存档', empty('存档表读不出来（' + esc(String(ls.err))
          + '）—— 这不是你没有存过档，是这张表没拿到。'));
      } else {
        html += sec('存档', empty('还没有存档（库读得出来，是空的）。'));
      }
    } else {
      const rows = slots.map(function (x) {
        if (!x || typeof x !== 'object') return '';
        const id = x.id ? String(x.id) : '';
        const name = x.name ? String(x.name) : (id || '（无名档）');
        const meta = [];
        meta.push(scopeName(x.scope));
        if (x.label) meta.push(String(x.label));
        const ts = stampText(x.at);
        if (ts) meta.push(ts);
        if (x.root && x.root !== x.name) meta.push('源自「' + String(x.root) + '」');
        if (x.parent) meta.push('父档 ' + String(x.parent));
        if (x.note) meta.push(String(x.note));
        // 没有 id 的槽位无法恢复/删除（引擎按 id 操作）：按钮不给，如实说明。
        const btns = id
          ? (' <button type="button" class="wj-btn wj-btn-sm" data-wj="restore-save" data-id="' + esc(id) + '"'
            + ' aria-label="' + esc('恢复到：' + name) + '">恢复</button>'
            + ' <button type="button" class="wj-btn wj-btn-sm wj-btn-danger" data-wj="remove-save" data-id="' + esc(id) + '"'
            + ' aria-label="' + esc('删掉：' + name) + '">删掉</button>')
          : '';
        return '<li><b>' + esc(name) + '</b>'
          + (x.auto === true ? '<em class="wj-tag">自动</em>' : '')
          + '<span>' + esc(meta.join(' · ')) + '</span>'
          + (id ? '' : '<i>（这一档没有 id，本页动不了它）</i>')
          + btns + '</li>';
      }).join('');
      html += sec('存档（' + slots.length + '）', '<ul class="wj-list wj-saves">' + rows + '</ul>');
    }

    // ── 知会玩家：这一页不做什么 ──
    html += '<p class="wj-hint">恢复会换掉当前世界，删掉不可撤销 —— 两个都要点两次（第一次只上膛）。'
      + '分支 / 两档对比 / 导出导入 / 版本迁移不在这一页，在完整面板的存档区。</p>';
    return html;
  }
  // v2.644.0：把「哪一档」的取数口收回到**渲染方**。原先 ui/journal.js 自己
  //   querySelector('#wj-sv-name') 去读本页渲染的输入框 —— 跨文件取 DOM 在
  //   ui-wire-audit 眼里就是幽灵引用（引用面有、本文件渲染面没有）。谁渲染谁提供取数口，
  //   两边的账才对得上。
  function readName(root) {
    const f = root && root.querySelector ? root.querySelector('#wj-sv-name') : null;
    return f && typeof f.value === 'string' ? f.value.trim() : '';
  }
  WA.playerSavesPage = { VERSION: '2.628.0', page: page, gate: gate, readName: readName };
})();