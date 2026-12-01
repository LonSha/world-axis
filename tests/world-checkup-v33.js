'use strict';
// V33 EX4 —— 世界体检：四项读数（存档体积 / 注入源产出 / 空产出台数 / 最近错误码）
//   与各源模块现场值一致，不另算一份；每项一句可执行建议并带来源；读口零写入；源缺席如实报。
//   单独跑：node tests/world-checkup-v33.js
process.chdir(require('path').join(__dirname, '..'));
require('./mock.js');
const W = require('./ui-gate-sync.js').fresh().WA;
W.store.init();
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) pass++; else { fail++; console.log('  FAIL ' + name + (extra ? '  <' + extra + '>' : '')); }
}
const C = W.worldCheckup;
ok('worldCheckup 已装载', !!C && typeof C.build === 'function');
const item = (r, k) => r.items.filter(i => i.key === k)[0];

// ── A. 读口零写入
let tx = 0; const orig = W.store.transact;
W.store.transact = function () { tx++; return orig.apply(this, arguments); };
const s0 = JSON.stringify(W.store.get());
let r = C.build();
W.store.transact = orig;
ok('A1 build 不开事务', tx === 0, 'tx=' + tx);
ok('A2 build 不改存档', JSON.stringify(W.store.get()) === s0);
ok('A3 四项齐全且顺序固定', r.items.map(i => i.key).join(',') === 'save,inject,empty,codes');
ok('A4 每项都有建议与来源', r.items.every(i => typeof i.advice === 'string' && i.advice.length > 0 && (i.adviceFrom || i.from)));

// ── B. 存档体积 = saveHealth.build 现场值
const sh = W.saveHealth.build();
const sv = item(r, 'save');
ok('B1 bytes 与 saveHealth 一致', sv.value.bytes === sh.bytes, sv.value.bytes + ' vs ' + sh.bytes);
ok('B2 text 原样取 saveHealth.line', sv.text === sh.line);
ok('B3 建议取 saveHealth 第一条 advice（带 from）', !sh.advice.length || (sv.advice === sh.advice[0].text && sv.adviceFrom === sh.advice[0].from));

// ── C. 注入源产出 = roundCost.build 现场值
ok('C1 没注入过时如实报 no-reading（不报 0）', item(r, 'inject').state === 'no-reading' && item(r, 'inject').value.used === null);
W.store.transact(d => { d.lastInjection = { at: 1, injected: true, len: 900, sources: ['world', 'memory', 'pulse'], mainCount: 3, round: 4, budget: { used: 300, cap: 2400, cost: 3 } }; });
r = C.build();
const rc = W.roundCost.build();
const iv = item(r, 'inject');
ok('C2 used / cap / chars 与 roundCost 一致', iv.value.used === rc.used && iv.value.cap === rc.cap && iv.value.chars === rc.chars, JSON.stringify(iv.value));
ok('C3 本轮在册源原样搬运', JSON.stringify(iv.value.served) === JSON.stringify(rc.served) && iv.value.servedCount === 3);
ok('C4 text 原样取 roundCost.line', iv.text === rc.line);

// ── D. 空产出台数 = narrowConsumers.board 档位计数
const bd = W.narrowConsumers.board();
const ev = item(r, 'empty');
ok('D1 在册台数一致', ev.value.total === bd.rows.length);
ok('D2 空产出 = 非 runtime 台数', ev.value.empty === bd.rows.filter(x => x.kind !== 'runtime').length);
ok('D3 runtime-empty 的台被点名', ev.value.waiting.length === bd.rows.filter(x => x.kind === 'runtime-empty').length);
ok('D4 静态词表单列（说明它本来就不产出）', ev.text.indexOf('静态词表 ' + bd.rows.filter(x => x.kind === 'static').length) >= 0);

// ── E. 最近错误码 = worldHealth 阻塞栏的码；建议走 rejectRecovery.explain
const bl = W.worldHealth.summary().bars.blocked;
const codesWH = [];
bl.rows.forEach(x => (x.codes || []).forEach(k => { if (codesWH.indexOf(k.code) < 0) codesWH.push(k.code); }));
const cv = item(r, 'codes');
ok('E1 健康中心阻塞栏的码都进了体检', codesWH.every(c => cv.value.codes.some(x => x.code === c) || cv.value.capped), JSON.stringify(codesWH));
ok('E2 每个码的动作逐字取 rejectRecovery.explain', cv.value.codes.every(x => x.action === (W.rejectRecovery.explain(x.code).action || null)));
ok('E3 有码时建议点名第一个码', !cv.value.codes.length || cv.advice.indexOf(cv.value.codes[0].code) >= 0);

// ── F. 源缺席如实报，不填 0
const keep = W.saveHealth;
delete W.saveHealth;
r = C.build();
W.saveHealth = keep;
ok('F1 saveHealth 缺席 ⇒ state=absent', item(r, 'save').state === 'absent' && item(r, 'save').value === null);
ok('F2 absent 清单点名', r.absent.indexOf('save') >= 0);
const keepRC = W.roundCost.build;
W.roundCost.build = function () { throw new Error('boom'); };
r = C.build();
W.roundCost.build = keepRC;
ok('F3 源抛错 ⇒ state=fault 且带报错', item(r, 'inject').state === 'fault' && item(r, 'inject').text.indexOf('boom') >= 0);

// ── G. 玩家面：健康页顶部有世界体检卡，读的就是 build()
const panelSrc = require('fs').readFileSync('ui/panel.js', 'utf8');
const m = panelSrc.match(/function renderHealth\(\) \{[\s\S]*?return `\s*\$\{worldCheckupCard\(\)\}/);
ok('G1 健康页首段是世界体检卡', !!m);
ok('G2 健康页体检卡转发 worldCheckup.card', /function worldCheckupCard\(\)[\s\S]{0,400}WA\.worldCheckup\.card\(\)/.test(panelSrc));
ok('G3 模块缺席时卡片报读数缺口', panelSrc.indexOf('data-wa-checkup="absent"') >= 0);
// 卡片 HTML 转义：给一个带尖括号的码，卡片里不出现裸标签
const keepWH = W.worldHealth.summary;
W.worldHealth.summary = function () { return { bars: { blocked: { rows: [{ module: 'x', codes: [{ code: '<img src=x>', count: 1 }] }] } } }; };
const htmlR = C.build();
const html = C.card();
W.worldHealth.summary = keepWH;
ok('G4 构造的怪码进入读数', item(htmlR, 'codes').value.codes.some(x => x.code === '<img src=x>'));
ok('G5 卡片里怪码被转义（无裸 <img）', html.indexOf('<img') < 0 && html.indexOf('&lt;img src=x&gt;') >= 0);
ok('G6 卡片四项各一个 data-wa-checkup-key', ['save', 'inject', 'empty', 'codes'].every(k => html.indexOf('data-wa-checkup-key="' + k + '"') >= 0));
ok('G7 卡片里的存档体积句与 saveHealth.line 一致', html.indexOf(C.card === null ? '' : String(W.saveHealth.build().line).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')) >= 0);

// ── H. V34 EX8：每格给「去哪看」，跳转只走 WA.ui.goPage，不改设置
const rX = C.build();
const goOf = k => (rX.items.find(x => x.key === k) || {}).go;
ok('H1 存档体积 → 设置页', goOf('save') === 'settings');
ok('H2 单轮成本 → 设置页', goOf('inject') === 'settings');
ok('H3 空产出台 → 工具页（窄消费台在那）', goOf('empty') === 'tools');
ok('H4 错误码 → 日志页', goOf('codes') === 'logs');
ok('H5 卡片按格渲染跳转按钮', (C.card().match(/data-wa-checkup-go="[a-z]+"/g) || []).length === 4);
ok('H6 绑定走 WA.ui.goPage（切页单一入口）', /data-wa-checkup-go[\s\S]{0,220}WA\.ui\.goPage\(page\)/.test(panelSrc));
const mGo = panelSrc.match(/panelEl\.querySelectorAll\('\[data-wa-checkup-go\]'\)[\s\S]*?\n\s{2,6}\}\);/);
const settingsSrc = mGo ? mGo[0] : '';
ok('H7 跳转段不写设置（无 setSettings / transact）', settingsSrc.length > 0 && !/setSettings|transact/.test(settingsSrc));

console.log('[world-checkup-v33] pass=' + pass + ' fail=' + fail);
if (fail) process.exitCode = 1;