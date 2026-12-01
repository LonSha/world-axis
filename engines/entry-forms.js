/** V33 EX9: schema-driven forms delegate to the existing business write APIs. */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const invoke = {
    'activity.settle': a => WA.activity.settle(a[0]),
    'collab.settle': a => WA.collab.settle(a[0]),
    'commission.advance': a => WA.commission.advance(a[0], a[1]),
    'commission.settle': a => WA.commission.settle(a[0]),
    'operations.settle': a => WA.operations.settle(a[0])
  };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // v2.620.0（V34 EX9）：表单面读 pushApiRegistry.FORMS（入口交付面），不读 ENTRIES ——
  //   后者是「真零调用死面裁决表」，有调用点的 api 必须出表（v11-push-api-coverage 的 C4）。
  //   invoke 表仍是白名单：FORMS 里出现 invoke 不认识的 api 时，这里自然筛掉（不空渲染半个表单）。
  const list = () => (WA.pushApiRegistry.FORMS || []).filter(e => own(invoke, e.api) && Array.isArray(e.fields) && e.fields.length);
  const messages = {
    'disabled': '请先启用对应机制。', 'not-found': '找不到对应记录，请核对编号。',
    'no-such-activity': '找不到该活动，请核对编号。', 'bad-task': '找不到该协作任务，请核对编号。',
    'activity-closed': '活动已关闭。', 'bad-phase': '当前阶段还不能结算。', 'not-due': '尚未到结算时间。',
    'already-settled': '这项委托已经结算。', 'not-active': '该记录已不在进行中。',
    'missing-fields': '记录缺少必要信息，请检查业务面板。'
  };
  function render(esc) {
    return '<details id="wa-desk-entry-forms" data-wa-entry-forms><summary>按编号推进或结算</summary>' + list().map(e =>
      '<form data-wa-entry="' + esc(e.api) + '"><fieldset><legend>' + esc(e.label) + '</legend>' +
      e.fields.map(label => '<label>' + esc(label) + ' <input class="wa-input" required maxlength="60"></label>').join(' ') +
      ' <button class="wa-btn" type="submit">提交</button> <output aria-live="polite"></output></fieldset></form>'
    ).join('') + '</details>';
  }
  const pending = new Set();
  function bind(root) {
    if (!root) return;
    root.querySelectorAll('form[data-wa-entry]').forEach(form => {
      const id = form.getAttribute('data-wa-entry');
      const entry = list().find(e => e.api === id);
      if (!entry) return;
      const button = form.querySelector('button');
      const out = form.querySelector('output');
      form.onsubmit = async event => {
        event.preventDefault();
        if (button.disabled) return;
        const args = Array.from(form.querySelectorAll('input'), input => input.value.trim());
        if (args.length !== entry.fields.length || args.some(x => !x || x.length > 60)) {
          out.textContent = '请填写全部字段，每项最多 60 字。'; return;
        }
        const key = JSON.stringify([WA.store && WA.store.chatId ? WA.store.chatId() : '', id, ...args]);
        if (pending.has(key)) { out.textContent = '编号 ' + args[0] + ' 正在处理。'; return; }
        pending.add(key);
        button.disabled = true;
        try {
          const r = await invoke[id](args);
          if (r && r.ok === true) { out.textContent = '编号 ' + args[0] + '：' + (r.already ? '该记录已处理，无需重复提交。' : '已提交：' + entry.label); return; }
          const code = String((r && (r.reason || r.refusal)) || 'unknown');
          const recovery = WA.rejectRecovery && WA.rejectRecovery.explain(code);
          const hint = own(messages, code) ? messages[code] : (recovery && recovery.action) || '请在对应业务面板核对编号、阶段和前置条件。';
          out.textContent = '编号 ' + args[0] + ' 未执行（' + code + '）：' + hint;
        } catch (e) { out.textContent = '编号 ' + args[0] + ' 调用异常，请先核对记录状态，再决定是否重试。'; }
        finally { pending.delete(key); button.disabled = false; }
      };
    });
  }
  WA.entryForms = { render: render, bind: bind };
  if (WA.registerModule) WA.registerModule('engines/entry-forms.js', { kind: 'engine', ver: '2.620.0' });
})();
