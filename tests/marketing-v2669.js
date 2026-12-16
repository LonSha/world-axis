#!/usr/bin/env node
/**
 * WorldAxis tests/marketing-v2669.js — R367 营销层三件的锁（v2.665.0）
 *
 * 为什么这三件需要锁：它们是**给玩家看的第一屏**，坏法都很隐蔽 ——
 *   ① 一键开始卡：文案里少一步、或多出一个「点了没反应」的按钮，玩家第一晚就走了；
 *   ② 纯正则渲染条：正则与示例文本脱钩（改了示例没改正则），复制出去的人得到一条**空白**状态条；
 *   ③ 三段式错误文案：任何一句报错只要少「怎么办」，玩家就只能来问你。
 *
 * 判据口径（全部可执行，不靠目测）：
 *   A startCard：三步齐全 + 开场句可直接发（不带「请填入」这类占位）。
 *   B regexBar：**用真正则去 match 真示例**，三组捕获必须都非空（这是它与示例不脱钩的唯一证明）。
 *   C errorCopy：已知码走文案表、未知码**也**给三段（「没有原因」不是允许的答案）。
 *   D marketingBlock：概览页只接这一个口，两段都必须真在里面；异常时回空串（缺席好于假值）。
 *
 * 运行：node tests/marketing-v2669.js
 */
'use strict';
const path = require('path');
const fs = require('fs');
const sync = require(path.join(__dirname, 'ui-gate-sync.js'));
const WA = sync.fresh().WA;
const BASE = path.join(__dirname, '..');
const MAIN = fs.readFileSync(path.join(BASE, 'ui/pages/overview-main.js'), 'utf8');
const BLOCKS = fs.readFileSync(path.join(BASE, 'ui/pages/overview-blocks.js'), 'utf8');
let pass = 0, fail = 0;
function A(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' —— ' + extra : '')); }
}
const B = WA.panelOverviewBlocks;

// ══════════════════════════════════════════════════════════
// A. 一键开始卡
// ══════════════════════════════════════════════════════════
console.log('A. 一键开始卡');
(function () {
  A(!!B && typeof B.startCard === 'function', 'A1 导出面：startCard 在');
  const html = B.startCard();
  A(html.indexOf('三步开始') >= 0, 'A2 卡上有「三步开始」');
  A(html.indexOf('选一个世界') >= 0 && html.indexOf('把下面这句发出去') >= 0 && html.indexOf('以后照常说话') >= 0,
    'A3 三步齐全（选世界 / 发一句 / 照常说）');
  const opener = (html.match(/<pre[^>]*>([^<]*)<\/pre>/) || [])[1] || '';
  A(opener.indexOf('【开局】') === 0 && opener.indexOf('请填入') < 0 && opener.indexOf('___') < 0,
    'A4 开场句可直接发出去（无占位符，不用玩家改）');
  A(html.indexOf('<script') < 0, 'A5 卡片里没有任何脚本（它只是一段 HTML 字符串）');
})();

// ══════════════════════════════════════════════════════════
// B. 纯正则渲染条
// ══════════════════════════════════════════════════════════
console.log('B. 纯正则渲染条');
(function () {
  A(!!B && typeof B.regexBar === 'function', 'B1 导出面：regexBar 在');
  const rb = B.regexBar();
  A(typeof rb.findRegex === 'string' && rb.findRegex.length > 0 && typeof rb.replaceString === 'string',
    'B2 给得出查找式与替换式（玩家要复制两段）');
  const re = new RegExp(rb.findRegex);
  const m = re.exec(rb.sample);
  A(!!m && m.length === 4 && m[1] && m[2] && m[3], 'B3 **真正则 match 真示例**：三组捕获都非空（防「示例改了正则没改」）');
  A(rb.replaceString.indexOf('$1') >= 0 && rb.replaceString.indexOf('$2') >= 0 && rb.replaceString.indexOf('$3') >= 0,
    'B4 替换式用了 $1/$2/$3（否则状态条会显示成空壳）');
  A(rb.replaceString.indexOf('<script') < 0 && rb.findRegex.indexOf('<script') < 0,
    'B5 替换式里没有脚本（纯正则渲染，不依赖 JS）');
  // 负控制：对一段不相干文本，正则必须**不匹配**（否则它会吃掉正文）
  A(!new RegExp(rb.findRegex).test('夜里下起了雨，没有人说话。'), 'B6 负控制：普通正文不被匹配（不吃正文）');
})();

// ══════════════════════════════════════════════════════════
// C. 三段式错误文案
// ══════════════════════════════════════════════════════════
console.log('C. 三段式错误文案');
(function () {
  A(!!B && typeof B.errorCopy === 'function', 'C1 导出面：errorCopy 在');
  const known = B.errorCopy('no-store');
  A(known.what === '世界存档还没建' && !!known.why && !!known.how, 'C2 已知码：三段都有（what / why / how）');
  A(known.text.split('\n').length === 3 && known.text.indexOf('发生了什么：') === 0,
    'C3 text 恰好三行，第一行以「发生了什么：」开头');
  A(known.text.indexOf('为什么：') > 0 && known.text.indexOf('怎么办：') > 0, 'C4 text 里三段标签齐全');
  const unknown = B.errorCopy({ code: 'some-brand-new-code' });
  A(!!unknown.what && !!unknown.why && !!unknown.how, 'C5 未知码**也给三段**（「没有原因」不是允许的答案）');
  A(unknown.text.indexOf('some-brand-new-code') >= 0, 'C6 未知码把码写进文案（可复制给开发者）');
  const custom = B.errorCopy({ code: 'x', what: 'W', why: 'Y', how: 'H' });
  A(custom.what === 'W' && custom.why === 'Y' && custom.how === 'H', 'C7 调用方给了三段就尊重它（不覆盖现场说法）');
  A(B.errorCopy(null).text.split('\n').length === 3, 'C8 负控制：null 也不抛，仍是三段');
})();

// ══════════════════════════════════════════════════════════
// D. 概览页唯一入口
// ══════════════════════════════════════════════════════════
console.log('D. 概览页唯一入口');
(function () {
  A(!!B && typeof B.marketingBlock === 'function', 'D1 导出面：marketingBlock 在（概览页只接这一个口）');
  const blk = B.marketingBlock();
  A(blk.indexOf('三步开始') >= 0 && blk.indexOf('纯正则状态条') >= 0, 'D2 一块里两段都在（开始卡 + 状态条）');
  A(blk.indexOf('wa-fold') >= 0, 'D3 用既有 foldCard 壳（与概览页其余块同一个折叠样式）');
  A(/panelOverviewBlocks && typeof WA\.panelOverviewBlocks\.marketingBlock === 'function'/.test(MAIN),
    'D4 overview-main 真的在调它（不在概览页出现 = 玩家看不到）');
  A(/startCard: startCard, regexBar: regexBar, errorCopy: errorCopy, marketingBlock: marketingBlock,/.test(BLOCKS),
    'D5 四个出口都在 API 表里（不是只写函数不暴露）');
  A(/ver: '2\.666\.0'/.test(BLOCKS), 'D6 概览块版本标到 2.666.0（与本次交付同代）');
})();

console.log('\n' + (fail ? '失败 ' + fail : '全部通过') + ' / ' + (pass + fail) + ' 项');
console.log('MARKETING-V2669: ' + (fail ? 'fail' : 'pass') + ' (' + pass + ')');
process.exitCode = fail ? 1 : 0;