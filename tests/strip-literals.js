'use strict';
/**
 * tests/strip-literals.js — 「去注释 + 抹字符串内容」的**单一实现**（v2.654.0 收口抽出）。
 *
 * ── 为什么要有这个文件 ────────────────────────────────────────────────
 *   V11 的两把锁（`v11-push-api-registry.js` / `v11-push-api-coverage.js`）各自带了一份
 *   逐字符剥离器，两处**同形同 bug**：模板串里的 `${ … }` 会嵌套引号与反引号，naive 扫描
 *   会被带偏、误开一个字符串，然后吞掉剩下的整个文件。实测 `ui/panel.js`：
 *   1164153 → 120997 字符（丢掉 90%），于是 panel.js 里那几处真调用
 *   （`WA.threadSettle.settle(` / `WA.world.tick(` / `WA.life.tick(` …）**从来没被看见**。
 *
 *   后果不是「少报一个红」，而是两把锁各自给出**互相矛盾**的现场读数：
 *   一把说「threadSettle.settle 真零调用」，另一把（修好后）说「它有调用点」。
 *   一份逻辑两处拷贝 = 两个真源，所以收口时抽成这一个模块，两把锁都 require 它。
 *
 * ── 口径（与 tests/test-surface-gate.js 的 stripComments 同一个状态机）──
 *   code / line / block / sq / dq / tpl 六态；模板串里遇 `${` 压栈回 code、
 *   遇配平的 `}` 弹回 tpl；字符串与模板串的**内容**抹空、引号与换行保留
 *   （行号与括号位置不变）。正则字面量用「前一非空字符是否在 CONT 里」判定，
 *   与 stripComments 逐字同源。
 *
 * ── 它**不**做什么 ─────────────────────────────────────────────────
 *   不判语义、不改写代码、不落盘。只把一个源码字符串变成「注释与字符串都不在场」的形态。
 */

function stripLiterals(s) {
  let out = '';
  let i = 0;
  const n = s.length;
  const CONT = '(),=:[!&|?{};+-*%<>~^/\n \t';
  let st = 'code';
  const stack = [];
  let brace = 0;
  const prevCh = function () {
    for (let j = out.length - 1; j >= 0; j -= 1) {
      const c = out[j];
      if (c !== ' ' && c !== '\t' && c !== '\n') return c;
    }
    return '';
  };
  while (i < n) {
    const c = s[i], d = s[i + 1];
    if (st === 'code') {
      if (c === '/' && d === '/') { st = 'line'; out += '  '; i += 2; continue; }
      if (c === '/' && d === '*') { st = 'block'; out += '  '; i += 2; continue; }
      if (c === '/') {
        const p = prevCh();
        if (p === '' || CONT.indexOf(p) >= 0) {
          let k = i + 1, inClass = false, ok = false;
          while (k < n) {
            const e = s[k];
            if (e === '\\') { k += 2; continue; }
            if (e === '[') inClass = true;
            else if (e === ']') inClass = false;
            else if (e === '/' && !inClass) { ok = true; break; }
            else if (e === '\n') break;
            k += 1;
          }
          if (ok) { while (i <= k) { out += s[i]; i += 1; } continue; }
        }
        out += c; i += 1; continue;
      }
      if (c === '`') { st = 'tpl'; out += c; i += 1; continue; }
      if (c === "'") { st = 'sq'; out += c; i += 1; continue; }
      if (c === '"') { st = 'dq'; out += c; i += 1; continue; }
      if (stack.length && c === '{') { brace += 1; out += c; i += 1; continue; }
      if (stack.length && c === '}') {
        if (brace > 0) { brace -= 1; out += c; i += 1; continue; }
        st = stack.pop(); out += c; i += 1; continue;
      }
      out += c; i += 1; continue;
    }
    if (st === 'line') {
      if (c === '\n') { st = 'code'; out += c; } else out += ' ';
      i += 1; continue;
    }
    if (st === 'block') {
      if (c === '*' && d === '/') { st = 'code'; out += '  '; i += 2; continue; }
      out += (c === '\n' ? '\n' : ' '); i += 1; continue;
    }
    if (st === 'tpl') {
      if (c === '\\') { i += 2; continue; }
      if (c === '`') { st = 'code'; out += c; i += 1; continue; }
      if (c === '$' && d === '{') { stack.push('tpl'); brace = 0; st = 'code'; out += '${'; i += 2; continue; }
      out += (c === '\n' ? '\n' : ' '); i += 1; continue;
    }
    // 单/双引号串内部：内容抹空，引号与换行保留
    if (c === '\\') { i += 2; continue; }
    if ((st === 'sq' && c === "'") || (st === 'dq' && c === '"')) { st = 'code'; out += c; i += 1; continue; }
    if ((st === 'sq' || st === 'dq') && c === '\n') { st = 'code'; out += c; i += 1; continue; }
    if (c === '\n') { out += c; i += 1; continue; }
    i += 1; continue;
  }
  return out;
}

module.exports = { stripLiterals: stripLiterals };
