#!/usr/bin/env node
// WorldAxis tests/v38-settings-live-v2652.js (v2.652.0) — 三块「本台设置」**真浏览器**验收
//
// 【它治的病】v2.652.0 给 eraRead / parallelDiff / transplantWrite 三个引擎补了「本台设置」区，
//   把玩家此前改不到的内容取舍（变更多少处截断、回声留几行）与风险取舍（是否需确认、
//   默认是否只对照）接到了控件上。
//   本轮的无头断言（v38-op16/17/18 的 S 段）全部跑在 tests/ui-dom.js 的 mini-DOM 上。
//   mini-DOM 能证明「handler 调到了 setSettings」，但证明不了**真浏览器里控件点得动**：
//   · `el.oninput` / `el.checked` / `el.value` 在真浏览器与替身里是两套语义；
//   · `<input type="range">` 在替身里只是个带 value 的普通节点，真实浏览器才有
//     min/max 截断与 input 事件时序；
//   · 真 `localStorage` 落盘与替身的内存对象不是同一件事（此前的设置链最常死在这一跳）。
//   本锁把这三件事放到真 Chromium 里验，**正路与负控制都验**。
//
// 【咬五件事】
//   A 源码面：三块设置区共用同一套派生点（canSet 门 / boundsOf 回退 / 单一写口）
//   B 真浏览器正路：控件在位 → 拖动只改屏上数字不写盘 → 保存真生效 → 成功样式 → 真落盘
//   C 负控制「写口拒收」：setSettings 返回 ok:false ⇒ 必须报失败、**不许打成功样式**，且真值不变
//   D 负控制「读写口缺席」：删掉 getSettings/setSettings 后重绘 ⇒ 写明入口缺口、不渲染假控件
//   E 降档如实：通道非 full 时不许装成通过（报 skipped 而非 pass）
//
// 【边界（如实登记）】
//   · 不验证排版/像素；· 不起 HTTP 服务，页面源码由磁盘喂（不覆盖 CDN 回退链）；
//   · 宿主仍是桩（`host: 'stub'`）——真 ST 里的入口可发现性属另一层验收，不在本锁内。
'use strict';
const fs = require('fs');
const path = require('path');
const live = require('./ui-live');
const BASE = path.join(__dirname, '..');

let pass = 0, fail = 0;
const skipped = [];
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
function skip(m) { skipped.push(m); console.log('  · 降档跳过：' + m); }

console.log('=== v38-settings-live-v2652: 三块「本台设置」真浏览器验收 ===');

const FILES = {
  era: 'ui/pages/era-block.js',
  xd: 'ui/pages/parallel-block.js',
  tw: 'ui/pages/transplant-block.js'
};
const SRC = {};
Object.keys(FILES).forEach(function (k) { SRC[k] = fs.readFileSync(path.join(BASE, FILES[k]), 'utf8'); });

// ── A 源码面：三块共用同一套派生点（不各写一份口径）────────────────────────
console.log('\n[A] 源码面：canSet 门 / boundsOf 回退 / 单一写口');
a(/function\s+canSet\s*\(\)/.test(SRC.era) && /function\s+canSet\s*\(\)/.test(SRC.xd) && /function\s+canSet\s*\(\)/.test(SRC.tw),
  'A1: 三块各有 canSet() 门（判定读写口是否在位，而不是假定在位）');
a(SRC.era.indexOf('settingsBus.boundsOf') >= 0 && SRC.xd.indexOf('settingsBus.boundsOf') >= 0
  && SRC.tw.indexOf('settingsBus.boundsOf') >= 0,
  'A2: 三块区间都取自 WA.settingsBus.boundsOf（界面能拖到的范围 == 引擎接受的契约）');
// boundsOf 的回退必须是「面板默认」而不是「任意值都收」：三块都要有 try/catch 兜底 + 显式 fb 实参。
function countOf(src, re) { return (src.match(re) || []).length; }
const BOUNDS_KEY = /boundsOf\(LS_KEY/g;
a(countOf(SRC.era, BOUNDS_KEY) >= 2 && countOf(SRC.xd, BOUNDS_KEY) >= 1 && countOf(SRC.tw, BOUNDS_KEY) >= 3,
  'A3: 每个数值控件的区间都走 boundsOf 显式取值（不是散落魔数）');
// 回退要有理由：三块的 boundsOf 内都得写明「不假装任意值都收」（三处同一口径，不各写一份）。
a(['era', 'xd', 'tw'].every(function (k) { return SRC[k].indexOf('不假装') >= 0; }),
  'A4: 三块读不到区间时都写明「不假装任意值都收」（回退有理由，不是静默）');
// 单一写口：三个块里 setSettings 只经保存按钮，拖动路径不许出现写口。
['era', 'xd', 'tw'].forEach(function (k) {
  const oninputBlock = (SRC[k].match(/el\.oninput\s*=\s*function[\s\S]{0,300}?\};/g) || []).join('\n');
  a(oninputBlock.length > 0 && oninputBlock.indexOf('setSettings') < 0,
    'A5-' + k + ': 拖动的 oninput 回调里**没有** setSettings（拖一下不算改设置）');
});
a(SRC.era.indexOf('wa-era-set-absent') >= 0 && SRC.xd.indexOf('wa-xd-set-absent') >= 0
  && SRC.tw.indexOf('wa-tw-set-absent') >= 0,
  'A6: 三块各有固定缺口 id（absent 行按 id 认，不靠文案）');

// ── 真浏览器段 ──────────────────────────────────────────────────────────
const PROBE = `(function(){
  const W = window.WorldAxis;
  const out = { ok: false, steps: [], control: {} };
  const g = function (id) { return document.getElementById(id); };
  const fire = function (el, ev) { el.dispatchEvent(new Event(ev, { bubbles: true })); };
  const hasOk = function (id) { return /wa-log-ok/.test((g(id) || {}).innerHTML || ''); };
  const hasErr = function (id) { return /wa-log-err/.test((g(id) || {}).innerHTML || ''); };
  const txt = function (id) { return ((g(id) || {}).textContent || '').slice(0, 200); };

  // ── B 正路：三块控件在位 → 拖动不写盘 → 保存真生效 → 成功样式 → 真落盘 ──
  W.ui.goPage('timeline');
  const eaMc = g('wa-era-set-maxchanged'), eaMp = g('wa-era-set-maxpaths'), eaSave = g('wa-era-set-save');
  out.steps.push({ n: 'era-present', v: !!(g('wa-era-set-enabled') && eaMc && eaMp && eaSave) });
  if (eaMc && eaSave) {
    const b = W.eraRead.getSettings().maxChanged;
    eaMc.value = '17'; fire(eaMc, 'input');
    const shown = g('wa-era-set-maxchangedv').textContent;
    out.steps.push({ n: 'era-drag-shows', v: String(shown) === '17' });
    out.steps.push({ n: 'era-drag-nowrite', v: W.eraRead.getSettings().maxChanged === b });
    eaSave.click();
    out.steps.push({ n: 'era-save-value', v: W.eraRead.getSettings().maxChanged === 17 });
    out.steps.push({ n: 'era-save-okstyle', v: hasOk('wa-era-set-out') && !hasErr('wa-era-set-out') });
    out.steps.push({ n: 'era-save-echo', v: txt('wa-era-set-out').indexOf('17') >= 0 });
  }

  W.ui.goPage('parallel');
  const xdRows = g('wa-xd-set-maxrows'), xdSave = g('wa-xd-set-save');
  out.steps.push({ n: 'xd-present', v: !!(xdRows && xdSave) });
  if (xdRows && xdSave) {
    const b = W.parallelDiff.getSettings().maxRows;
    xdRows.value = '21'; fire(xdRows, 'input');
    out.steps.push({ n: 'xd-drag-nowrite', v: W.parallelDiff.getSettings().maxRows === b });
    xdSave.click();
    out.steps.push({ n: 'xd-save-value', v: W.parallelDiff.getSettings().maxRows === 21 });
    out.steps.push({ n: 'xd-save-okstyle', v: hasOk('wa-xd-set-out') && !hasErr('wa-xd-set-out') });
  }

  W.ui.goPage('branchdiff');
  const twH = g('wa-tw-set-maxhistory'), twS = g('wa-tw-set-undostep'),
        twC = g('wa-tw-set-confirm'), twD = g('wa-tw-set-dryrun'), twSave = g('wa-tw-set-save');
  out.steps.push({ n: 'tw-present', v: !!(twH && twS && g('wa-tw-set-undowindow') && twC && twD && twSave) });
  if (twH && twSave) {
    const b = JSON.stringify(W.transplantWrite.getSettings());
    twH.value = '33'; fire(twH, 'input');
    twS.value = '9'; fire(twS, 'input');
    twC.checked = false; twD.checked = true;
    out.steps.push({ n: 'tw-drag-nowrite', v: JSON.stringify(W.transplantWrite.getSettings()) === b });
    twSave.click();
    const now = W.transplantWrite.getSettings();
    out.steps.push({ n: 'tw-save-nums', v: now.maxHistory === 33 && now.undoStep === 9 });
    out.steps.push({ n: 'tw-save-bools', v: now.requireConfirm === false && now.dryRunByDefault === true });
    out.steps.push({ n: 'tw-save-okstyle', v: hasOk('wa-tw-set-out') && !hasErr('wa-tw-set-out') });
    // 回执要念出**风险姿态**：两个布尔不能只写在设置里、不回到屏幕上。
    const t = txt('wa-tw-set-out');
    out.steps.push({ n: 'tw-receipt-posture', v: t.indexOf('未对照') >= 0 && t.indexOf('只对照') >= 0 });
  }

  // 真 localStorage 落盘（替身内存对象测不到这一跳）
  const KEY = { era: 'worldaxis_eraread_settings_v1', xd: 'worldaxis_paralleldiff_settings_v1', tw: 'worldaxis_transplantwrite_settings_v1' };
  const rd = function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const pe = rd(KEY.era), px = rd(KEY.xd), pt = rd(KEY.tw);
  out.steps.push({ n: 'persist-era', v: !!pe && pe.maxChanged === 17 });
  out.steps.push({ n: 'persist-xd', v: !!px && px.maxRows === 21 });
  out.steps.push({ n: 'persist-tw', v: !!pt && pt.maxHistory === 33 && pt.undoStep === 9 });

  // ── C 负控制「写口拒收」：必须报失败、不许打成功样式，且真值不变 ──
  W.ui.goPage('timeline');
  const keepSet = W.eraRead.setSettings;
  try {
    W.eraRead.setSettings = function () { return { ok: false, reason: 'stub-reject' }; };
    const s2 = g('wa-era-set-save');
    const before2 = JSON.stringify(W.eraRead.getSettings());
    s2.click();
    out.control.rejectNoOkStyle = !hasOk('wa-era-set-out');
    out.control.rejectErrStyle = hasErr('wa-era-set-out');
    out.control.rejectValueUnchanged = JSON.stringify(W.eraRead.getSettings()) === before2;
    out.control.rejectMentionsReason = txt('wa-era-set-out').indexOf('stub-reject') >= 0;
  } finally { W.eraRead.setSettings = keepSet; }

  // 写口**抛错**（不是返回 ok:false）：也必须落成失败样式，不许半绿
  W.ui.goPage('timeline');
  const keepSet2 = W.eraRead.setSettings;
  try {
    W.eraRead.setSettings = function () { throw new Error('boom-stub'); };
    g('wa-era-set-save').click();
    out.control.throwNoOkStyle = !hasOk('wa-era-set-out');
    out.control.throwErrStyle = hasErr('wa-era-set-out');
    out.control.throwMentionsMsg = txt('wa-era-set-out').indexOf('boom-stub') >= 0;
  } finally { W.eraRead.setSettings = keepSet2; }

  // ── D 负控制「读写口缺席」：重绘后必须写明入口缺口、不渲染假控件 ──
  const keepGet = W.eraRead.getSettings, keepSet3 = W.eraRead.setSettings;
  W.eraRead.getSettings = undefined;
  W.eraRead.setSettings = undefined;
  W.ui.goPage('timeline');
  out.control.absentShown = !!g('wa-era-set-absent');
  out.control.absentNoFakeSave = !g('wa-era-set-save');
  out.control.absentNoFakeSlider = !g('wa-era-set-maxchanged');
  out.control.absentWording = (function () { const t = txt('wa-era-set-absent'); return t.indexOf('暂不可用') >= 0 || t.indexOf('读设置失败') >= 0; })();
  W.eraRead.getSettings = keepGet;
  W.eraRead.setSettings = keepSet3;
  // 恢复：重绘一次，确认控件回来（否则本锁自己把面板留在缺口态）
  W.ui.goPage('timeline');
  out.control.restored = !!g('wa-era-set-save');

  out.ok = out.steps.every(function (s) { return s.v === true; });
  return out;
})()`;

(async function () {
  let r = null;
  try {
    r = await live.runLive({ skipClick: true, probeSource: PROBE });
  } catch (e) {
    fail++;
    console.log('  ✗ 通道抛出：' + String((e && e.message) || e));
    return;
  }
  console.log('\n[B] 真浏览器：tier=' + r.tier + (r.why ? '（' + r.why + '）' : ''));
  if (r.tier !== 'full') {
    // 降档必须**被看见**：不许静默放行成 pass（同 v2.103.0 的判据：缺依赖 ≠ 通过）。
    skip('实机通道为 ' + r.tier + ' —— B/C/D 三段真浏览器判据未执行');
    console.log('\nV38-SETTINGS-LIVE-V2652: skipped（tier=' + r.tier + '，真浏览器段未执行）');
    console.log('  通过 ' + pass + ' / 失败 ' + fail + ' / 跳过 ' + skipped.length);
    process.exitCode = 0; // 降档不是产品失败，但输出明确写 skipped，调用方按 skipped 认
    return;
  }
  if (r.probeError) { fail++; console.log('  ✗ 页内探针抛出：' + r.probeError); }
  if ((r.pageErrors || []).length) { fail++; console.log('  ✗ 页面错误：' + JSON.stringify(r.pageErrors.slice(0, 4))); }
  if ((r.failedLoad || []).length) { fail++; console.log('  ✗ 装载失败：' + JSON.stringify(r.failedLoad.slice(0, 4))); }

  const p = r.probe || {};
  const st = p.steps || [];
  a(st.length >= 14, 'B0: 探针跑满（' + st.length + ' 条步骤读数；少于此数说明中途退出）');
  st.forEach(function (s) { a(s.v === true, 'B/' + s.n); });

  const c = p.control || {};
  console.log('\n[C] 负控制 · 写口拒收');
  a(c.rejectErrStyle === true, 'C1: setSettings 返回 ok:false ⇒ 落成失败样式');
  a(c.rejectNoOkStyle === true, 'C2: 且**不打成功样式**（半绿比全红更坏）');
  a(c.rejectValueUnchanged === true, 'C3: 拒收后真实设置值一分没变');
  a(c.rejectMentionsReason === true, 'C4: 失败理由原样回显（玩家知道为什么没成）');
  a(c.throwErrStyle === true, 'C5: setSettings **抛错**同样落成失败样式');
  a(c.throwNoOkStyle === true, 'C6: 抛错时也不打成功样式');
  a(c.throwMentionsMsg === true, 'C7: 抛错消息原样回显（吞掉异常等于假绿）');

  console.log('\n[D] 负控制 · 读写口缺席');
  a(c.absentShown === true, 'D1: 读写口缺席 ⇒ 渲染固定缺口行');
  a(c.absentWording === true, 'D2: 缺口行写明这是「缺口」而不是「设置都合适」');
  a(c.absentNoFakeSave === true, 'D3: 缺席时不渲染保存按钮（不放假控件）');
  a(c.absentNoFakeSlider === true, 'D4: 缺席时不渲染滑块');
  a(c.restored === true, 'D5: 读写口回来后控件复原（本锁不把面板留在缺口态）');

  console.log('\n通过 ' + pass + ' / 失败 ' + fail + (skipped.length ? ' / 跳过 ' + skipped.length : ''));
  if (fail) { console.log('失败项见上方 ✗'); process.exitCode = 1; }
  else console.log('全部通过 ✓');
})().catch(function (e) { console.error(e.stack); process.exitCode = 1; });